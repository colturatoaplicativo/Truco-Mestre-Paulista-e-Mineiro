import React from 'react';

interface CreatorBadgeProps {
  compact?: boolean;
  fullLabel?: boolean;
}

export const CreatorBadge: React.FC<CreatorBadgeProps> = ({
  compact = false,
  fullLabel = false,
}) => {
  return (
    <span
      className={`inline-flex items-center gap-0.5 rounded bg-amber-400 text-stone-950 font-display font-extrabold tracking-tight shrink-0 whitespace-nowrap border border-amber-200/80 shadow-sm ${
        compact ? 'px-1 py-0.5 text-[9px] leading-none' : 'px-1.5 py-0.5 text-[10px] leading-none'
      }`}
    >
      <span>👑</span>
      <span>{fullLabel ? 'Criador • PRO Vitalício' : 'Criador'}</span>
    </span>
  );
};

interface ProBadgeProps {
  compact?: boolean;
  onClick?: () => void;
}

export const ProBadge: React.FC<ProBadgeProps> = ({ compact = false, onClick }) => {
  const cls = `inline-flex items-center gap-0.5 rounded bg-gradient-to-r from-amber-400 to-yellow-300 text-stone-950 font-display font-extrabold tracking-tight shrink-0 whitespace-nowrap border border-amber-100/80 shadow-sm ${
    compact ? 'px-1 py-0.5 text-[9px] leading-none' : 'px-1.5 py-0.5 text-[10px] leading-none'
  }`;

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        className={`${cls} hover:brightness-110 active:scale-95 transition`}
      >
        <span>⚡</span>
        <span>PRO</span>
      </button>
    );
  }

  return (
    <span className={cls}>
      <span>⚡</span>
      <span>PRO</span>
    </span>
  );
};
