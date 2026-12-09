#!/usr/bin/env bash
# update_penlight.sh — penlight_empty.png 差し替え + 床影除去
#
# Usage:
#   ./scripts/update_penlight.sh [new_image.png]
#
#   引数なし → 既存の penlight_empty_before_floor.png から床影除去のみ実行
#   引数あり → 指定ファイルを penlight_empty_before_floor.png にコピーしてから実行
#
# 床影除去のプレビューを表示して確認を求めてから penlight_empty.png を置き換える。

set -euo pipefail

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BEFORE_FLOOR="$REPO_ROOT/public/assets/hires/penlight_empty_before_floor.png"
PREVIEW="$REPO_ROOT/scripts/preview_floor_fixed.png"

# Step 1: 新しい画像が指定された場合はコピー
if [ $# -ge 1 ]; then
  NEW_IMG="$1"
  if [ ! -f "$NEW_IMG" ]; then
    echo "Error: file not found: $NEW_IMG"
    exit 1
  fi
  echo "Copying $NEW_IMG → $BEFORE_FLOOR"
  cp "$NEW_IMG" "$BEFORE_FLOOR"
fi

# Step 2: 床影除去（dry run → プレビュー生成）
echo ""
echo "Running floor removal (dry run)..."
python3 "$REPO_ROOT/scripts/remove_floor_fixed.py"

# Step 3: プレビューを開く
echo ""
echo "Opening preview..."
open "$PREVIEW"

# Step 4: 確認
echo ""
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
echo "プレビューを確認してください:"
echo "  $PREVIEW"
echo ""
echo "問題なければ penlight_empty.png を置き換えます。"
echo "ストラップや持ち手の下部が削れている場合は n を入力してキャンセル。"
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
read -r -p "適用しますか？ [y/N]: " answer

case "$answer" in
  [yY]*)
    python3 "$REPO_ROOT/scripts/remove_floor_fixed.py" --apply
    echo ""
    echo "penlight_front.png を再生成..."
    python3 "$REPO_ROOT/scripts/make_penlight_front.py"
    echo ""
    echo "Done! penlight_empty.png と penlight_front.png を更新しました。"
    echo "次のコマンドでビルド & iOSに同期:"
    echo "  npm run build && npx cap sync ios"
    ;;
  *)
    echo "キャンセルしました。penlight_empty.png は変更されていません。"
    ;;
esac
