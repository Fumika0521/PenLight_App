import React, { useState, useEffect, memo } from 'react';
import { PenlightConfig, StickerItem } from '../../types';
import { PenlightBase } from './PenlightBase';

// ── 1:1 box 座標系の定数 ─────────────────────────────────────────────────
// すべてのペンライトビューで共有する唯一の定義箇所。
// ここ以外では絶対に定義しないこと。
export const DOME_CX         = 49.95; // ドーム中心X (%)
export const DOME_CY         = 26.0;  // ドーム中心Y (%)
export const DOME_R          = 16.7;  // ガラス半径（内側, %）
export const PENLIGHT_TOP    = 16.04; // canvas% ペンライト上端オフセット
export const INSERT_OFFSET_Y = -4;    // insert 縦位置オフセット (canvas%)

const PENLIGHT_BASE_IMAGES: Record<string, string> = {
  classic: '/assets/hires/penlight_empty.png',
  heart2:  '/assets/hires/penlight_heart2_realistic.png',
  panel:   '/assets/hires/penlight_panel_realistic.png',
  wand:    '/assets/hires/penlight_wand.svg',
};

// プリセット glowColor → 淡い表示色（ガラス内側グロー用）
const GLOW_DISPLAY_COLORS: Record<string, string> = {
  '#ff3c6e': '#ffb3c1',
  '#ef4444': '#fca5a5',
  '#f97316': '#fed7aa',
  '#eab308': '#fde68a',
  '#10b981': '#a7f3d0',
  '#38bdf8': '#bae6fd',
  '#a855f7': '#d8b4fe',
  '#f4f8ff': '#E4E6ED',
};

/** glowColor の hex から内側グロー用の淡い色を返す。
 *  プリセットに一致すれば displayHex、カスタムカラーは白と 60% 混色。 */
export function toDisplayColor(hexColor: string): string {
  const preset = GLOW_DISPLAY_COLORS[hexColor.toLowerCase()];
  if (preset) return preset;
  if (!hexColor.startsWith('#') || hexColor.length < 7) return hexColor;
  const r = parseInt(hexColor.slice(1, 3), 16);
  const g = parseInt(hexColor.slice(3, 5), 16);
  const b = parseInt(hexColor.slice(5, 7), 16);
  const rr = Math.round(r * 0.4 + 255 * 0.6).toString(16).padStart(2, '0');
  const gg = Math.round(g * 0.4 + 255 * 0.6).toString(16).padStart(2, '0');
  const bb = Math.round(b * 0.4 + 255 * 0.6).toString(16).padStart(2, '0');
  return `#${rr}${gg}${bb}`;
}

export const COLLAR_MASK_1TO1: Record<string, string> = {
  classic: 'linear-gradient(to bottom, transparent 0%, transparent 40.9%, black 41.3%)',
  heart2:  'linear-gradient(to bottom, transparent 0%, transparent 40.9%, black 41.3%)',
  panel:   'linear-gradient(to bottom, transparent 0%, transparent 42.6%, black 47.1%)',
  wand:    'linear-gradient(to bottom, transparent 0%, transparent 32.3%, black 38.2%)',
};

export function oshiNameFontPx(len: number): number {
  if (len <= 1) return 50; if (len <= 2) return 42; if (len <= 3) return 28;
  if (len <= 4) return 22; if (len <= 5) return 18; if (len <= 6) return 15;
  if (len <= 7) return 13; return 11;
}

// ── Dome sweep animation ──────────────────────────────────────────────────
// React.memo で囲むことで、親の再レンダリング時に再生成されずアニメーションが継続する
const DomeSweep = memo(() => (
  <div
    className="absolute z-[26] overflow-hidden pointer-events-none select-none"
    style={{
      left: '50%',
      top: '26.1%',
      width: '35.2%',
      aspectRatio: '1 / 1',
      borderRadius: '50%',
      transform: 'translate(-50%, -50%)',
    }}
  >
    {/* 位置・回転は静的に固定。アニメーションは translateX のみ → GPU 合成 */}
    <div
      className="absolute"
      style={{
        left: '-55%',
        top: '-25%',
        width: '50%',
        height: '150%',
        transform: 'rotate(25deg)',
        transformOrigin: 'center center',
      }}
    >
      <div
        className="w-full h-full motion-safe:animate-dome-sweep"
        style={{
          background: 'linear-gradient(90deg, transparent 0%, rgba(255,255,255,0.75) 50%, transparent 100%)',
          willChange: 'transform',
        }}
      />
    </div>
  </div>
));

interface PenlightLayerBoxProps {
  config: PenlightConfig;
  /**
   * insert スティッカー（非インタラクティブ・プレビュー用）。
   * category/layer === 'insert' のものだけを z-10 に描画する。
   */
  stickers?: StickerItem[];
  /**
   * エディタ用インタラクティブ insert コンテンツ（InteractiveCanvas から渡す）。
   * 指定された場合、stickers の insert 描画は行わない。
   */
  insertOverlay?: React.ReactNode;
  /**
   * true のとき z-10 insert レイヤーに pointer-events-auto を付与する。
   * InteractiveCanvas でのドラッグに必要。デフォルト: false
   */
  interactiveInsert?: boolean;
  /**
   * true のとき「自己完結する正方形フレーム」として動作する（ホーム画面用）。
   *   - position: relative（absolute inset-0 の代わり）
   *   - height: 100%、aspect-ratio: 1/1、maxWidth: 100%（高さ基準でサイズ決定）
   *   - overflow: visible（penlight_glow.png の光がフレーム外にはみ出せる）
   * false（デフォルト）のときは absolute inset-0 でコンテナを満たす。
   */
  squareFrame?: boolean;
  /** ホーム画面専用: ドームに光の帯が横切るアニメーションを表示する */
  showDomeSweep?: boolean;
}

/**
 * ペンライトの全レイヤーを収める統合 1:1 box コンポーネント。
 *
 * Layer order (z-index):
 *   z-0   PenlightBase  — penlight 本体 + glow mask + 空ガラスデザイン
 *   z-[5] dome glow     — ガラス内側の発光グラデーション（全インサート共通）
 *   z-10  insert        — 中身（ドーム円にクリップ）
 *   z-[15] penlight_front — 王冠オーバーレイ
 *   z-[20] collar       — 襟マスク
 *   z-[25] dome_gloss   — ガラス光沢
 */
export const PenlightLayerBox: React.FC<PenlightLayerBoxProps> = ({
  config,
  stickers = [],
  insertOverlay,
  interactiveInsert = false,
  squareFrame = false,
  showDomeSweep = false,
}) => {
  const insertStickers = stickers.filter(s => s.category === 'insert' || s.layer === 'insert');
  const hasInsert = insertOverlay != null || insertStickers.length > 0;
  const baseSrc = PENLIGHT_BASE_IMAGES[config.baseType] || PENLIGHT_BASE_IMAGES.classic;
  const collarMask = COLLAR_MASK_1TO1[config.baseType] || COLLAR_MASK_1TO1.classic;
  const innerGlowColor = toDisplayColor(config.glowColor);

  // 画像ロード完了後にのみ DomeSweep をマウントする
  const [domeSweepReady, setDomeSweepReady] = useState(false);
  useEffect(() => {
    if (!showDomeSweep || config.baseType !== 'classic') return;
    setDomeSweepReady(false);
    const img = new Image();
    const onReady = () => setDomeSweepReady(true);
    img.onload = onReady;
    img.onerror = onReady; // エラーでも止めない
    img.src = baseSrc;
    if (img.complete) onReady(); // キャッシュ済みの場合は即座に
    return () => { img.onload = null; img.onerror = null; };
  }, [baseSrc, showDomeSweep, config.baseType]);

  // squareFrame=true: 正方形の自己サイズコンテナ（ホーム画面用）
  // squareFrame=false: absolute inset-0 でコンテナを満たす（作業画面・モーダル用）
  const outerStyle: React.CSSProperties = squareFrame
    ? {
        height: '100%',
        aspectRatio: '1 / 1',
        maxWidth: '100%',
        overflow: 'visible',
        containerType: 'inline-size',
      }
    : { containerType: 'inline-size' };
  const outerClass = squareFrame
    ? 'relative pointer-events-none flex items-center justify-center'
    : 'absolute inset-0 pointer-events-none flex items-center justify-center';

  return (
    <div className={outerClass} style={outerStyle}>
      <div className="relative" style={{ width: '100%', maxHeight: '100%', aspectRatio: '1 / 1' }}>

        {/* z-0: PenlightBase（penlight 本体 + glow mask + 空ガラスデザイン） */}
        <div className="absolute inset-0 z-0 pointer-events-none">
          <PenlightBase
            config={config}
            showGloss={false}
            showEmptyGlass={!hasInsert}
          />
        </div>

        {/* z-[5]: ドーム発光グラデーション
            クリアガラス・月と星・ハートすべてに同一のグラデーションを適用し、
            どの中身でも同じ明るさに見えるようにする。
            PenlightBase 内の余分な発光オーバーレイは削除済み。          */}
        {config.isLightOn && (
          <div
            className="absolute inset-0 z-[5] pointer-events-none"
            style={{
              clipPath: `circle(${DOME_R}% at ${DOME_CX}% ${DOME_CY}%)`,
              WebkitClipPath: `circle(${DOME_R}% at ${DOME_CX}% ${DOME_CY}%)`,
              background: `radial-gradient(circle at ${DOME_CX}% ${DOME_CY}%, ${innerGlowColor}cc 0%, ${innerGlowColor}99 35%, ${innerGlowColor}66 70%, ${innerGlowColor}33 90%, transparent 100%)`,
            }}
          />
        )}

        {/* z-10: insert 中身（ドームのガラス内側にクリップ） */}
        <div
          className={`absolute inset-0 z-10 ${interactiveInsert ? 'pointer-events-auto' : 'pointer-events-none'}`}
          style={{
            clipPath: `circle(${DOME_R}% at ${DOME_CX}% ${DOME_CY}%)`,
            WebkitClipPath: `circle(${DOME_R}% at ${DOME_CX}% ${DOME_CY}%)`,
          }}
        >
          {insertOverlay ?? insertStickers.map(sticker => {
            const yBox = (sticker.y + INSERT_OFFSET_Y - PENLIGHT_TOP) * (53 / 36);
            return (
              <div
                key={sticker.id}
                className="absolute"
                style={{
                  left: `${sticker.x}%`,
                  top: `${yBox}%`,
                  width: `${32.6 * sticker.scale}%`,
                  aspectRatio: '304 / 260',
                  transform: `translate(-50%, -50%) rotate(${sticker.rotation}deg)${sticker.flipX ? ' scaleX(-1)' : ''}`,
                  zIndex: sticker.zIndex,
                  opacity: sticker.opacity ?? 1,
                }}
              >
                {(sticker.type === '3d-png' || sticker.type === 'preset') && sticker.imageUrl && (
                  <img
                    src={sticker.imageUrl}
                    alt=""
                    className="w-full h-full object-contain"
                    style={{ filter: sticker.cssFilter || undefined }}
                  />
                )}
                {sticker.svgKey === 'insert-oshi-name' && sticker.text && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span style={{
                      fontFamily: '"Zen Maru Gothic", sans-serif',
                      fontWeight: 800,
                      fontSize: `${oshiNameFontPx(sticker.text.length) / 380 * 100}cqw`,
                      color: 'rgba(255,255,255,0.45)',
                      textShadow: '-1px -1px 0 rgba(255,255,255,0.78), 1.5px 1.5px 2px rgba(100,80,160,0.45)',
                      letterSpacing: '0.05em',
                      whiteSpace: 'nowrap',
                    }}>{sticker.text}</span>
                  </div>
                )}
                {sticker.type === 'photo' && sticker.imageUrl && (
                  <div className="w-full h-full overflow-hidden rounded-full border-2 border-white shadow-md bg-white">
                    <img src={sticker.imageUrl} alt="" className="w-full h-full object-cover" />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* z-[15]: penlight_front（王冠を中身より手前に） */}
        {config.baseType === 'classic' && (
          <img
            src="/assets/hires/penlight_front.png"
            alt=""
            className="absolute inset-0 z-[15] w-full h-full object-contain pointer-events-none select-none"
          />
        )}

        {/* z-[20]: 襟オーバーレイ（1:1 box 座標のマスク） */}
        <div className="absolute inset-0 pointer-events-none z-[20]">
          <img
            src={baseSrc}
            alt=""
            className="w-full h-full object-contain"
            style={{
              WebkitMaskImage: collarMask,
              maskImage: collarMask,
            }}
          />
        </div>

        {/* z-[25]: dome_gloss（スケールなし、同じ 1:1 box に object-contain） */}
        {config.baseType === 'classic' && (
          <img
            src="/assets/hires/dome_gloss.png"
            alt="Glass Dome Gloss"
            className="absolute inset-0 z-[25] w-full h-full object-contain pointer-events-none select-none"
          />
        )}

        {/* z-[26]: ドーム光帯スイープ（ホーム画面専用）
            penlight_empty.png 1024×1024 基準:
              ドーム中心 (511.5, 267) → x=50%, y=26.1%
              ドーム半径 180px       → 17.6% → 直径 35.2%
            overflow:hidden + border-radius:50% でドーム円内にクリップ。
            filter/drop-shadow 不使用（iOS WebKit の矩形グロー防止）。       */}
        {showDomeSweep && domeSweepReady && <DomeSweep />}

      </div>
    </div>
  );
};
