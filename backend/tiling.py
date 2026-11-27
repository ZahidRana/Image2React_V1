import numpy as np
import cv2
from typing import List, Dict, Any, Tuple
from ensemble_boxes import weighted_boxes_fusion

CLASSES = ['button', 'field', 'text', 'image']

def run_detector_pass(
    model: Any,
    image_bgr: np.ndarray,
    imgsz: int = 1024,
    conf_floor: float = 0.20
) -> List[Dict[str, Any]]:
    """
    Standard interface for running object detection on an image patch.
    detect(image) -> list[Detection]
    """
    results = model.predict(image_bgr, conf=conf_floor, imgsz=imgsz, verbose=False)
    detections = []
    for r in results:
        if r.boxes is None:
            continue
        for box in r.boxes:
            x1, y1, x2, y2 = box.xyxy[0].tolist()
            cls_id = int(box.cls[0].item())
            conf = float(box.conf[0].item())
            label = CLASSES[cls_id] if cls_id < len(CLASSES) else "text"
            detections.append({
                "class": cls_id,
                "type": label,
                "bbox": [x1, y1, x2, y2],
                "confidence": conf,
                "source": "native"
            })
    return detections

def generate_tiles(
    img_h: int,
    img_w: int,
    tile_size: int = 1024,
    overlap_ratio: float = 0.25
) -> List[Tuple[int, int, int, int]]:
    """
    Generates (x1, y1, x2, y2) bounds for sliding tiles with boundary clamping.
    """
    stride = int(tile_size * (1.0 - overlap_ratio))
    stride = max(stride, 128)

    y_steps = list(range(0, max(img_h - tile_size + 1, 1), stride))
    if len(y_steps) == 0 or y_steps[-1] + tile_size < img_h:
        y_steps.append(max(0, img_h - tile_size))

    x_steps = list(range(0, max(img_w - tile_size + 1, 1), stride))
    if len(x_steps) == 0 or x_steps[-1] + tile_size < img_w:
        x_steps.append(max(0, img_w - tile_size))

    tiles = []
    for y in y_steps:
        for x in x_steps:
            tiles.append((x, y, min(x + tile_size, img_w), min(y + tile_size, img_h)))
    return list(dict.fromkeys(tiles))

def is_edge_cut(box: List[float], tile_w: int, tile_h: int, edge_margin: int = 4) -> bool:
    """
    Checks if a detected box touches or is truncated by a tile boundary.
    """
    bx1, by1, bx2, by2 = box
    return bx1 <= edge_margin or by1 <= edge_margin or bx2 >= (tile_w - edge_margin) or by2 >= (tile_h - edge_margin)

def run_tiled_multiscale_detection(
    img_bgr: np.ndarray,
    metadata: Dict[str, Any],
    stage1_probe: Dict[str, Any],
    model: Any,
    use_tiling: bool = True,
    iou_thr: float = 0.55,
    conf_floor: float = 0.20
) -> Dict[str, Any]:
    """
    Stage 2: Tiled Multi-Scale Detection
    1. Global pass (resized full image)
    2. Tile pass (1024px slices based on Stage 1 hint)
    3. Remaps coordinates back to global coordinates
    4. Merges candidate boxes using Weighted Boxes Fusion (WBF)
    """
    h_img = metadata["height"]
    w_img = metadata["width"]

    # 1. Global Pass (Always runs to capture macro containers)
    global_dets = run_detector_pass(model, img_bgr, imgsz=1024, conf_floor=conf_floor)
    for d in global_dets:
        d["source"] = "global"

    tiling_hint = stage1_probe.get("tiling_hint", {})
    should_tile = tiling_hint.get("should_tile", metadata.get("requires_tiling", False))
    tile_size = tiling_hint.get("tile_size", 1024)
    overlap_ratio = tiling_hint.get("overlap_ratio", 0.25)

    # Return only global pass if tiling is disabled or not required
    if (not use_tiling) or (not should_tile and h_img <= 1024 and w_img <= 1024):
        final_dets = []
        for d in global_dets:
            bx = d["bbox"]
            final_dets.append({
                "class": d["class"],
                "type": d["type"],
                "bbox": [round(bx[0], 1), round(bx[1], 1), round(bx[2], 1), round(bx[3], 1)],
                "confidence": round(d["confidence"], 3),
                "source": "global"
            })
        return {
            "tiles_processed": 0,
            "global_detections_count": len(global_dets),
            "tile_detections_count": 0,
            "merged_detections": final_dets
        }

    # 2. Tile Pass across 2D grid
    tile_bounds = generate_tiles(h_img, w_img, tile_size=tile_size, overlap_ratio=overlap_ratio)
    tile_dets = []

    for (tx1, ty1, tx2, ty2) in tile_bounds:
        tile_crop = img_bgr[ty1:ty2, tx1:tx2]
        th, tw = tile_crop.shape[:2]
        if th < 64 or tw < 64:
            continue

        raw_tile_boxes = run_detector_pass(model, tile_crop, imgsz=tile_size, conf_floor=conf_floor)
        for d in raw_tile_boxes:
            lx1, ly1, lx2, ly2 = d["bbox"]
            if is_edge_cut([lx1, ly1, lx2, ly2], tw, th):
                continue
            d["bbox"] = [lx1 + tx1, ly1 + ty1, lx2 + tx1, ly2 + ty1]
            d["source"] = "tile"
            tile_dets.append(d)

    # 3. Combine Global + Tile passes using Weighted Boxes Fusion (WBF)
    all_raw_boxes = global_dets + tile_dets
    if len(all_raw_boxes) == 0:
        return {
            "tiles_processed": len(tile_bounds),
            "global_detections_count": 0,
            "tile_detections_count": 0,
            "merged_detections": []
        }

    boxes_list = []
    scores_list = []
    labels_list = []

    for d in all_raw_boxes:
        bx1, by1, bx2, by2 = d["bbox"]
        norm_x1 = max(0.0, min(1.0, bx1 / w_img))
        norm_y1 = max(0.0, min(1.0, by1 / h_img))
        norm_x2 = max(0.0, min(1.0, bx2 / w_img))
        norm_y2 = max(0.0, min(1.0, by2 / h_img))
        if norm_x2 > norm_x1 and norm_y2 > norm_y1:
            boxes_list.append([norm_x1, norm_y1, norm_x2, norm_y2])
            scores_list.append(d["confidence"])
            labels_list.append(d["class"])

    if len(boxes_list) == 0:
        merged_boxes, merged_scores, merged_labels = [], [], []
    else:
        merged_boxes, merged_scores, merged_labels = weighted_boxes_fusion(
            [boxes_list],
            [scores_list],
            [labels_list],
            weights=None,
            iou_thr=iou_thr,
            skip_box_thr=conf_floor
        )

    merged_detections = []
    for box, score, label_id in zip(merged_boxes, merged_scores, merged_labels):
        gx1 = round(float(box[0] * w_img), 1)
        gy1 = round(float(box[1] * h_img), 1)
        gx2 = round(float(box[2] * w_img), 1)
        gy2 = round(float(box[3] * h_img), 1)
        cls_int = int(label_id)
        label_str = CLASSES[cls_int] if cls_int < len(CLASSES) else "text"

        merged_detections.append({
            "class": cls_int,
            "type": label_str,
            "bbox": [gx1, gy1, gx2, gy2],
            "confidence": round(float(score), 3)
        })

    return {
        "tiles_processed": len(tile_bounds),
        "global_detections_count": len(global_dets),
        "tile_detections_count": len(tile_dets),
        "merged_detections": merged_detections
    }