import Foundation
import Capacitor
import CoreML
import CoreImage
import UIKit
import CoreGraphics
import Vision

@objc(BackgroundRemovalPlugin)
public class BackgroundRemovalPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BackgroundRemovalPlugin"
    public let jsName = "BackgroundRemoval"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "removeBackground", returnType: CAPPluginReturnPromise)
    ]

    // モデルは起動後に一度だけロード
    private lazy var mlModel: MLModel? = {
        guard let url = Bundle.main.url(forResource: "U2NETP", withExtension: "mlmodelc") else {
            return nil
        }
        return try? MLModel(contentsOf: url)
    }()

    @objc func removeBackground(_ call: CAPPluginCall) {
        guard let base64 = call.getString("imageData"),
              let imageData = Data(base64Encoded: base64),
              let uiImage = UIImage(data: imageData) else {
            call.reject("Invalid image data")
            return
        }

        guard let model = mlModel else {
            call.reject("U2NETP.mlpackage が Xcode プロジェクトに追加されていません")
            return
        }

        DispatchQueue.global(qos: .userInitiated).async {
            do {
                // 1. Vision を試みる（人物・動物に高精度）
                if let visionResult = try? Self.applyVisionMask(image: uiImage) {
                    guard let pngData = visionResult.pngData() else {
                        call.reject("Failed to encode PNG")
                        return
                    }
                    call.resolve(["result": pngData.base64EncodedString()])
                    return
                }
                // 2. Vision が失敗（被写体検出なし）→ U2NETP にフォールバック
                let result = try Self.applyU2NetMask(image: uiImage, model: model)
                guard let pngData = result.pngData() else {
                    call.reject("Failed to encode PNG")
                    return
                }
                call.resolve(["result": pngData.base64EncodedString()])
            } catch {
                call.reject("Background removal failed: \(error.localizedDescription)")
            }
        }
    }

    // MARK: - Vision（人物・動物向け、iOS 16+）

    private static func applyVisionMask(image: UIImage) throws -> UIImage? {
        let normalized = normalizeOrientation(image)
        guard let cgImage = normalized.cgImage else { return nil }

        let request = VNGenerateForegroundInstanceMaskRequest()
        let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
        try handler.perform([request])

        guard let result = request.results?.first,
              !result.allInstances.isEmpty else { return nil }

        let maskPixelBuffer = try result.generateScaledMaskForImage(
            forInstances: result.allInstances, from: handler
        )

        let ciOriginal = CIImage(cgImage: cgImage)
        let ciMask = CIImage(cvPixelBuffer: maskPixelBuffer)

        guard let blendFilter = CIFilter(name: "CIBlendWithMask") else { return nil }
        blendFilter.setValue(ciOriginal,      forKey: kCIInputImageKey)
        blendFilter.setValue(ciMask,          forKey: kCIInputMaskImageKey)
        blendFilter.setValue(CIImage.empty(), forKey: kCIInputBackgroundImageKey)

        guard let outputCI = blendFilter.outputImage else { return nil }

        let context = CIContext(options: [.useSoftwareRenderer: false])
        guard let outputCG = context.createCGImage(outputCI, from: outputCI.extent) else {
            return nil
        }

        return UIImage(cgImage: outputCG, scale: normalized.scale, orientation: .up)
    }

    // MARK: - CoreML U2NETP（汎用フォールバック）

    private static func applyU2NetMask(image: UIImage, model: MLModel) throws -> UIImage {
        let normalized = normalizeOrientation(image)
        guard let cgImage = normalized.cgImage else {
            throw makeError("Failed to get CGImage")
        }

        let modelSize = 320

        // 1. 入力テンソル [1, 3, 320, 320]（ImageNet 正規化）
        let inputArray = try buildInputArray(from: cgImage, modelSize: modelSize)

        // 2. 推論
        let inputFeatures = try MLDictionaryFeatureProvider(
            dictionary: ["input": MLFeatureValue(multiArray: inputArray)]
        )
        let outputFeatures = try model.prediction(from: inputFeatures)

        guard let maskArray = outputFeatures.featureValue(for: "mask")?.multiArrayValue else {
            throw makeError("Model output 'mask' not found")
        }

        // 3. マスク合成（CIBlendWithMask）
        return try buildAndApplyMask(from: maskArray, modelSize: modelSize,
                                     cgImage: cgImage,
                                     scale: normalized.scale, orientation: .up)
    }

    // MARK: - 入力テンソル構築

    private static func buildInputArray(from cgImage: CGImage, modelSize: Int) throws -> MLMultiArray {
        let cs = CGColorSpaceCreateDeviceRGB()
        guard let ctx = CGContext(data: nil,
                                  width: modelSize, height: modelSize,
                                  bitsPerComponent: 8, bytesPerRow: modelSize * 4,
                                  space: cs,
                                  bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue) else {
            throw makeError("Failed to create resize context")
        }
        ctx.draw(cgImage, in: CGRect(x: 0, y: 0, width: modelSize, height: modelSize))
        guard let pixels = ctx.data else { throw makeError("Failed to get pixel data") }

        let ptr = pixels.bindMemory(to: UInt8.self, capacity: modelSize * modelSize * 4)
        let total = modelSize * modelSize

        let array = try MLMultiArray(shape: [1, 3, modelSize, modelSize] as [NSNumber],
                                     dataType: .float32)
        let out = UnsafeMutablePointer<Float32>(OpaquePointer(array.dataPointer))

        // ImageNet 正規化
        let mean: (Float, Float, Float) = (0.485, 0.456, 0.406)
        let std:  (Float, Float, Float) = (0.229, 0.224, 0.225)

        for i in 0..<total {
            let r = Float(ptr[i * 4 + 0]) / 255.0
            let g = Float(ptr[i * 4 + 1]) / 255.0
            let b = Float(ptr[i * 4 + 2]) / 255.0
            out[            i] = (r - mean.0) / std.0
            out[total     + i] = (g - mean.1) / std.1
            out[total * 2 + i] = (b - mean.2) / std.2
        }
        return array
    }

    // MARK: - マスク + 合成（CIBlendWithMask）

    private static func buildAndApplyMask(from maskArray: MLMultiArray,
                                          modelSize: Int,
                                          cgImage: CGImage,
                                          scale: CGFloat,
                                          orientation: UIImage.Orientation) throws -> UIImage {
        let origW = cgImage.width
        let origH = cgImage.height
        let total = modelSize * modelSize

        // マスクピクセル [1,1,320,320] → UInt8配列（foreground=255, background=0）
        var pixels = [UInt8](repeating: 0, count: total)
        let src = UnsafePointer<Float32>(OpaquePointer(maskArray.dataPointer))
        for i in 0..<total {
            pixels[i] = UInt8(min(255, max(0, Int(src[i] * 255))))
        }

        // 320×320 グレースケール CGImage → CIImage（ciOriginal と座標系を統一）
        let maskData = Data(pixels) as CFData
        guard let provider = CGDataProvider(data: maskData),
              let maskCG = CGImage(
                  width: modelSize, height: modelSize,
                  bitsPerComponent: 8, bitsPerPixel: 8,
                  bytesPerRow: modelSize,
                  space: CGColorSpaceCreateDeviceGray(),
                  bitmapInfo: CGBitmapInfo(rawValue: 0),
                  provider: provider,
                  decode: nil, shouldInterpolate: false,
                  intent: .defaultIntent
              ) else {
            throw makeError("Failed to create CGImage mask")
        }
        let ciMaskSmall = CIImage(cgImage: maskCG)

        // 元サイズにスケール
        let scaleX = CGFloat(origW) / CGFloat(modelSize)
        let scaleY = CGFloat(origH) / CGFloat(modelSize)
        let ciMask = ciMaskSmall.transformed(by: CGAffineTransform(scaleX: scaleX, y: scaleY))

        // 元画像 CIImage
        let ciOriginal = CIImage(cgImage: cgImage)

        // CIBlendWithMask: foreground=ciOriginal, background=空(透明), mask=ciMask
        guard let blendFilter = CIFilter(name: "CIBlendWithMask") else {
            throw makeError("CIBlendWithMask unavailable")
        }
        blendFilter.setValue(ciOriginal,      forKey: kCIInputImageKey)
        blendFilter.setValue(ciMask,          forKey: kCIInputMaskImageKey)
        blendFilter.setValue(CIImage.empty(), forKey: kCIInputBackgroundImageKey)

        guard let outputCI = blendFilter.outputImage else {
            throw makeError("CIBlendWithMask produced no output")
        }

        let context = CIContext(options: [.useSoftwareRenderer: false])
        guard let outputCG = context.createCGImage(outputCI, from: outputCI.extent) else {
            throw makeError("Failed to create output CGImage")
        }

        return UIImage(cgImage: outputCG, scale: scale, orientation: orientation)
    }

    // MARK: - ユーティリティ

    private static func normalizeOrientation(_ image: UIImage) -> UIImage {
        guard image.imageOrientation != .up else { return image }
        let renderer = UIGraphicsImageRenderer(size: image.size)
        return renderer.image { _ in image.draw(at: .zero) }
    }

    private static func makeError(_ msg: String) -> NSError {
        NSError(domain: "BackgroundRemoval", code: -1,
                userInfo: [NSLocalizedDescriptionKey: msg])
    }
}
