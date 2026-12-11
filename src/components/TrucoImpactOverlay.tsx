import React from 'react';
import { TrucoImpactEvent } from '../types/truco.ts';

interface TrucoImpactOverlayProps {
  impact: TrucoImpactEvent | null;
  batterySaver: boolean;
}

export const TrucoImpactOverlay: React.FC<TrucoImpactOverlayProps> = ({ impact, batterySaver }) => {
  if (!impact) return null;
  const isProEffect = Boolean(impact.isProEffect);

  return (
    <div
      key={impact.id}
      className="pointer-events-none fixed inset-0 z-50 flex flex-col items-center justify-center pb-24 sm:pb-12 overflow-hidden"
      aria-live="assertive"
    >
      {/* PRO golden radial flash */}
      {isProEffect && !batterySaver && (
        <div
          className="absolute inset-0 animate-glass-crack"
          style={{
            background:
              'radial-gradient(circle at center, rgba(251,191,36,0.28) 0%, rgba(217,119,6,0.12) 38%, transparent 72%)',
          }}
        />
      )}

      {/* Glass Crack Fissures Overlay */}
      {!batterySaver && (
        <svg
          viewBox="0 0 400 700"
          preserveAspectRatio="none"
          className="absolute inset-0 w-full h-full animate-glass-crack"
        >
          <g
            stroke={isProEffect ? 'rgba(253,224,71,0.82)' : 'rgba(255,255,255,0.65)'}
            strokeWidth={isProEffect ? '2.5' : '2'}
            fill="none"
            strokeLinecap="round"
          >
            <path d="M200 350 L145 270 L110 190 L60 120" />
            <path d="M200 350 L255 260 L300 175 L350 90" />
            <path d="M200 350 L130 390 L65 445 L10 510" />
            <path d="M200 350 L270 405 L335 465 L390 540" />
            <path d="M200 350 L195 230 L215 120" />
            <path d="M200 350 L210 465 L185 590" />
            <path d="M145 270 L180 250 L220 275 L255 260" strokeOpacity="0.55" />
            <path d="M130 390 L175 415 L225 410 L270 405" strokeOpacity="0.55" />
            {isProEffect && (
              <>
                <path d="M200 350 L95 310 L25 280" stroke="rgba(251,191,36,0.9)" />
                <path d="M200 350 L305 320 L375 290" stroke="rgba(251,191,36,0.9)" />
                <circle cx="200" cy="350" r="56" stroke="rgba(251,191,36,0.55)" strokeWidth="2" />
              </>
            )}
            <circle cx="200" cy="350" r="24" stroke="rgba(251,191,36,0.85)" strokeWidth="2.8" />
          </g>
        </svg>
      )}

      {/* Stylized Hand Slamming Down */}
      <div className={`relative flex flex-col items-center ${batterySaver ? '' : 'animate-hand-slam'}`}>
        <svg
          viewBox="0 0 160 160"
          className={`w-36 h-36 sm:w-44 sm:h-44 ${
            isProEffect
              ? 'drop-shadow-[0_12px_36px_rgba(251,191,36,0.6)]'
              : 'drop-shadow-[0_12px_28px_rgba(0,0,0,0.85)]'
          }`}
        >
          <defs>
            <linearGradient id="handGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={isProEffect ? '#fef08a' : '#fde68a'} />
              <stop offset="100%" stopColor={isProEffect ? '#b45309' : '#d97706'} />
            </linearGradient>
          </defs>
          {/* Stylized palm & fingers slamming */}
          <path
            d="M44 76 V34 a8 8 0 0 1 16 0 v32 V24 a8 8 0 0 1 16 0 v42 V28 a8 8 0 0 1 16 0 v38 V42 a8 8 0 0 1 16 0 v56 c0 24 -16 42 -40 42 h-14 c-22 0 -36 -16 -38 -36 l-6 -28 a8 8 0 0 1 15 -4 l9 16 V76 z"
            fill="url(#handGrad)"
            stroke="#1c1917"
            strokeWidth="4"
            strokeLinejoin="round"
          />
        </svg>

        <div
          className={`mt-2 px-6 py-3 rounded-2xl bg-black/90 border-2 shadow-2xl text-center ${
            isProEffect ? 'border-amber-300 shadow-amber-500/30' : 'border-amber-400'
          }`}
        >
          {isProEffect && (
            <div className="text-[10px] font-extrabold uppercase tracking-widest text-amber-300 mb-0.5">
              ⚡ Impacto PRO
            </div>
          )}
          <div className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight text-amber-400 drop-shadow">
            {impact.label}
          </div>
          <div className="text-xs sm:text-sm font-semibold text-stone-200 mt-1">
            {impact.callerName} pediu {impact.targetValue} tentos
          </div>
        </div>
      </div>
    </div>
  );
};
