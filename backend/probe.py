import numpy as np
from typing import Dict, Any

def run_complexity_probe(
    img: np.ndarray,
    metadata: Dict[str, Any],
    model: Any,
    use_probe: bool = True
) -> Dict[str, Any]:
    """
    Stage 1: Complexity Probe (Optional routing hint)
    - Runs a fast low-resolution pass (imgsz=640) to estimate component density.
    - Decides tiling aggressiveness for Stage 2 (tile_size, overlap_ratio, scales).
    - Skipped when use_probe=False (ablation mode with fixed tiling defaults).
    """
    w = metadata["width"]
    h = metadata["height"]
    requires_tiling = metadata["requires_tiling"]
    megapixels = max((w * h) / 1_000_000.0, 0.01)

    # Fixed default settings when probe is disabled (for controlled ablation)
    if not use_probe:
        return {
            "probe_enabled": False,
            "probe_component_count": None,
            "density_per_mp": None,
            "density_level": "fixed_default",
            "tiling_hint": {
                "should_tile": requires_tiling,
                "tile_size": 1024,
                "overlap_ratio": 0.25,
                "scales": [1.0]
            }
        }

    # Fast first pass at low resolution (640px) with low conf floor (0.20)
    results = model.predict(img, conf=0.20, imgsz=640, verbose=False)
    probe_count = 0
    for r in results:
        if r.boxes is not None:
            probe_count += len(r.boxes)

    density_per_mp = round(probe_count / megapixels, 2)

    # Determine density tier and Stage 2 tiling aggressiveness
    if density_per_mp >= 35.0 or probe_count >= 50:
        density_level = "high"
        tile_size = 1024
        overlap_ratio = 0.35  # Aggressive overlap for dense pages
        scales = [1.0, 0.75]  # Multi-scale pass
        should_tile = True
    elif density_per_mp >= 15.0 or probe_count >= 20 or requires_tiling:
        density_level = "medium"
        tile_size = 1024
        overlap_ratio = 0.25  # Standard spec default (1024px, 25% overlap)
        scales = [1.0]
        should_tile = True
    else:
        density_level = "low"
        tile_size = 1024
        overlap_ratio = 0.20  # Light overlap
        scales = [1.0]
        should_tile = requires_tiling

    return {
        "probe_enabled": True,
        "probe_component_count": probe_count,
        "megapixels": round(megapixels, 3),
        "density_per_mp": density_per_mp,
        "density_level": density_level,
        "tiling_hint": {
            "should_tile": should_tile,
            "tile_size": tile_size,
            "overlap_ratio": overlap_ratio,
            "scales": scales
        }
    }