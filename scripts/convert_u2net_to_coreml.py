"""
U-2-Net Small (u2netp) を CoreML 形式に変換するスクリプト。
Apache 2.0 ライセンス。App Store 配布可。

【準備】
  1. U-2-Net リポジトリをクローン
       git clone https://github.com/xuebinqin/U-2-Net
  2. 依存パッケージをインストール
       pip install coremltools torch torchvision
  3. u2netp.pth をダウンロード
       U-2-Net の README に記載の Google Drive リンクから取得
       ファイル名: u2netp.pth (約 4.7 MB)

【実行】
  python scripts/convert_u2net_to_coreml.py \
    --repo  ./U-2-Net \
    --weights ./u2netp.pth \
    --out   ./U2NETP.mlpackage

【次のステップ】
  生成された U2NETP.mlpackage を Xcode で
  ios/App/App グループにドラッグ＆ドロップ（Copy items にチェック）。
"""

import sys
import argparse
import os
import torch
import coremltools as ct

MODEL_SIZE = 320


class _U2NETPWrapper(torch.nn.Module):
    """U2NETP の複数出力から d1（最終予測マップ）だけを返すラッパー。"""
    def __init__(self, model):
        super().__init__()
        self.model = model

    def forward(self, x):
        d1, *_ = self.model(x)
        return d1  # shape: [1, 1, H, W], sigmoid 済み [0, 1]


def convert(repo_path: str, weights_path: str, out_path: str):
    # U-2-Net リポジトリを sys.path に追加
    sys.path.insert(0, repo_path)
    try:
        from model import U2NETP as _U2NETP
    except ImportError:
        # リポジトリ構造が異なる場合
        from u2net_model import U2NETP as _U2NETP

    print(f"Loading weights from: {weights_path}")
    base = _U2NETP(3, 1)
    state = torch.load(weights_path, map_location="cpu")
    base.load_state_dict(state)
    base.eval()

    model = _U2NETPWrapper(base)

    # torch.jit.trace でトレース
    dummy = torch.zeros(1, 3, MODEL_SIZE, MODEL_SIZE)
    with torch.no_grad():
        traced = torch.jit.trace(model, dummy)

    print("Converting to CoreML...")
    mlmodel = ct.convert(
        traced,
        inputs=[ct.TensorType(name="input", shape=[1, 3, MODEL_SIZE, MODEL_SIZE])],
        outputs=[ct.TensorType(name="mask")],
        minimum_deployment_target=ct.target.iOS15,
        convert_to="mlprogram",
    )

    mlmodel.save(out_path)
    size_mb = os.path.getsize(out_path) / (1024 * 1024) if os.path.isfile(out_path) else "?"
    print(f"Saved: {out_path}  ({size_mb:.1f} MB)")
    print("→ Xcode の ios/App/App グループにドラッグ＆ドロップしてください。")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo",    default="./U-2-Net",       help="U-2-Net リポジトリのパス")
    parser.add_argument("--weights", default="./u2netp.pth",    help="u2netp.pth のパス")
    parser.add_argument("--out",     default="./U2NETP.mlpackage", help="出力先")
    args = parser.parse_args()
    convert(args.repo, args.weights, args.out)
