#!/usr/bin/env python3
"""
make_penlight_front.py — penlight_front.png を penlight_empty.png から生成

作り方:
  penlight_empty.png（1024×1024）の行 0〜329（上から 330px）を完全透明にして
  penlight_front.png として保存する。これにより、ドーム内側（row 0〜329）は透明に
  なり、ドーム下の王冠リムと持ち手上部（row 330〜）だけが表示される。

Usage:
  python3 scripts/make_penlight_front.py
"""
import sys
from pathlib import Path

try:
    from PIL import Image
    import numpy as np
except ImportError:
    print("Error: Pillow / numpy が必要です。")
    print("  pip install Pillow numpy")
    sys.exit(1)

REPO_ROOT = Path(__file__).resolve().parent.parent
SRC  = REPO_ROOT / 'public' / 'assets' / 'hires' / 'penlight_empty.png'
DEST = REPO_ROOT / 'public' / 'assets' / 'hires' / 'penlight_front.png'

TRANSPARENT_ROWS = 330  # 行 0〜329 を透明にする


def make_front(src: Path = SRC, dest: Path = DEST) -> None:
    if not src.exists():
        print(f"Error: source not found: {src}")
        sys.exit(1)

    img = Image.open(src).convert('RGBA')
    arr = np.array(img, dtype=np.uint8)

    h, w = arr.shape[:2]
    print(f"Source: {src.name}  ({w}×{h})")

    # 行 0〜329 を完全透明にする
    arr[:TRANSPARENT_ROWS, :, 3] = 0

    result = Image.fromarray(arr)
    result.save(dest)
    print(f"Saved:  {dest.name}")

    # ── 床チェック: 行 877 以降に非透明ピクセルが残っていないか ──────────────
    FLOOR_ROW = 877
    non_transparent = int(np.sum(arr[FLOOR_ROW:, :, 3] > 0))
    if non_transparent > 0:
        print(f"WARNING: 行 {FLOOR_ROW} 以降に非透明ピクセルが {non_transparent} px あります。"
              f" 床が残っている可能性があります。")
    else:
        print(f"OK: 行 {FLOOR_ROW} 以降に非透明ピクセルはありません（床なし）。")

    # 右側ストラップ周辺の確認 (col 600〜1023, row 850〜)
    RIGHT_COL = 600
    STRAP_ROW = 850
    right_non_transparent = int(np.sum(arr[STRAP_ROW:, RIGHT_COL:, 3] > 0))
    if right_non_transparent > 0:
        print(f"INFO: ストラップ右側（col {RIGHT_COL}+, row {STRAP_ROW}+）に "
              f"{right_non_transparent} px の非透明ピクセルがあります（ストラップ本体）。")


if __name__ == '__main__':
    make_front()
