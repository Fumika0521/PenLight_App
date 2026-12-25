import { registerPlugin } from '@capacitor/core';

interface PhotoSaverPlugin {
  saveImage(options: { imageData: string }): Promise<void>;
  share(options: { imageData: string; text: string }): Promise<void>;
}

const PhotoSaver = registerPlugin<PhotoSaverPlugin>('PhotoSaver');

/** PNG の data URL を端末の写真アプリに保存する（iOS 専用） */
export function saveImageToPhotos(dataUrl: string): Promise<void> {
  return PhotoSaver.saveImage({ imageData: dataUrl.slice(dataUrl.indexOf(',') + 1) });
}

/** iOS 標準の共有メニューで、PNG の data URL と文章を共有する（iOS 専用） */
export function openShareSheet(dataUrl: string, text: string): Promise<void> {
  return PhotoSaver.share({ imageData: dataUrl.slice(dataUrl.indexOf(',') + 1), text });
}
