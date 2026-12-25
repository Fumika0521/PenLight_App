import UIKit
import Capacitor
import Photos

class ViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        guard let bridge = bridge else { return }
        let plugins: [CAPPlugin] = [BackgroundRemovalPlugin(), PhotoSaverPlugin()]
        let bridgeObj = bridge as AnyObject
        let sel = NSSelectorFromString("registerPluginInstance:")
        if bridgeObj.responds(to: sel) {
            plugins.forEach { _ = bridgeObj.perform(sel, with: $0) }
        }
    }
}

/// 画像を写真アプリに保存する（追加のみの権限を使用）
@objc(PhotoSaverPlugin)
public class PhotoSaverPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "PhotoSaverPlugin"
    public let jsName = "PhotoSaver"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "saveImage", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "share", returnType: CAPPluginReturnPromise)
    ]

    /// iOS 標準の共有メニューを開く（画像と文章）
    @objc func share(_ call: CAPPluginCall) {
        guard let text = call.getString("text"),
              let base64 = call.getString("imageData"),
              let data = Data(base64Encoded: base64) else {
            call.reject("Invalid share data")
            return
        }
        // ファイルとして渡すと、共有先で PNG のまま扱われる
        let fileURL = FileManager.default.temporaryDirectory.appendingPathComponent("LightDeco.png")
        do {
            try data.write(to: fileURL, options: .atomic)
        } catch {
            call.reject(error.localizedDescription)
            return
        }
        DispatchQueue.main.async {
            guard let viewController = self.bridge?.viewController else {
                call.reject("No view controller")
                return
            }
            let sheet = UIActivityViewController(activityItems: [fileURL, text], applicationActivities: nil)
            // iPad では表示位置の指定が必須
            sheet.popoverPresentationController?.sourceView = viewController.view
            sheet.popoverPresentationController?.sourceRect = CGRect(
                x: viewController.view.bounds.midX, y: viewController.view.bounds.midY, width: 0, height: 0)
            viewController.present(sheet, animated: true) { call.resolve() }
        }
    }

    @objc func saveImage(_ call: CAPPluginCall) {
        guard let base64 = call.getString("imageData"),
              let data = Data(base64Encoded: base64) else {
            call.reject("Invalid image data")
            return
        }
        PHPhotoLibrary.requestAuthorization(for: .addOnly) { status in
            guard status == .authorized || status == .limited else {
                call.reject("Photo access denied")
                return
            }
            PHPhotoLibrary.shared().performChanges({
                PHAssetCreationRequest.forAsset().addResource(with: .photo, data: data, options: nil)
            }) { success, error in
                if success {
                    call.resolve()
                } else {
                    call.reject(error?.localizedDescription ?? "Save failed")
                }
            }
        }
    }
}
