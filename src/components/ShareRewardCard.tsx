import React, { useState } from 'react';
import { Check, Coins, Copy, MessageCircle, Share2 } from 'lucide-react';
import {
  isCreatorEmail,
  SHARE_REWARD_COINS,
  SHARE_REWARD_MAX_COUNT,
} from '../engine/progression.ts';
import { UserProfileState } from '../types/truco.ts';

interface ShareRewardCardProps {
  profile: UserProfileState;
  onClaimShareReward: () => boolean;
  compact?: boolean;
}

export const ShareRewardCard: React.FC<ShareRewardCardProps> = ({
  profile,
  onClaimShareReward,
  compact = false,
}) => {
  const [feedback, setFeedback] = useState<string>('');
  const claimed = Math.min(SHARE_REWARD_MAX_COUNT, Math.max(0, profile.shareRewardsClaimed || 0));
  const remaining = Math.max(0, SHARE_REWARD_MAX_COUNT - claimed);
  const isCreator = !profile.isGuest && isCreatorEmail(profile.email);

  const shareUrl = typeof window !== 'undefined' ? window.location.origin : '';
  const shareMessage =
    `🃏 Vem jogar Truco Mestre! Truco Paulista e Mineiro 1v1 e 2v2 direto no celular — jogue agora: ${shareUrl}` +
    (isCreator ? '\n👑 Criado pelo autor do Truco Mestre' : '');
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(shareMessage)}`;

  const showNotice = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 3500);
  };

  const handleCompleteShare = () => {
    if (remaining > 0) {
      const granted = onClaimShareReward();
      if (granted) {
        const nextCount = claimed + 1;
        showNotice(
          `+${SHARE_REWARD_COINS} pontos (moedas) creditados para a Loja! (${nextCount}/${SHARE_REWARD_MAX_COUNT})`
        );
        return;
      }
    }
    showNotice('Obrigado por compartilhar o Truco Mestre!');
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Truco Mestre — Paulista & Mineiro',
          text: shareMessage,
          url: shareUrl,
        });
        handleCompleteShare();
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') {
          return;
        }
      }
    }

    // Fallback when Web Share API is unavailable (e.g. desktop browser): copy link
    try {
      await navigator.clipboard.writeText(shareMessage);
      handleCompleteShare();
    } catch {
      showNotice('Use o botão do WhatsApp para compartilhar.');
    }
  };

  return (
    <section
      className={`rounded-2xl bg-gradient-to-br from-amber-950/35 via-[#181b20] to-[#181b20] border border-amber-400/35 space-y-3 ${
        compact ? 'p-3.5' : 'p-4'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-amber-300 font-display font-extrabold text-sm sm:text-base">
            <Share2 className="w-4 h-4 shrink-0" />
            <span>Compartilhe e Ganhe Pontos</span>
          </div>
          <p className="text-xs text-stone-300 mt-0.5 leading-snug">
            Ganhe <strong className="text-amber-300">+{SHARE_REWARD_COINS} pontos</strong> em moedas na Loja por
            compartilhamento (até <strong className="text-white">{SHARE_REWARD_MAX_COUNT}x</strong> ={' '}
            {SHARE_REWARD_COINS * SHARE_REWARD_MAX_COUNT} moedas).
          </p>
        </div>

        <div className="px-2.5 py-1 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-300 text-xs font-extrabold font-mono-tab shrink-0 whitespace-nowrap flex items-center gap-1">
          <Coins className="w-3.5 h-3.5" />
          <span>
            {claimed}/{SHARE_REWARD_MAX_COUNT}
          </span>
        </div>
      </div>

      {/* 3-Step Visual Progress */}
      <div className="grid grid-cols-3 gap-1.5">
        {[0, 1, 2].map((slot) => {
          const done = slot < claimed;
          return (
            <div
              key={slot}
              className={`py-1.5 px-2 rounded-xl border text-center text-[11px] font-bold flex items-center justify-center gap-1 ${
                done
                  ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                  : 'bg-black/40 border-white/10 text-stone-400'
              }`}
            >
              {done ? <Check className="w-3.5 h-3.5" /> : <Coins className="w-3 h-3 text-amber-400" />}
              <span>
                {slot + 1}º · +{SHARE_REWARD_COINS}
              </span>
            </div>
          );
        })}
      </div>

      {feedback && (
        <div className="p-2.5 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-xs text-emerald-200 font-semibold">
          {feedback}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleNativeShare}
          className="min-h-[44px] px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-display font-extrabold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap transition"
        >
          {typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? (
            <Share2 className="w-4 h-4 shrink-0" />
          ) : (
            <Copy className="w-4 h-4 shrink-0" />
          )}
          <span>
            {remaining > 0
              ? `Compartilhar App (+${SHARE_REWARD_COINS} pts)`
              : 'Compartilhar App'}
          </span>
        </button>

        <a
          href={whatsappHref}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => handleCompleteShare()}
          className="min-h-[44px] px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/45 text-emerald-200 font-bold text-xs flex items-center justify-center gap-1.5 whitespace-nowrap transition"
        >
          <MessageCircle className="w-4 h-4 shrink-0" />
          <span>
            {remaining > 0
              ? `WhatsApp (+${SHARE_REWARD_COINS} pts)`
              : 'Enviar no WhatsApp'}
          </span>
        </a>
      </div>
    </section>
  );
};
