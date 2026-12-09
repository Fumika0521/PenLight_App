import React, { useRef, useState, useEffect } from 'react';
import { PenlightConfig } from '../../types';

interface PenlightBaseProps {
  config: PenlightConfig;
  className?: string;
  showInsidePhoto?: boolean;
  showGloss?: boolean;
  showEmptyGlass?: boolean;
  /**
   * Preview glow mode — only used in ColorCustomizationModal.
   * true  → radial-gradient ambient halo (iOS-safe, no filter)
   * false → original large drop-shadow (work screen / home screen)
   */
  previewGlow?: boolean;
  containerAspect?: number;
}

export const HEAD_SCALE = 1.15;
export const HEAD_ORIGIN = '50% 43.9%';

const BASE_IMAGES: Record<string, string> = {
  classic: '/assets/hires/penlight_empty.png',
  heart2: '/assets/hires/penlight_heart2_realistic.png',
  panel: '/assets/hires/penlight_panel_realistic.png',
  wand: '/assets/hires/penlight_wand.svg',
};

function classicCutoffPct(aspect: number): number {
  const topOffset = aspect < 1 ? (1 - aspect) / 2 : 0;
  return (topOffset + (408 / 1024) * Math.min(aspect, 1)) * 100;
}

/** Row 260 of 1024px image = dome center */
function domeCenterPct(aspect: number): number {
  const topOffset = aspect < 1 ? (1 - aspect) / 2 : 0;
  return (topOffset + (260 / 1024) * Math.min(aspect, 1)) * 100;
}

// ---------------------------------------------------------------------------
// Cross-fade helpers
// ---------------------------------------------------------------------------

interface FadeOutGlowProps {
  glowFilter: string;
  headTransform: string;
  headOrigin: string;
  headMask: string;
  imageSrc: string;
}

/**
 * Original mode only: fades the previous drop-shadow glow out over 250 ms (opacity only).
 * filter + WebkitMaskImage are on the SAME element — avoids iOS WebKit rectangular artifact.
 */
const FadeOutGlow: React.FC<FadeOutGlowProps> = React.memo(
  ({ glowFilter, headTransform, headOrigin, headMask, imageSrc }) => {
    const [opacity, setOpacity] = useState(1);
    useEffect(() => {
      const id = requestAnimationFrame(() => setOpacity(0));
      return () => cancelAnimationFrame(id);
    }, []);
    return (
      <div
        className="absolute inset-0 z-[11] pointer-events-none"
        style={{
          transform: headTransform,
          transformOrigin: headOrigin,
          filter: glowFilter,
          WebkitMaskImage: headMask,
          maskImage: headMask,
          opacity,
          transition: 'opacity 0.25s ease',
          willChange: 'opacity',
        }}
      >
        <img src={imageSrc} alt="" className="w-full h-full object-contain pointer-events-none" />
      </div>
    );
  }
);
FadeOutGlow.displayName = 'FadeOutGlow';

/** Preview mode only: fades the previous ambient radial-gradient out. */
const FadeOutAmbient: React.FC<{ background: string }> = React.memo(({ background }) => {
  const [opacity, setOpacity] = useState(1);
  useEffect(() => {
    const id = requestAnimationFrame(() => setOpacity(0));
    return () => cancelAnimationFrame(id);
  }, []);
  return (
    <div
      className="absolute inset-0 z-[1] pointer-events-none"
      style={{ background, opacity, transition: 'opacity 0.25s ease', willChange: 'opacity' }}
    />
  );
});
FadeOutAmbient.displayName = 'FadeOutAmbient';

// ---------------------------------------------------------------------------
// PenlightBase
// ---------------------------------------------------------------------------

export const PenlightBase: React.FC<PenlightBaseProps> = ({
  config,
  className = 'w-full h-full',
  showInsidePhoto = true,
  showGloss = false,
  showEmptyGlass = false,
  previewGlow = false,
  containerAspect,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [containerSize, setContainerSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (height > 0)
        setContainerSize(prev =>
          prev && Math.abs(prev.w - width) < 0.5 && Math.abs(prev.h - height) < 0.5
            ? prev
            : { w: width, h: height }
        );
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const measuredAspect = containerSize ? containerSize.w / containerSize.h : null;
  const effectiveAspect = measuredAspect ?? containerAspect;

  const { baseType, glowColor, glowIntensity, isLightOn, glowMode, insidePhotoUrl } = config;

  const imageSrc = BASE_IMAGES[baseType] || BASE_IMAGES.classic;

  // --- Head/handle boundary ---
  let headCutoff = '43.8%';
  let headFade   = '44.1%';
  let headOriginY = 43.9;

  if (baseType === 'heart2') {
    headCutoff = '43.8%'; headFade = '44.1%';
  } else if (baseType === 'panel') {
    headCutoff = '45%';   headFade = '48%';
  } else if (baseType === 'wand') {
    headCutoff = '38%';   headFade = '42%';
  }

  if (effectiveAspect !== undefined && (baseType === 'classic' || baseType === 'heart2')) {
    const pct = classicCutoffPct(effectiveAspect);
    headCutoff  = `${pct.toFixed(1)}%`;
    headFade    = `${(pct + 0.3).toFixed(1)}%`;
    headOriginY = pct + 0.15;
  }

  const headOrigin    = `50% ${headOriginY.toFixed(2)}%`;
  const headMask      = `linear-gradient(to bottom, black 0%, black ${headCutoff}, transparent ${headFade})`;
  const headTransform = `scale(${HEAD_SCALE})`;

  // Collar band mask (for white-plate / collar copy layers)
  let collarTopY = 41.3;
  if (effectiveAspect !== undefined && (baseType === 'classic' || baseType === 'heart2')) {
    const topOffset = effectiveAspect < 1 ? (1 - effectiveAspect) / 2 : 0;
    collarTopY = (topOffset + (368 / 1024) * Math.min(effectiveAspect, 1)) * 100;
  }
  const collarBandMask = `linear-gradient(to bottom, transparent 0%, transparent ${(collarTopY - 0.3).toFixed(1)}%, black ${collarTopY.toFixed(1)}%, black ${headCutoff}, transparent ${headFade})`;

  // Handle shadow Y
  let bottomRingY = 71.9;
  if (effectiveAspect !== undefined && baseType === 'classic') {
    const topOffset = effectiveAspect < 1 ? (1 - effectiveAspect) / 2 : 0;
    bottomRingY = (topOffset + (877 / 1024) * Math.min(effectiveAspect, 1)) * 100;
  }

  // --- Dome center for preview ambient glow ---
  // Dome center row = 260 / 1024. After scale(1.15) about headOriginY, the visual
  // dome center shifts slightly upward.
  let domeCenterY = 33.0;
  if (effectiveAspect !== undefined && (baseType === 'classic' || baseType === 'heart2')) {
    domeCenterY = domeCenterPct(effectiveAspect);
  }
  // Visual dome center after HEAD_SCALE transform
  const previewDomeCenterY = headOriginY + (domeCenterY - headOriginY) * HEAD_SCALE;

  // --- Glow builders ---

  /** Original large glow (work screen / home screen) */
  const makeGlowFilter = (color: string) =>
    `drop-shadow(0 0 ${6 * glowIntensity}px ${color}) ` +
    `drop-shadow(0 0 ${18 * glowIntensity}px ${color}) ` +
    `drop-shadow(0 0 ${34 * glowIntensity}px ${color}cc) ` +
    `drop-shadow(0 0 ${54 * glowIntensity}px ${color}66) ` +
    `drop-shadow(0 0 ${76 * glowIntensity}px ${color}25)`;

  /**
   * Preview ambient halo (color picker only) — no filter, iOS-safe.
   * Smooth bell curve — no hard transparent→opaque edge (avoids ring artifact).
   * Starts low at center (0.12), peaks just outside dome (0.32 at 50%), fades outward.
   * Dome radius ≈ 19cqw. Gradient radius = 42cqw ≈ 2.2× dome radius.
   * hex: 1E=0.12, 2D=0.18, 52=0.32, 40=0.25, 26=0.15
   */
  // Home screen reference drop-shadow: 6/18/34/54/76px × glowIntensity.
  // Preview ≈ 65% of home screen height → scale 0.65 → max blur ≈ 49px ≈ 26cqw from dome edge.
  // Dome radius ≈ 19cqw → total gradient radius from dome center = 19+26 = 45cqw.
  // Peak just outside dome edge (48%), smooth fade to 2.4× dome radius (100%).
  const makeAmbientBg = (color: string) =>
    `radial-gradient(circle 45cqw at 50% ${previewDomeCenterY.toFixed(1)}%, ` +
    `${color}26 0%, ${color}33 42%, ${color}66 48%, ${color}52 58%, ${color}33 72%, ${color}1A 86%, transparent 100%)`;

  // --- Cross-fade state ---
  const prevGlowColorRef = useRef(glowColor);
  const [fadingGlow, setFadingGlow] = useState<{
    glowFilter: string;  // original mode
    ambientBg: string;   // preview mode
    key: number;
  } | null>(null);
  const fadeKeyRef = useRef(0);

  useEffect(() => {
    if (!isLightOn) {
      setFadingGlow(null);
      prevGlowColorRef.current = glowColor;
      return;
    }
    if (glowColor !== prevGlowColorRef.current) {
      const prevColor = prevGlowColorRef.current;
      prevGlowColorRef.current = glowColor;
      const key = ++fadeKeyRef.current;
      setFadingGlow({
        glowFilter: previewGlow ? '' : makeGlowFilter(prevColor),
        ambientBg:  previewGlow ? makeAmbientBg(prevColor) : '',
        key,
      });
      const t = setTimeout(() => setFadingGlow(f => f?.key === key ? null : f), 300);
      return () => clearTimeout(t);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [glowColor, isLightOn]);

  const pulseClass = glowMode === 'pulse' ? ' animate-pulse' : '';

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full select-none pointer-events-none ${className}`}
      style={{ containerType: 'inline-size' } as React.CSSProperties}
    >
      {/* 0. Handle drop-shadow ellipse */}
      {baseType === 'classic' && (
        <div
          className="absolute z-[2] pointer-events-none"
          style={{
            left: '50%',
            top: `${bottomRingY.toFixed(1)}%`,
            transform: 'translate(-50%, -25%)',
            width: '18%',
            height: 0,
            paddingBottom: '3.3%',
            borderRadius: '50%',
            background: 'radial-gradient(ellipse at center, rgba(120,90,110,0.28) 0%, rgba(120,90,110,0.12) 45%, transparent 75%)',
            filter: 'blur(2px)',
          }}
        />
      )}

      {/* ------------------------------------------------------------------ */}
      {/* HOME SCREEN AMBIENT GLOW (showEmptyGlass only)                      */}
      {/* Replicates editor's "white canvas + drop-shadow" look:              */}
      {/* white at dome center → bright glowColor at dome edge → transparent  */}
      {/* ------------------------------------------------------------------ */}
      {showEmptyGlass && baseType === 'classic' && isLightOn && !previewGlow && (
        <div
          className="absolute inset-0 z-[0] pointer-events-none"
          style={{
            background: glowColor === '#F4F8FF'
              ? `radial-gradient(circle 80cqw at 50% ${previewDomeCenterY.toFixed(1)}%, rgba(220,235,255,0.2) 0%, rgba(200,220,255,0.08) 55%, transparent 90%)`
              : `radial-gradient(circle 80cqw at 50% ${previewDomeCenterY.toFixed(1)}%, ${glowColor}14 0%, ${glowColor}18 20%, ${glowColor}10 45%, ${glowColor}08 65%, ${glowColor}02 82%, transparent 100%)`,
            WebkitMaskImage: 'linear-gradient(to bottom, transparent 0%, black 18%)',
            maskImage: 'linear-gradient(to bottom, transparent 0%, black 18%)',
          }}
        />
      )}

      {/* ------------------------------------------------------------------ */}
      {/* PREVIEW GLOW (ColorCustomizationModal only)                         */}
      {/* Radial-gradient ambient halo — no filter → iOS-safe                 */}
      {/* Placed at z-[1] (before all masked layers). No mask applied.        */}
      {/* ------------------------------------------------------------------ */}
      {previewGlow && isLightOn && (
        <div
          className={`absolute inset-0 z-[1] pointer-events-none${pulseClass}`}
          style={{ background: makeAmbientBg(glowColor) }}
        />
      )}
      {previewGlow && isLightOn && fadingGlow?.ambientBg && (
        <FadeOutAmbient key={`ambient-${fadingGlow.key}`} background={fadingGlow.ambientBg} />
      )}

      {/* ------------------------------------------------------------------ */}
      {/* 1. Main 3D Penlight — handle only (head masked out)                 */}
      {/* ------------------------------------------------------------------ */}
      <img
        src={imageSrc}
        alt={`Penlight ${baseType}`}
        className="absolute inset-0 z-[5] w-full h-full object-contain pointer-events-none drop-shadow-[0_12px_22px_rgba(0,0,0,0.1)]"
        style={{
          WebkitMaskImage: `linear-gradient(to bottom, transparent 0%, transparent ${headCutoff}, black ${headFade})`,
          maskImage:        `linear-gradient(to bottom, transparent 0%, transparent ${headCutoff}, black ${headFade})`,
        }}
      />

      {/* ------------------------------------------------------------------ */}
      {/* 2. Head glow (original mode only — large drop-shadow)               */}
      {/* filter + WebkitMaskImage on SAME element → no iOS WebKit rect bug  */}
      {/* ------------------------------------------------------------------ */}
      {isLightOn && !previewGlow && (
        <div
          className={`absolute inset-0 z-[10] pointer-events-none${pulseClass}`}
          style={{
            transform: headTransform,
            transformOrigin: headOrigin,
            filter: makeGlowFilter(glowColor),
            WebkitMaskImage: headMask,
            maskImage: headMask,
            willChange: 'opacity',
          }}
        >
          <img src={imageSrc} alt="" className="w-full h-full object-contain pointer-events-none" />
        </div>
      )}

      {/* 2a. Cross-fade (original mode only): previous drop-shadow fades out */}
      {!previewGlow && isLightOn && fadingGlow?.glowFilter && (
        <FadeOutGlow
          key={fadingGlow.key}
          glowFilter={fadingGlow.glowFilter}
          headTransform={headTransform}
          headOrigin={headOrigin}
          headMask={headMask}
          imageSrc={imageSrc}
        />
      )}

      {/* 2.1 Collar white plate — blocks glow bleed through collar pixels */}
      {(baseType === 'classic' || baseType === 'heart2') && (
        <div
          className="absolute inset-0 z-[12] pointer-events-none"
          style={{
            transform: headTransform,
            transformOrigin: headOrigin,
            WebkitMaskImage: collarBandMask,
            maskImage: collarBandMask,
          }}
        >
          <img src={imageSrc} alt="" className="w-full h-full object-contain pointer-events-none"
            style={{ filter: 'brightness(0) invert(1)' }} />
        </div>
      )}

      {/* 2.2 Collar image copy — actual collar pixels above white plate */}
      {(baseType === 'classic' || baseType === 'heart2') && (
        <div
          className="absolute inset-0 z-[14] pointer-events-none"
          style={{
            transform: headTransform,
            transformOrigin: headOrigin,
            WebkitMaskImage: collarBandMask,
            maskImage: collarBandMask,
          }}
        >
          <img src={imageSrc} alt="" className="w-full h-full object-contain pointer-events-none" />
        </div>
      )}

      {/* 3. Scaled head image */}
      <div
        className="absolute inset-0 z-[20] pointer-events-none"
        style={{
          transform: headTransform,
          transformOrigin: headOrigin,
          WebkitMaskImage: headMask,
          maskImage: headMask,
        }}
      >
        <img src={imageSrc} alt="" className="w-full h-full object-contain pointer-events-none" />
      </div>

      {/* 4. Inside photo */}
      {showInsidePhoto && insidePhotoUrl && (
        <div
          className="absolute z-[25] pointer-events-none overflow-hidden flex items-center justify-center shadow-sm"
          style={{
            top: baseType === 'wand' ? '20%' : '24%',
            left: '50%',
            transform: `translate(-50%, -50%) ${headTransform}`,
            transformOrigin: headOrigin,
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

      {/* 4.4. Dome glow (empty glass mode — matches editor clear-glass look) */}
      {baseType === 'classic' && showEmptyGlass && (
        <div className="absolute inset-0 z-[21] pointer-events-none flex items-center justify-center">
          <div className="relative" style={{ width: '100%', aspectRatio: '1 / 1', maxHeight: '100%' }}>
            <div
              className="absolute"
              style={{
                top: '23.3%', left: '50%',
                width: '44%', aspectRatio: '1 / 1',
                transform: `translate(-50%, -50%) ${headTransform}`,
                transformOrigin: headOrigin,
                background: glowColor === '#F4F8FF'
                  ? 'radial-gradient(circle at 50% 50%, rgba(255,255,255,0.3) 0%, rgba(220,235,255,0.1) 55%, transparent 85%)'
                  : `radial-gradient(circle at 50% 50%, ${glowColor}0E 0%, ${glowColor}07 55%, transparent 85%)`,
              }}
            />
          </div>
        </div>
      )}

      {/* 4.5. Empty Glass Insert */}
      {baseType === 'classic' && showEmptyGlass && (
        <div className="absolute inset-0 z-[23] pointer-events-none flex items-center justify-center">
          <div className="relative" style={{ width: '100%', aspectRatio: '1 / 1', maxHeight: '100%' }}>
            <div
              className="absolute"
              style={{
                top: '23.3%', left: '50%', width: '34.2%', aspectRatio: '304 / 260',
                transform: `translate(-50%, -50%) ${headTransform}`,
                transformOrigin: headOrigin,
              }}
            >
              <img
                src="/assets/stickers/insert_empty_glass.png"
                alt=""
                className="w-full h-full object-contain pointer-events-none select-none"
                style={{
                  clipPath: 'ellipse(48% 56% at 50% 49%)',
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* 4.6. Collar overlay (empty glass mode) */}
      {baseType === 'classic' && showEmptyGlass && (
        <div
          className="absolute inset-0 z-[24] pointer-events-none"
          style={{
            WebkitMaskImage: `linear-gradient(to bottom, transparent 0%, transparent ${headCutoff}, black ${headFade})`,
            maskImage: `linear-gradient(to bottom, transparent 0%, transparent ${headCutoff}, black ${headFade})`,
          }}
        >
          <img src={imageSrc} alt="" className="w-full h-full object-contain pointer-events-none" />
        </div>
      )}

      {/* 5. Dome Gloss */}
      {showGloss && baseType === 'classic' && (
        <img
          src="/assets/hires/dome_gloss.png"
          alt="Glass Dome Gloss"
          className="absolute inset-0 z-[30] w-full h-full object-contain pointer-events-none select-none"
          style={{ transform: headTransform, transformOrigin: headOrigin }}
        />
      )}
    </div>
  );
};
