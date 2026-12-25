import React, { useEffect, useRef, useState } from 'react';
import { PenlightConfig, StickerItem } from '../../types';
import { PenlightLayerBox } from '../penlight/PenlightLayerBox';
import { StickerSVG } from '../stickers/StickerSVG';
import { Download, Share2, Sparkles, X, Check } from 'lucide-react';
import { myPartFilterStyle } from './PhotoPartCreatorModal';
import confetti from 'canvas-confetti';
import { toPng } from 'html-to-image';
import { isNative } from '../../lib/platform';
import { saveImageToPhotos, openShareSheet } from '../../lib/photoSaver';

// 画像に埋め込むフォントは同梱の Caveat だけにする。
// 自動埋め込みだと日本語 Web フォントを全部取り込み、WebView がメモリ不足で固まる
async function caveatFontCSS(): Promise<string> {
  const blob = await (await fetch('/assets/fonts/Caveat-Bold.woff2')).blob();
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  return `@font-face { font-family: 'Caveat'; font-weight: 700; src: url(${dataUrl}) format('woff2'); }`;
}

interface CompleteModalProps {
  isOpen: boolean;
  onClose: () => void;
  config: PenlightConfig;
  stickers: StickerItem[];
  onExportImage: () => void;
  onSaveToGallery?: () => void;
  onGoToGallery?: () => void;
  inline?: boolean;
}

export const CompleteModal: React.FC<CompleteModalProps> = ({
  isOpen,
  onClose,
  config,
  stickers,
  onExportImage,
  onSaveToGallery,
  onGoToGallery,
  inline = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout>>();
  const [toast, setToast] = useState<{ text: string; ok: boolean } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const showToast = (text: string, ok: boolean) => {
    clearTimeout(toastTimer.current);
    setToast({ text, ok });
    toastTimer.current = setTimeout(() => setToast(null), 2500);
  };

  // 完成カードを PNG にする。WebKit は1回目の描画で画像が欠けることがあるため、複数回描画する
  const renderCard = async () => {
    const options = {
      fontEmbedCSS: await caveatFontCSS(),
      pixelRatio: 4,
      backgroundColor: '#FFF7FA',
      style: { borderRadius: '0', boxShadow: 'none' },
      // 画面表示用の白い枠は画像に含めない
      filter: (node: HTMLElement) => node.dataset?.noExport === undefined,
    };
    await toPng(cardRef.current!, options);
    await toPng(cardRef.current!, options);
    return toPng(cardRef.current!, options);
  };

  const handleSave = async () => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      if (isNative) {
        await saveImageToPhotos(await renderCard());
        showToast('写真に保存しました！', true);
      } else {
        onExportImage();
        showToast('保存しました！', true);
      }
      await onSaveToGallery?.();
    } catch (err) {
      console.error('Failed to save image:', err);
      showToast(
        String((err as Error)?.message).includes('denied')
          ? '設定アプリで写真への追加を許可してね'
          : '保存できませんでした。もう一度お試しください',
        false,
      );
    } finally {
      setIsSaving(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;

    if (inline && canvasRef.current) {
      // Confetti bounded to the inline canvas inside the phone frame
      const bounded = confetti.create(canvasRef.current, { resize: true, useWorker: false });
      bounded({
        particleCount: 120,
        spread: 90,
        origin: { y: 0.4 },
        colors: ['#ff9ebb', '#ff6584', '#38bdf8', '#c084fc', '#fef08a'],
      });
    } else {
      confetti({
        particleCount: 100,
        spread: 80,
        origin: { y: 0.5 },
        colors: ['#ff9ebb', '#ff6584', '#38bdf8', '#c084fc', '#fef08a'],
      });
    }
  }, [isOpen, inline]);

  if (!isOpen) return null;

  const handleShare = async () => {
    const text = 'Light Decoで世界にひとつだけのオリジナルペンライトを作ったよ！♡';
    if (isNative) {
      if (isSaving) return;
      setIsSaving(true);
      try {
        await openShareSheet(await renderCard(), text);
      } catch (err) {
        console.error('Failed to open share sheet:', err);
        showToast('共有メニューを開けませんでした', false);
      } finally {
        setIsSaving(false);
      }
      return;
    }
    try {
      await navigator.share({ title: 'Light Deco ♡', text });
    } catch {
      // キャンセル or 非対応
    }
  };

  return (
    <div className={`${inline ? 'absolute' : 'fixed'} inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-md animate-fade-in`}>
      {/* Confetti canvas — only used in inline mode, covers the phone frame overlay */}
      {inline && (
        <canvas
          ref={canvasRef}
          className="absolute inset-0 w-full h-full pointer-events-none z-10"
        />
      )}
      <div className="relative z-20 w-full max-w-sm bg-gradient-to-b from-[#FFF7FA] via-white to-[#f0f7ff] rounded-3xl shadow-2xl border border-pink-200 overflow-y-auto flex flex-col max-h-[92vh]">
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-3.5 right-3.5 z-20 w-8 h-8 rounded-full bg-white/80 hover:bg-white text-slate-500 hover:text-pink-600 shadow-sm flex items-center justify-center transition"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Badge */}
        <div className="pt-5 pr-10 text-center">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 bg-pink-100/80 rounded-full text-pink-600 text-xs font-bold">
            <Sparkles className="w-3.5 h-3.5 animate-sparkle" />
            世界にひとつだけのオリジナルペンライト
          </div>
        </div>

        {/* 完成！♡ + Penlight Card — evenly spaced so title sits between badge and card */}
        <div className="relative flex-1 flex flex-col items-center justify-evenly px-4 pb-2">
          <h2 className="w-full text-2xl font-black text-slate-800 tracking-wide text-center mb-4 pl-8">
            完成！♡
          </h2>

          <div ref={cardRef} className="relative w-[240px] h-[320px] rounded-3xl bg-gradient-to-b from-pink-100/40 via-purple-100/30 to-blue-100/40 p-3 shadow-inner flex items-center justify-center overflow-hidden">
            <div data-no-export className="absolute inset-0 rounded-3xl border border-white pointer-events-none" />
            {/* Sparkle background elements */}
            <div className="absolute inset-0 pointer-events-none">
              {/* top center */}
              <span className="absolute text-yellow-300 text-xl  animate-sparkle" style={{ top: '4%',  left: '50%', transform: 'translateX(-50%)', animationDelay: '0s'   }}>✦</span>
              {/* left × 2 */}
              <span className="absolute text-pink-400  text-base animate-sparkle" style={{ top: '28%', left: '5%',  animationDelay: '0.6s' }}>✧</span>
              <span className="absolute text-purple-300 text-xl  animate-sparkle" style={{ top: '65%', left: '22%', animationDelay: '1.1s' }}>✦</span>
              {/* right × 2 */}
              <span className="absolute text-blue-300  text-xl  animate-sparkle" style={{ top: '30%', right: '5%', animationDelay: '0.3s' }}>✦</span>
              <span className="absolute text-pink-300  text-base animate-sparkle" style={{ top: '68%', right: '6%', animationDelay: '0.9s' }}>✧</span>
            </div>

            {/* Penlight — PenlightLayerBox が glow・insert・gloss すべてを担当 */}
            <div className="relative w-[200px] h-[310px] pointer-events-none select-none">
              <PenlightLayerBox
                config={{ ...config, isLightOn: true }}
                stickers={stickers.filter(s => s.layer === 'insert' || s.category === 'insert')}
              />

              {/* 非 insert ステッカー */}
              <div className="absolute inset-0 z-30">
                {stickers.filter(s => s.layer !== 'insert' && s.category !== 'insert').map((s) => {
                  const itemSize = 54 * s.scale;
                  const isHandleS = s.category === 'handle' || s.layer === 'handle';
                  const categoryLayerBase = ['heart', 'star', 'rhinestone'].includes(s.category) ? 300 : isHandleS ? 200 : 100;
                  return (
                    <div
                      key={`comp-${s.id}`}
                      className="absolute"
                      style={{
                        left: `${s.x}%`,
                        top: `${s.y}%`,
                        width: `${itemSize}px`,
                        height: `${itemSize}px`,
                        transform: `translate(-50%, -50%) rotate(${s.rotation}deg)${s.flipX ? ' scaleX(-1)' : ''}`,
                        zIndex: categoryLayerBase + (s.zIndex || 0),
                        opacity: s.opacity ?? 1,
                      }}
                    >
                      {s.type === '3d-png' && s.imageUrl && (
                        <img src={s.imageUrl} alt="" className="w-full h-full object-contain pointer-events-none select-none" style={{ filter: s.cssFilter }} />
                      )}
                      {s.type === 'preset' && s.svgKey && (
                        <StickerSVG svgKey={s.svgKey} customColor={s.color} className="w-full h-full" />
                      )}
                      {s.type === 'text' && (
                        <div
                          className="text-center font-bold px-1 py-0.5 leading-none whitespace-nowrap"
                          style={{
                            color: s.textColor || '#ff6584',
                            textShadow: '0 2px 4px rgba(255,101,132,0.3)',
                            fontSize: `${15 * s.scale}px`,
                          }}
                        >
                          {s.text}
                        </div>
                      )}
                      {s.type === 'photo' && s.category === 'mypart' && s.imageUrl && (
                        <img
                          src={s.imageUrl}
                          alt=""
                          className="w-full h-full object-contain pointer-events-none select-none"
                          style={{ filter: myPartFilterStyle(s.borderSize, s.hasShadow) || undefined }}
                        />
                      )}
                      {s.type === 'photo' && s.category !== 'mypart' && s.imageUrl && (
                        <div className={`w-full h-full overflow-hidden border border-white shadow-xs bg-white ${s.imageShape === 'circle' ? 'rounded-full' : 'rounded-lg'}`}>
                          <img src={s.imageUrl} alt="" className="w-full h-full object-cover" />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* "My Lightstick" elegant signature text */}
            <div className="absolute bottom-3 font-cursive text-2xl text-pink-400 font-bold drop-shadow-sm select-none pointer-events-none">
              My Lightstick ♡
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="p-4 pt-0 space-y-2">
          {/* 保存メッセージ用の固定スペース — 常に確保して、重なりやボタンのずれを防ぐ */}
          <div className="h-8 flex items-center justify-center" role="status">
            {toast && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white border border-pink-200 shadow-xs text-xs font-bold text-pink-500 animate-fade-in">
                {toast.ok && <Check className="w-3.5 h-3.5" />}
                {toast.text}
              </div>
            )}
          </div>

          {/* Save + Share row */}
          <div className="flex gap-2">
            <button
              onClick={handleSave}
              disabled={isSaving}
              className="flex-1 py-3 bg-gradient-to-r from-pink-400 via-rose-400 to-pink-500 hover:from-pink-500 hover:to-rose-600 text-white font-black text-sm rounded-full shadow-cute hover:shadow-cute-lg transition-all active:scale-98 flex items-center justify-center gap-1.5 shimmer-btn"
            >
              <Download className="w-4 h-4 stroke-[2.5]" />
              画像を保存
            </button>
            <button
              onClick={handleShare}
              disabled={isSaving}
              className="flex-1 py-3 bg-white hover:bg-pink-50 text-pink-600 font-bold text-sm rounded-full border border-pink-200 shadow-xs transition-all active:scale-98 flex items-center justify-center gap-1.5"
            >
              <Share2 className="w-4 h-4" />
              共有する
            </button>
          </div>

          {/* Go to Gallery */}
          {onGoToGallery && (
            <button
              onClick={onGoToGallery}
              className="w-full py-2 text-center text-xs font-semibold text-pink-500 hover:text-pink-700 transition"
            >
              保存したデザインを見る →
            </button>
          )}

          {/* Continue Editing */}
          <button
            onClick={onClose}
            className="w-full py-2 text-center text-xs font-semibold text-slate-500 hover:text-slate-700 transition"
          >
            ← 編集画面に戻る
          </button>
        </div>
      </div>
    </div>
  );
};
