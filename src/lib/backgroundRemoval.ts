import { isNative } from './platform';
import { NativeBackgroundRemoval } from './nativeBackgroundRemoval';

function fileToBase64(file: File | Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      resolve(dataUrl.split(',')[1]); // strip "data:...;base64," prefix
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function base64ToBlob(base64: string, type = 'image/png'): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type });
}

/**
 * Remove background from an image file.
 * - Native (iOS 17+): Uses Vision VNGenerateForegroundInstanceMaskRequest via Capacitor plugin
 * - Web: Uses @imgly/background-removal (ONNX/WASM, runs locally in browser)
 */
export async function removeBackground(file: File | Blob): Promise<Blob> {
  // VITE_NATIVE='true' is a build-time constant in native builds → dead code elimination
  // removes the @imgly import branch entirely from the bundle.
  if (import.meta.env.VITE_NATIVE === 'true' || isNative) {
    const base64 = await fileToBase64(file);
    const { result } = await NativeBackgroundRemoval.removeBackground({ imageData: base64 });
    return base64ToBlob(result);
  }

  // Web only: @imgly runs entirely in-browser (no external server)
  const { removeBackground: imglyRemove } = await import('@imgly/background-removal');
  return imglyRemove(file, { output: { format: 'image/png', quality: 1 } }) as Promise<Blob>;
}
