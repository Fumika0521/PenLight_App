#!/usr/bin/env python3
"""
Flood-fill based floor shadow removal with handle-ring protection zone.

penlight_empty_fixed.png の床影を除去しつつ、持ち手の下リング部分を保護する。

Protection zone: rows 877-925, cols 345-675 (持ち手リング + ストラップ根本)
"""

import os, shutil
import numpy as np
from PIL import Image
from collections import deque
from scipy.ndimage import binary_dilation

REPO_ROOT    = os.path.join(os.path.dirname(__file__), '..')
ORIG_PATH    = os.path.join(REPO_ROOT, 'public/assets/hires/penlight_empty_before_floor.png')
PROC_PATH    = os.path.join(REPO_ROOT, 'public/assets/hires/penlight_empty.png')
PREVIEW_PATH = os.path.join(REPO_ROOT, 'scripts/preview_floor_fixed.png')

ROW_START    = 877   # 持ち手最終リングのすぐ下
RING_ROW_END = 925   # リング保護ゾーン下端
RING_COL_MIN = 345   # リング保護ゾーン左端
RING_COL_MAX = 675   # リング保護ゾーン右端

BRIGHT_SEED  = 0.90
BRIGHT_FILL  = 0.88
SAT_MAX      = 0.08
GRADIENT_MAX = 0.08


def compute_channels(arr):
    rgb = arr[:, :, :3] / 255.0
    max_c = np.max(rgb, axis=2)
    min_c = np.min(rgb, axis=2)
    with np.errstate(invalid='ignore', divide='ignore'):
        sat = np.where(max_c > 0, (max_c - min_c) / max_c, 0.0)
    return max_c, sat


def build_floor_mask(arr, bright, sat):
    h, w = arr.shape[:2]
    alpha = arr[:, :, 3]

    transparent = alpha < 10
    struct4 = np.array([[0,1,0],[1,1,1],[0,1,0]], dtype=bool)
    trans_adj = binary_dilation(transparent, structure=struct4)

    seed_mask = (
        (alpha > 10) &
        (bright >= BRIGHT_SEED) &
        (sat <= SAT_MAX) &
        trans_adj
    )
    seed_mask[:ROW_START, :] = False

    # Protection zone: skip handle ring area
    protect = np.zeros((h, w), dtype=bool)
    protect[ROW_START:RING_ROW_END, RING_COL_MIN:RING_COL_MAX+1] = True
    seed_mask[protect] = False

    seeds = list(zip(*np.where(seed_mask)))
    print(f"  Seeds: {len(seeds)} px")

    floor_mask = np.zeros((h, w), dtype=bool)
    queue = deque()
    for r, c in seeds:
        if not floor_mask[r, c]:
            floor_mask[r, c] = True
            queue.append((r, c))

    dirs = [(-1, 0), (1, 0), (0, -1), (0, 1)]
    while queue:
        r, c = queue.popleft()
        b_cur = bright[r, c]
        for dr, dc in dirs:
            nr, nc = r + dr, c + dc
            if nr < ROW_START or nr >= h or nc < 0 or nc >= w:
                continue
            if floor_mask[nr, nc]:
                continue
            if protect[nr, nc]:
                continue
            if alpha[nr, nc] < 5:
                continue
            b_next = bright[nr, nc]
            s_next = sat[nr, nc]
            if b_next < BRIGHT_FILL or s_next > SAT_MAX:
                continue
            if b_cur - b_next > GRADIENT_MAX:
                continue
            floor_mask[nr, nc] = True
            queue.append((nr, nc))

    print(f"  Floor pixels: {floor_mask.sum()}")
    return floor_mask


def apply_removal(arr, floor_mask):
    h, w = arr.shape[:2]
    result = arr.copy()
    alpha = arr[:, :, 3]

    non_floor_opaque = (alpha > 20) & ~floor_mask
    struct4_no_center = np.array([[0,1,0],[1,0,1],[0,1,0]], dtype=bool)
    border = floor_mask & binary_dilation(non_floor_opaque, structure=struct4_no_center)
    inner  = floor_mask & ~border

    result[inner,  3] = 0
    result[border, 3] = (alpha[border] * 0.5).astype(np.float32)

    print(f"  Fully removed : {int(inner.sum())} px")
    print(f"  Border faded  : {int(border.sum())} px")
    return result


def make_preview(result_arr):
    """3-panel: white / light-pink / dark, bottom-half crop."""
    img = Image.fromarray(result_arr.astype(np.uint8))
    crop = img.crop((150, 700, 870, 1024))
    cw, ch = crop.size
    bgs = [(255,255,255),(255,247,250),(51,51,51)]
    gap = 10
    out = Image.new('RGB', (cw*3+gap*2, ch), (200,200,200))
    for i, bg in enumerate(bgs):
        base = Image.new('RGBA', (cw,ch), bg+(255,))
        comp = Image.alpha_composite(base, crop)
        out.paste(comp.convert('RGB'), (i*(cw+gap), 0))
    out.save(PREVIEW_PATH)
    print(f"  Preview → {PREVIEW_PATH}")


if __name__ == '__main__':
    img = Image.open(ORIG_PATH).convert('RGBA')
    arr = np.array(img, dtype=np.float32)
    print(f"Loaded: {ORIG_PATH} {arr.shape}")

    bright, sat = compute_channels(arr)

    print("Building floor mask (flood fill + ring protection)...")
    floor_mask = build_floor_mask(arr, bright, sat)

    print("Applying transparency...")
    result_arr = apply_removal(arr, floor_mask)

    print("Generating preview...")
    make_preview(result_arr)

    print(f"\nPreview saved to: {PREVIEW_PATH}")
    print("Check the preview, then run with --apply to replace penlight_empty.png")

    import sys
    if '--apply' in sys.argv:
        result = Image.fromarray(result_arr.astype(np.uint8))
        result.save(PROC_PATH, optimize=False)
        print(f"Saved → {PROC_PATH}")
    else:
        print("(dry run — pass --apply to actually replace penlight_empty.png)")
