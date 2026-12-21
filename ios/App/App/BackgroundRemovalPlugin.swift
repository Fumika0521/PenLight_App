import Foundation
import Capacitor
import Vision
import UIKit
import CoreImage

@objc(BackgroundRemovalPlugin)
public class BackgroundRemovalPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BackgroundRemovalPlugin"
    public let jsName = "BackgroundRemoval"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "removeBackground", returnType: CAPPluginReturnPromise)
    ]

    @objc func removeBackground(_ call: CAPPluginCall) {
        guard let base64 = call.getString("imageData"),
              let imageData = Data(base64Encoded: base64),
              let uiImage = UIImage(data: imageData) else {
            call.reject("Invalid image data")
            return
        }

        Task {
            do {
                let result = try await self.applyVisionMask(image: uiImage)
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

    private func applyVisionMask(image: UIImage) async throws -> UIImage {
        guard let cgImage = image.cgImage else {
            throw NSError(domain: "BackgroundRemoval", code: -1,
                          userInfo: [NSLocalizedDescriptionKey: "Failed to get CGImage"])
        }

        // VNGenerateForegroundInstanceMaskRequest is available on iOS 17.0+
        let request = VNGenerateForegroundInstanceMaskRequest()
        let handler = VNImageRequestHandler(cgImage: cgImage, options: [:])
        try handler.perform([request])

        guard let observation = request.results?.first else {
            throw NSError(domain: "BackgroundRemoval", code: -2,
                          userInfo: [NSLocalizedDescriptionKey: "No foreground instances detected"])
        }

        // Generate a pixel buffer mask covering all detected foreground instances
        let maskPixelBuffer = try observation.generateScaledMaskForImage(
            forInstances: observation.allInstances,
            from: handler
        )

        // Composite: apply mask to original image with transparent background
        let ciOriginal = CIImage(cgImage: cgImage)
        let ciMask = CIImage(cvPixelBuffer: maskPixelBuffer)

        // Scale mask to match original image dimensions
        let scaleX = ciOriginal.extent.width  / ciMask.extent.width
        let scaleY = ciOriginal.extent.height / ciMask.extent.height
        let scaledMask = ciMask.transformed(by: CGAffineTransform(scaleX: scaleX, y: scaleY))

        guard let blendFilter = CIFilter(name: "CIBlendWithMask") else {
            throw NSError(domain: "BackgroundRemoval", code: -3,
                          userInfo: [NSLocalizedDescriptionKey: "CIBlendWithMask unavailable"])
        }
        blendFilter.setValue(ciOriginal,     forKey: kCIInputImageKey)
        blendFilter.setValue(scaledMask,     forKey: kCIInputMaskImageKey)
        blendFilter.setValue(CIImage.empty(), forKey: kCIInputBackgroundImageKey)

        guard let outputCI = blendFilter.outputImage else {
            throw NSError(domain: "BackgroundRemoval", code: -4,
                          userInfo: [NSLocalizedDescriptionKey: "CIBlendWithMask produced no output"])
        }

        let context = CIContext(options: [.useSoftwareRenderer: false])
        guard let outputCG = context.createCGImage(outputCI, from: outputCI.extent) else {
            throw NSError(domain: "BackgroundRemoval", code: -5,
                          userInfo: [NSLocalizedDescriptionKey: "Failed to create output CGImage"])
        }

        return UIImage(cgImage: outputCG, scale: image.scale, orientation: image.imageOrientation)
    }
}
