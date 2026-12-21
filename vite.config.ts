import { defineConfig, Plugin } from 'vite'
import react from '@vitejs/plugin-react'

const isNativeBuild = process.env.VITE_NATIVE === 'true';

// Packages to stub out in native builds (never loaded on-device)
const NATIVE_STUB_IDS = new Set([
  '@imgly/background-removal',
  'onnxruntime-web',
  'onnxruntime-web/webgpu',
  'onnxruntime-web/wasm',
  'onnxruntime-web/all',
]);

/**
 * Native build: replace @imgly and all onnxruntime-web variants with empty stubs.
 * This prevents the ONNX/WASM chunks (~800 KB) from being emitted into dist/.
 */
function nativeStubPlugin(): Plugin {
  return {
    name: 'native-stub',
    resolveId(id) {
      if (NATIVE_STUB_IDS.has(id)) return `\0native-stub:${id}`;
    },
    load(id) {
      if (id.startsWith('\0native-stub:')) {
        return 'export default {}; export function removeBackground() {}';
      }
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    ...(isNativeBuild ? [nativeStubPlugin()] : []),
  ],
  define: {
    'import.meta.env.VITE_NATIVE': JSON.stringify(isNativeBuild ? 'true' : ''),
  },
  server: {
    port: 5173,
    host: true,
  },
  optimizeDeps: {
    exclude: isNativeBuild ? [] : ['@imgly/background-removal'],
  },
  build: {
    rollupOptions: {
      external: isNativeBuild ? [] : ['onnxruntime-web/webgpu'],
    },
  },
})
