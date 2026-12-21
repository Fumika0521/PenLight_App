import { registerPlugin } from '@capacitor/core';

interface BackgroundRemovalPlugin {
  removeBackground(options: { imageData: string }): Promise<{ result: string }>;
}

export const NativeBackgroundRemoval = registerPlugin<BackgroundRemovalPlugin>('BackgroundRemoval');
