import React from 'react';
import { Check, Crown, Lock, Sparkles, Zap } from 'lucide-react';
import { UserProfileState } from '../types/truco.ts';
import {
  isCreatorAccount,
  isProAccount,
  normalizeSeasonPass,
  SEASON_PASS_TIERS,
  SEASON_PASS_TITLE,
} from '../engine/progression.ts';

interface SeasonPassCardProps {
  profile: UserProfileState;
  onClaimTier: (tier: number, track: 'free' | 'vip') => void;
  onBuyVipPass: () => void;
  onOpenProModal?: () => void;
}

export const SeasonPassCard: React.FC<SeasonPassCardProps> = ({
  profile,
  onClaimTier,
  onBuyVipPass,
  onOpenProModal,
}) => {
  const isCreator = isCreatorAccount(profile);
  const isPro = isProAccount(profile);
  const season = normalizeSeasonPass(profile.seasonPass, isPro);
  const maxXp = SEASON_PASS_TIERS[SEASON_PASS_TIERS.length - 1]?.xpRequired || 920;
  const pct = isCreator ? 100 : Math.min(100, Math.round((season.xp / maxXp) * 100));
  const unlockedTierCount = isCreator
    ? SEASON_PASS_TIERS.length
    : SEASON_PASS_TIERS.filter((t) => season.xp >= t.xpRequired).length;

  return (
    <section className="p-4 rounded-2xl bg-gradient-to-br from-[#181b20] via-[#1b1f27] to-[#231b0e] border border-amber-400/40 space-y-3.5">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div>
          <div className="flex items-center gap-2 text-amber-300 font-display font-extrabold text-base sm:text-lg">
            <Crown className="w-5 h-5 text-amber-400 shrink-0" />
            <span>{SEASON_PASS_TITLE}</span>
          </div>
          <p className="text-xs text-stone-300 mt-0.5">
            Ganhe XP de Temporada em partidas (+45 vitória / +20 derrota) e no Check-in Diário.
          </p>
        </div>

        {isCreator || season.vipActive ? (
          <span className="px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-xs font-extrabold flex items-center gap-1.5 shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
            <span>
              {isCreator
                ? 'Criador · Tudo Liberado ✓'
                : isPro
                ? 'VIP Incluído no PRO ✓'
                : 'Passe VIP Ativo ✓'}
            </span>
          </span>
        ) : (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onBuyVipPass}
              className="min-h-[38px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-xs font-extrabold flex items-center gap-1"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>Passe VIP · R$ 9,90</span>
            </button>
            {onOpenProModal && (
              <button
                type="button"
                onClick={onOpenProModal}
                className="min-h-[38px] px-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-amber-200 text-[11px] font-bold flex items-center gap-1"
                title="Jogadores PRO Vitalício ganham o Passe VIP grátis"
              >
                <Zap className="w-3 h-3 text-amber-400" />
                <span>PRO</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Seasonal XP Progress Bar */}
      <div className="p-3 rounded-xl bg-black/45 border border-white/10 space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-stone-200">
            Patamar {unlockedTierCount}/{SEASON_PASS_TIERS.length}
          </span>
          <span className="font-mono-tab font-bold text-amber-300">
            {season.xp} / {maxXp} XP da Temporada
          </span>
        </div>
        <div className="h-2.5 rounded-full bg-black/60 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 via-amber-400 to-yellow-300 transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {/* 8-Tier Free & VIP Rewards List */}
      <div className="space-y-2 max-h-96 overflow-y-auto pr-0.5">
        {SEASON_PASS_TIERS.map((t) => {
          const reached = isCreator || season.xp >= t.xpRequired;
          const freeClaimed = season.claimedFreeTiers.includes(t.tier);
          const vipClaimed = season.claimedVipTiers.includes(t.tier);

          return (
            <div
              key={t.tier}
              className={`p-3 rounded-2xl border space-y-2 ${
                reached
                  ? 'bg-black/45 border-amber-400/35'
                  : 'bg-black/25 border-white/10 opacity-85'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span
                    className={`w-6 h-6 rounded-lg font-mono-tab text-xs font-extrabold flex items-center justify-center ${
                      reached ? 'bg-amber-400 text-stone-950' : 'bg-white/10 text-stone-300'
                    }`}
                  >
                    {t.tier}
                  </span>
                  <span className="text-xs font-bold text-white">Nível {t.tier}</span>
                </div>
                <span className="font-mono-tab text-[11px] text-stone-400">
                  {t.xpRequired} XP
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {/* Free Track */}
                <div className="p-2 rounded-xl bg-white/5 border border-white/10 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-lg shrink-0">{t.freeReward.emoji}</span>
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase tracking-wider text-emerald-300 font-bold">
                        Grátis
                      </div>
                      <div className="text-xs font-semibold text-white truncate">
                        {t.freeReward.label}
                      </div>
                    </div>
                  </div>
                  {freeClaimed ? (
                    <span className="text-[11px] font-bold text-emerald-400 flex items-center gap-0.5 shrink-0">
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!reached}
                      onClick={() => onClaimTier(t.tier, 'free')}
                      className="min-h-[34px] px-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-white/10 text-stone-950 disabled:text-stone-500 text-[11px] font-extrabold shrink-0"
                    >
                      {reached ? 'Pegar' : 'Bloq.'}
                    </button>
                  )}
                </div>

                {/* VIP Track */}
                <div
                  className={`p-2 rounded-xl border flex items-center justify-between gap-2 ${
                    season.vipActive
                      ? 'bg-amber-500/10 border-amber-400/35'
                      : 'bg-black/40 border-white/10'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-lg shrink-0">{t.vipReward.emoji}</span>
                    <div className="min-w-0">
                      <div className="text-[10px] uppercase tracking-wider text-amber-300 font-bold flex items-center gap-1">
                        {!season.vipActive && <Lock className="w-2.5 h-2.5" />}
                        <span>VIP</span>
                      </div>
                      <div className="text-xs font-semibold text-white truncate">
                        {t.vipReward.label}
                      </div>
                    </div>
                  </div>
                  {vipClaimed ? (
                    <span className="text-[11px] font-bold text-amber-300 flex items-center gap-0.5 shrink-0">
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  ) : !season.vipActive ? (
                    <button
                      type="button"
                      onClick={onBuyVipPass}
                      className="min-h-[34px] px-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-[10px] font-bold shrink-0"
                    >
                      VIP
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={!reached}
                      onClick={() => onClaimTier(t.tier, 'vip')}
                      className="min-h-[34px] px-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:bg-white/10 text-stone-950 disabled:text-stone-500 text-[11px] font-extrabold shrink-0"
                    >
                      {reached ? 'Pegar' : 'Bloq.'}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
