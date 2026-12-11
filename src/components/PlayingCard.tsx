import React from 'react';
import { Card, CardBackId, Modality } from '../types/truco.ts';
import { isManilha, isZap, SUIT_SYMBOL } from '../engine/trucoRules.ts';

interface PlayingCardProps {
  card?: Card;
  faceDown?: boolean;
  hiddenBlind?: boolean;
  modality?: Modality;
  vira?: Card | null;
  cardBack?: CardBackId;
  size?: 'sm' | 'md' | 'trickLeader' | 'lg';
  trickStatus?: 'winning_mine' | 'winning_rival' | 'tied';
  disabled?: boolean;
  highlighted?: boolean;
  hinted?: boolean;
  coverPreview?: boolean;
  onClick?: () => void;
  label?: string;
}

const BACK_STYLES: Record<CardBackId, string> = {
  classico: 'bg-gradient-to-br from-emerald-900 via-[#0d2e1e] to-stone-950 border-amber-400/50',
  boteco_retro: 'bg-gradient-to-br from-amber-900 via-stone-900 to-amber-950 border-amber-300/60',
  ouro_imperial: 'bg-gradient-to-br from-yellow-700 via-amber-900 to-stone-950 border-yellow-300',
  neon_carbono: 'bg-gradient-to-br from-slate-900 via-emerald-950 to-black border-emerald-400/70',
  esmeralda_real: 'bg-gradient-to-br from-emerald-600 via-teal-900 to-stone-950 border-emerald-300',
  fogo_paulista: 'bg-gradient-to-br from-rose-700 via-red-950 to-stone-950 border-amber-400',
  dourado_mineiro: 'bg-gradient-to-br from-amber-500 via-yellow-900 to-stone-950 border-yellow-200',
  sombra_obsidian: 'bg-gradient-to-br from-zinc-800 via-neutral-950 to-black border-zinc-400/60',
  veludo_pro: 'bg-gradient-to-br from-blue-900 via-indigo-950 to-black border-amber-300 ring-1 ring-amber-400/40',
  relampago_pro: 'bg-gradient-to-br from-amber-500 via-stone-900 to-black border-yellow-300 ring-1 ring-yellow-300/60',
};

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  faceDown = false,
  hiddenBlind = false,
  modality = 'paulista',
  vira = null,
  cardBack = 'classico',
  size = 'lg',
  trickStatus,
  disabled = false,
  highlighted = false,
  hinted = false,
  coverPreview = false,
  onClick,
  label,
}) => {
  const sizeClasses =
    size === 'sm'
      ? 'w-12 h-[4.5rem] rounded-lg'
      : size === 'md'
      ? 'w-16 h-24 rounded-xl'
      : size === 'trickLeader'
      ? 'w-[4.75rem] h-[7.1rem] sm:w-[5.25rem] sm:h-[7.85rem] rounded-2xl'
      : 'w-[5.25rem] h-[7.6rem] sm:w-24 sm:h-36 rounded-2xl';

  if (faceDown || hiddenBlind || !card) {
    return (
      <button
        type="button"
        onClick={onClick}
        disabled={disabled || !onClick}
        aria-label={label || 'Carta coberta'}
        className={`relative select-none border-2 shadow-lg transition-transform duration-150 flex items-center justify-center overflow-hidden ${sizeClasses} ${
          BACK_STYLES[cardBack]
        } ${onClick && !disabled ? 'cursor-pointer active:scale-95 hover:-translate-y-1' : 'cursor-default'} ${
          hinted ? 'ring-2 ring-amber-400 ring-offset-2 ring-offset-[#121417]' : ''
        }`}
      >
        <div className="absolute inset-1.5 rounded-lg border border-white/15 flex items-center justify-center">
          <span className="text-amber-300/80 font-display font-bold text-lg">♣</span>
        </div>
        {hiddenBlind && (
          <span className="absolute bottom-1 text-[9px] font-semibold text-amber-200/90 bg-black/60 px-1.5 py-0.5 rounded">
            Escuro
          </span>
        )}
      </button>
    );
  }

  const isRed = card.suit === 'hearts' || card.suit === 'diamonds';
  const manilha = isManilha(card, modality, vira);
  const zap = isZap(card, modality, vira);
  const symbol = SUIT_SYMBOL[card.suit];

  const rankSize =
    size === 'sm'
      ? 'text-xs'
      : size === 'md'
      ? 'text-base'
      : size === 'trickLeader'
      ? 'text-lg sm:text-xl'
      : 'text-xl sm:text-2xl';
  const centerSuitSize =
    size === 'sm'
      ? 'text-lg'
      : size === 'md'
      ? 'text-2xl'
      : size === 'trickLeader'
      ? 'text-3xl sm:text-4xl'
      : 'text-4xl sm:text-5xl';

  const trickStatusClasses =
    trickStatus === 'winning_mine'
      ? 'ring-2 ring-emerald-400 shadow-lg shadow-emerald-500/40 -translate-y-1.5'
      : trickStatus === 'winning_rival'
      ? 'ring-2 ring-rose-400 shadow-lg shadow-rose-500/40 -translate-y-1.5'
      : trickStatus === 'tied'
      ? 'ring-2 ring-amber-400 shadow-lg shadow-amber-500/35 -translate-y-1'
      : '';

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || !onClick}
      aria-label={`${card.rank} de ${card.suit}${zap ? ' Zap' : manilha ? ' Manilha' : ''}`}
      className={`relative select-none bg-[#fafaf9] text-stone-900 shadow-xl transition-all duration-200 flex flex-col justify-between p-1.5 sm:p-2 overflow-hidden ${sizeClasses} ${
        zap
          ? 'border-2 border-emerald-500 ring-2 ring-amber-400/80 shadow-emerald-500/25'
          : manilha
          ? 'border-2 border-amber-500 ring-1 ring-amber-300/70'
          : 'border border-stone-300'
      } ${
        onClick && !disabled
          ? 'cursor-pointer active:scale-95 hover:-translate-y-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400'
          : 'cursor-default'
      } ${disabled && onClick ? 'opacity-65' : ''} ${
        highlighted ? '-translate-y-2 ring-2 ring-emerald-400' : ''
      } ${hinted ? 'ring-3 ring-amber-400 -translate-y-1.5' : ''} ${trickStatusClasses}`}
    >
      {/* Top left corner */}
      <div className={`flex flex-col items-center leading-none self-start ${isRed ? 'text-red-600' : 'text-stone-950'}`}>
        <span className={`font-display font-extrabold tracking-tight ${rankSize}`}>{card.rank}</span>
        <span className={size === 'sm' ? 'text-[10px]' : 'text-sm'}>{symbol}</span>
      </div>

      {/* Center suit */}
      <div className={`self-center leading-none ${centerSuitSize} ${isRed ? 'text-red-600' : 'text-stone-950'}`}>
        {symbol}
      </div>

      {/* Bottom right corner */}
      <div className={`flex flex-col items-center leading-none self-end rotate-180 ${isRed ? 'text-red-600' : 'text-stone-950'}`}>
        <span className={`font-display font-extrabold tracking-tight ${rankSize}`}>{card.rank}</span>
        <span className={size === 'sm' ? 'text-[10px]' : 'text-sm'}>{symbol}</span>
      </div>

      {/* Manilha / Zap badge */}
      {zap ? (
        <span className="absolute top-1 right-1 bg-emerald-700 text-amber-200 text-[9px] font-bold px-1.5 py-0.5 rounded shadow">
          ZAP
        </span>
      ) : manilha ? (
        <span className="absolute top-1 right-1 bg-amber-500 text-stone-950 text-[9px] font-bold px-1 py-0.5 rounded shadow">
          MAN
        </span>
      ) : null}

      {coverPreview ? (
        <span className="absolute bottom-1 left-1/2 -translate-x-1/2 bg-stone-900/90 border border-amber-400/70 text-amber-300 text-[9px] font-bold px-1.5 py-0.5 rounded shadow whitespace-nowrap">
          Cobrir
        </span>
      ) : (
        hinted && (
          <span className="absolute bottom-1 left-1/2 -translate-x-1/2 bg-amber-400 text-stone-950 text-[9px] font-bold px-1.5 py-0.5 rounded shadow whitespace-nowrap">
            Dica
          </span>
        )
      )}
    </button>
  );
};
