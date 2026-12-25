// ホーム画面で最初に表示する画像（スプラッシュを消す前に読み込んでおく）
export const HOME_IMAGES = [
  '/assets/hires/penlight_glow.png',
  '/assets/hires/penlight_empty.png',
  '/assets/hires/penlight_front.png',
  '/assets/hires/dome_gloss.png',
  '/assets/stickers/insert_empty_glass.png',
];

/** 画像の読み込みとデコードを待つ。失敗や遅延があっても timeoutMs で必ず resolve する。 */
export function preloadImages(sources: string[], timeoutMs = 2500): Promise<void> {
  const loads = sources.map((src) => {
    const img = new Image();
    img.src = src;
    return img.decode().catch(() => {});
  });
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, timeoutMs));
  return Promise.race([Promise.all(loads).then(() => {}), timeout]);
}
