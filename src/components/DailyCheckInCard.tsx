import React, { useState } from 'react';
import { CalendarCheck, Check, Coins } from 'lucide-react';
import { UserProfileState } from '../types/truco.ts';
import { DAILY_CHECKIN_REWARDS, getDailyCheckInStatus } from '../engine/progression.ts';

interface DailyCheckInCardProps {
  profile: UserProfileState;
  onClaimCheckIn: () => { coins: number; xp: number; day: number } | null;
  onOpenAuth: () => void;
}

export const DailyCheckInCard: React.FC<DailyCheckInCardProps> = ({
  profile,
  onClaimCheckIn,
  onOpenAuth,
}) => {
  const [justClaimedText, setJustClaimedText] = useState('');
  const status = getDailyCheckInStatus(profile);

  const handleClaim = () => {
    const res = onClaimCheckIn();
    if (res) {
      setJustClaimedText(`+${res.coins} moedas e +${res.xp} XP recebidos (Dia ${res.day}/7)!`);
      setTimeout(() => setJustClaimedText(''), 4000);
    }
  };

  return (
    <section className="p-4 rounded-2xl bg-[#181b20] border border-emerald-500/30 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-emerald-400 font-display font-bold text-base">
            <CalendarCheck className="w-5 h-5" />
            <span>Recompensa Diária (7 Dias)</span>
          </div>
          <p className="text-xs text-stone-400 mt-0.5">
            {status.claimedToday
              ? `Check-in de hoje garantido (${status.currentStreak}/7 dias seguidos). Volte amanhã!`
              : `Sequência atual: ${status.currentStreak}/7 dias. Resgate o prêmio do Dia ${status.nextDayIndex}!`}
          </p>
        </div>

        {!status.claimedToday && (
          <button
            type="button"
            onClick={handleClaim}
            className="min-h-[40px] px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-display font-extrabold text-xs flex items-center gap-1.5 shrink-0 whitespace-nowrap"
          >
            <Coins className="w-4 h-4" />
            <span>+{status.nextReward.coins}</span>
          </button>
        )}
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {DAILY_CHECKIN_REWARDS.map((item) => {
          const isClaimed =
            status.claimedToday
              ? item.day <= status.currentStreak
              : item.day <= status.currentStreak;
          const isNextToday = !status.claimedToday && item.day === status.nextDayIndex;

          return (
            <div
              key={item.day}
              className={`p-1.5 rounded-xl border text-center flex flex-col items-center justify-center gap-0.5 ${
                isClaimed
                  ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                  : isNextToday
                  ? 'bg-amber-500/20 border-amber-400 text-amber-200 ring-1 ring-amber-400/50'
                  : 'bg-black/40 border-white/10 text-stone-400'
              }`}
            >
              <span className="text-[10px] font-semibold">D{item.day}</span>
              {isClaimed ? (
                <Check className="w-3.5 h-3.5 text-emerald-400 my-0.5" />
              ) : (
                <span className="font-mono-tab text-[11px] font-extrabold text-amber-300">
                  +{item.coins}
                </span>
              )}
              <span className="text-[9px] text-stone-400 font-mono-tab">+{item.xp}xp</span>
            </div>
          );
        })}
      </div>

      {justClaimedText && (
        <div className="text-xs font-bold text-emerald-300 text-center">{justClaimedText}</div>
      )}

      {profile.isGuest && (
        <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10 text-[11px] text-stone-400">
          <span>Entre na sua conta para salvar a sequência de 7 dias.</span>
          <button
            type="button"
            onClick={onOpenAuth}
            className="text-amber-300 font-bold hover:underline shrink-0"
          >
            Entrar
          </button>
        </div>
      )}
    </section>
  );
};
