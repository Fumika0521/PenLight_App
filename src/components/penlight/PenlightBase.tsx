import React from 'react';
import { PenlightConfig } from '../../types';

interface PenlightBaseProps {
  config: PenlightConfig;
  className?: string;
  showInsidePhoto?: boolean;
  showGloss?: boolean;
  showEmptyGlass?: boolean;
  /** @deprecated no longer used */
  previewGlow?: boolean;
  /** @deprecated no longer used */
  containerAspect?: number;
}

// Kept for GalleryModal and InteractiveCanvas compatibility
export const HEAD_SCALE = 1.15;
export const HEAD_ORIGIN = '50% 43.9%';

const BASE_IMAGES: Record<string, string> = {
  classic: '/assets/hires/penlight_empty.png',
  heart2: '/assets/hires/penlight_heart2_realistic.png',
  panel: '/assets/hires/penlight_panel_realistic.png',
  wand: '/assets/hires/penlight_wand.svg',
};

export const PenlightBase: React.FC<PenlightBaseProps> = ({
  config,
  className = 'w-full h-full',
  showInsidePhoto = true,
  showGloss = false,
  showEmptyGlass = false,
}) => {
  const { baseType, glowColor, isLightOn, glowMode, insidePhotoUrl } = config;
  const imageSrc = BASE_IMAGES[baseType] || BASE_IMAGES.classic;
  const pulseClass = glowMode === 'pulse' ? ' animate-pulse' : '';

  // Dome position in natural 1024×1024 image coordinates (penlight_empty_fixed.png):
  //   dome center: row 266 → 26.0%, col 511 → 49.95% ≈ 50%
  const DOME_TOP  = '26.0%';
  const DOME_W    = '33.4%';

  return (
    // Outer wrapper: flex-centers the 1:1 box in any container shape
    <div
      className={`relative w-full h-full select-none pointer-events-none flex items-center justify-center ${className}`}
    >
      {/*
        1:1 coordinate box — matches the 1024×1024 penlight image square.
        overflow: visible so the glow (150% × 150%, -25% offset) can bleed out.
      */}
      <div
        className="relative"
        style={{ width: '100%', maxHeight: '100%', aspectRatio: '1 / 1' }}
      >

        {/* ── Glow layer ──────────────────────────────────────────────────
            penlight_glow.png is 1536×1536 with 256px margins (25% of 1024).
            Displayed at 150% / -25% so its 1024×1024 content aligns with
            the penlight image exactly.

            Technique: background-color = glowColor, shaped by
            -webkit-mask-image / mask-image = penlight_glow.png.
            • No filter anywhere → no iOS WebKit rectangular-clip bug.
            • mask + bg-color on the SAME element → safe.
        ────────────────────────────────────────────────────────────────── */}
        {baseType === 'classic' && (
          <div
            className={`absolute z-[1]${pulseClass}`}
            style={{
              width: '150%',
              aspectRatio: '1 / 1',   // keeps square even when height% is ambiguous
              top: '-25%',
              left: '-25%',
              backgroundColor: glowColor,
              WebkitMaskImage: "url('/assets/hires/penlight_glow.png')",
              maskImage: "url('/assets/hires/penlight_glow.png')",
              WebkitMaskSize: '100% 100%',
              maskSize: '100% 100%',
              WebkitMaskRepeat: 'no-repeat',
              maskRepeat: 'no-repeat',
              WebkitMaskPosition: 'center',
              maskPosition: 'center',
              opacity: isLightOn ? 1 : 0,
              transition: 'opacity 0.3s ease, background-color 0.3s ease',
            } as React.CSSProperties}
          />
        )}

        {/* ── Penlight body ─────────────────────────────────────────────── */}
        <img
          src={imageSrc}
          alt={`Penlight ${baseType}`}
          className="absolute inset-0 z-[5] w-full h-full object-contain pointer-events-none drop-shadow-[0_12px_22px_rgba(0,0,0,0.1)]"
        />

        {/* ── Inside photo ─────────────────────────────────────────────── */}
        {showInsidePhoto && insidePhotoUrl && (
          <div
            className="absolute z-[25] pointer-events-none overflow-hidden flex items-center justify-center shadow-sm"
            style={{
              top: baseType === 'wand' ? '20%' : DOME_TOP,
              left: '50%',
              transform: 'translate(-50%, -50%)',
              width: '28%',
              height: '28%',
              borderRadius: '50%',
              border: '2px solid rgba(255,255,255,0.9)',
              boxShadow: `0 0 6px ${glowColor}88`,
            }}
          >
            <img src={insidePhotoUrl} alt="inside oshi avatar" className="w-full h-full object-cover" />
          </div>
        )}

        {/* ── Dome glow overlay (empty glass mode) ─────────────────────── */}
        {baseType === 'classic' && showEmptyGlass && (
          <div
            className="absolute z-[21] pointer-events-none"
            style={{
              top: DOME_TOP,
              left: '50%',
              width: DOME_W,
              aspectRatio: '1 / 1',
              borderRadius: '50%',
              transform: 'translate(-50%, -50%)',
              background: glowColor === '#F4F8FF'
                ? 'radial-gradient(circle closest-side at 50% 50%, rgba(255,255,255,0.7) 0%, rgba(220,235,255,0.4) 55%, transparent 100%)'
                : `radial-gradient(circle closest-side at 50% 50%, ${glowColor}70 0%, ${glowColor}40 55%, transparent 100%)`,
            }}
          />
        )}

        {/* ── Empty glass insert (moon-star design) ────────────────────── */}
        {baseType === 'classic' && showEmptyGlass && (
          <div
            className="absolute z-[23] pointer-events-none"
            style={{
              top: DOME_TOP,
              left: '50%',
              width: DOME_W,
              aspectRatio: '304 / 260',
              transform: 'translate(-50%, -50%)',
            }}
          >
            <img
              src="/assets/stickers/insert_empty_glass.png"
              alt=""
              className="w-full h-full object-contain pointer-events-none select-none"
              style={{ clipPath: 'ellipse(48% 56% at 50% 49%)' }}
            />
          </div>
        )}

        {/* ── Dome gloss ───────────────────────────────────────────────── */}
        {showGloss && baseType === 'classic' && (
          <img
            src="/assets/hires/dome_gloss.png"
            alt="Glass Dome Gloss"
            className="absolute inset-0 z-[30] w-full h-full object-contain pointer-events-none select-none"
          />
        )}

      </div>
    </div>
  );
};
