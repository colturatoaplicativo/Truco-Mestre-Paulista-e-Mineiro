import React, { useState } from 'react';
import { Check, Coins, ShoppingBag, Sparkles } from 'lucide-react';
import { CardBackId, ShopCategory, ShopItem, UserProfileState } from '../types/truco.ts';
import { SHOP_ITEMS } from '../engine/progression.ts';
import { PlayingCard } from './PlayingCard.tsx';
import { ShareRewardCard } from './ShareRewardCard.tsx';

interface ShopViewProps {
  profile: UserProfileState;
  onPurchaseItem: (item: ShopItem) => void;
  onEquipAvatar: (avatarId: string) => void;
  onEquipCardBack: (cardBack: CardBackId) => void;
  onClaimShareReward: () => boolean;
}

const PREVIEW_CARD = { id: 'preview_4c', rank: '4' as const, suit: 'clubs' as const };

export const ShopView: React.FC<ShopViewProps> = ({
  profile,
  onPurchaseItem,
  onEquipAvatar,
  onEquipCardBack,
  onClaimShareReward,
}) => {
  const [filter, setFilter] = useState<'all' | ShopCategory>('all');
  const [feedback, setFeedback] = useState<string>('');

  const items =
    filter === 'all' ? SHOP_ITEMS : SHOP_ITEMS.filter((item) => item.category === filter);

  const isOwned = (item: ShopItem): boolean => {
    if (item.category === 'avatar') return profile.unlockedAvatars.includes(item.id);
    if (item.category === 'card_back') return profile.unlockedBacks.includes(item.id as CardBackId);
    return profile.unlockedReactions.includes(item.id);
  };

  const isEquipped = (item: ShopItem): boolean => {
    if (item.category === 'avatar') return profile.settings.avatarId === item.id;
    if (item.category === 'card_back') return profile.settings.cardBack === item.id;
    return false;
  };

  const handleBuy = (item: ShopItem) => {
    if (profile.coins < item.priceCoins) {
      setFeedback(`Moedas insuficientes para ${item.name}. Jogue partidas para acumular!`);
      setTimeout(() => setFeedback(''), 3000);
      return;
    }
    onPurchaseItem(item);
    setFeedback(`${item.name} desbloqueado!`);
    setTimeout(() => setFeedback(''), 2500);
  };

  return (
    <div className="space-y-4 pb-24">
      {/* Header & Coin Balance */}
      <div className="p-4 rounded-2xl bg-[#181b20] border border-amber-400/30 flex items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-amber-400 font-display font-extrabold text-lg">
            <ShoppingBag className="w-5 h-5" />
            <span>Loja do Boteco</span>
          </div>
          <p className="text-xs text-stone-400 mt-0.5">
            Use moedas de partidas e torneios para desbloquear itens exclusivos.
          </p>
        </div>
        <div className="px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-right shrink-0">
          <div className="text-[10px] uppercase tracking-wider text-amber-300 font-bold">
            Seu Saldo
          </div>
          <div className="font-mono-tab text-xl font-extrabold text-amber-400 flex items-center justify-end gap-1.5">
            <Coins className="w-4 h-4" />
            <span>{profile.coins}</span>
          </div>
        </div>
      </div>

      {/* Share & Earn Store Points */}
      <ShareRewardCard
        profile={profile}
        onClaimShareReward={onClaimShareReward}
        compact
      />

      {feedback && (
        <div className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-xs text-emerald-200 font-medium">
          {feedback}
        </div>
      )}

      {/* Category Filter */}
      <div className="grid grid-cols-4 gap-1.5 p-1 rounded-xl bg-[#181b20] border border-white/10">
        {(
          [
            { id: 'all', label: 'Todos' },
            { id: 'avatar', label: 'Avatares' },
            { id: 'card_back', label: 'Versos' },
            { id: 'reaction', label: 'Reações' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`min-h-[42px] rounded-lg text-xs font-bold whitespace-nowrap transition ${
              filter === tab.id ? 'bg-amber-500 text-stone-950' : 'text-stone-300 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Shop Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {items.map((item) => {
          const owned = isOwned(item);
          const equipped = isEquipped(item);
          const canAfford = profile.coins >= item.priceCoins;
          const animClass =
            item.animStyle === 'bounce'
              ? 'hover:scale-110'
              : item.animStyle === 'spin'
              ? 'hover:rotate-12'
              : 'hover:scale-105';

          return (
            <div
              key={item.id}
              className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 ${
                equipped
                  ? 'bg-emerald-950/35 border-emerald-400/50'
                  : owned
                  ? 'bg-[#181b20] border-amber-400/25'
                  : 'bg-[#181b20] border-white/10'
              }`}
            >
              <div className="flex items-start gap-3">
                <div className="w-14 h-16 rounded-xl bg-black/50 border border-white/10 flex items-center justify-center shrink-0 overflow-hidden">
                  {item.category === 'card_back' ? (
                    <PlayingCard
                      card={PREVIEW_CARD}
                      faceDown
                      modality="paulista"
                      cardBack={item.id as CardBackId}
                      size="sm"
                    />
                  ) : (
                    <span className={`text-3xl transition-transform ${animClass}`}>
                      {item.previewSymbol}
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-semibold text-stone-400">
                    {item.category === 'avatar'
                      ? 'Avatar Personalizado'
                      : item.category === 'card_back'
                      ? 'Verso Colecionável'
                      : 'Reação Animada'}
                  </div>
                  <h3 className="font-display text-base font-bold text-white truncate">
                    {item.name}
                  </h3>
                  <p className="text-xs text-stone-400 mt-0.5 leading-snug">{item.description}</p>
                </div>
              </div>

              <div>
                {owned ? (
                  item.category === 'reaction' ? (
                    <div className="min-h-[44px] w-full rounded-xl bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-xs font-bold flex items-center justify-center gap-1.5">
                      <Sparkles className="w-4 h-4" />
                      <span>Liberada na Mesa ✓</span>
                    </div>
                  ) : equipped ? (
                    <div className="min-h-[44px] w-full rounded-xl bg-emerald-500 text-stone-950 text-xs font-extrabold flex items-center justify-center gap-1.5">
                      <Check className="w-4 h-4" />
                      <span>Equipado</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        if (item.category === 'avatar') onEquipAvatar(item.id);
                        else if (item.category === 'card_back')
                          onEquipCardBack(item.id as CardBackId);
                      }}
                      className="min-h-[44px] w-full rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold"
                    >
                      Equipar Agora
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => handleBuy(item)}
                    className={`min-h-[44px] w-full rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition ${
                      canAfford
                        ? 'bg-amber-500 hover:bg-amber-400 text-stone-950'
                        : 'bg-white/5 text-stone-500 border border-white/10 cursor-not-allowed'
                    }`}
                  >
                    <Coins className="w-4 h-4" />
                    <span>Comprar · {item.priceCoins} moedas</span>
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
