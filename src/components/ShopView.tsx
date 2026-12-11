import React, { useState } from 'react';
import { Check, Coins, Crown, KeyRound, ShoppingBag, Sparkles } from 'lucide-react';
import {
  CardBackId,
  ShopCategory,
  ShopItem,
  StorePackageId,
  UserProfileState,
} from '../types/truco.ts';
import { isCreatorAccount, SHOP_ITEMS, STORE_PIX_PACKAGES } from '../engine/progression.ts';
import { PlayingCard } from './PlayingCard.tsx';
import { ShareRewardCard } from './ShareRewardCard.tsx';

interface ShopViewProps {
  profile: UserProfileState;
  onPurchaseItem: (item: ShopItem) => void;
  onEquipAvatar: (avatarId: string) => void;
  onEquipCardBack: (cardBack: CardBackId) => void;
  onClaimShareReward: () => boolean;
  onOpenStorePackage?: (pkgId: StorePackageId) => void;
  onOpenSeasonPass?: () => void;
}

const PREVIEW_CARD = { id: 'preview_4c', rank: '4' as const, suit: 'clubs' as const };
const COIN_PACK_IDS: StorePackageId[] = ['coins_350', 'coins_1000', 'coins_2500'];

export const ShopView: React.FC<ShopViewProps> = ({
  profile,
  onPurchaseItem,
  onEquipAvatar,
  onEquipCardBack,
  onClaimShareReward,
  onOpenStorePackage,
  onOpenSeasonPass,
}) => {
  const [filter, setFilter] = useState<'all' | 'limited' | ShopCategory>('all');
  const [feedback, setFeedback] = useState<string>('');
  const isCreator = isCreatorAccount(profile);

  const items =
    filter === 'all'
      ? SHOP_ITEMS
      : filter === 'limited'
      ? SHOP_ITEMS.filter((item) => Boolean(item.limitedLabel))
      : SHOP_ITEMS.filter((item) => item.category === filter);

  const isOwned = (item: ShopItem): boolean => {
    if (isCreator) return true;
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
    if (!isCreator && profile.coins < item.priceCoins) {
      setFeedback(`Moedas insuficientes para ${item.name}. Jogue partidas ou pegue um pacote via Pix!`);
      setTimeout(() => setFeedback(''), 3200);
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
            Use moedas de partidas, Passe de Temporada ou pacotes via Pix para colecionar itens.
          </p>
        </div>
        <div className="px-3.5 py-2 rounded-xl bg-amber-500/15 border border-amber-400/40 text-right shrink-0">
          <div className="text-[10px] uppercase tracking-wider text-amber-300 font-bold">
            {isCreator ? 'Criador · Ilimitado' : 'Seu Saldo'}
          </div>
          <div className="font-mono-tab text-xl font-extrabold text-amber-400 flex items-center justify-end gap-1.5">
            <Coins className="w-4 h-4" />
            <span>{isCreator ? '∞' : profile.coins}</span>
          </div>
        </div>
      </div>

      {/* Pacotes de Moedas & Passe VIP via Pix (ou Acesso Total do Criador) */}
      {isCreator ? (
        <section className="p-4 rounded-2xl bg-gradient-to-br from-emerald-950/60 via-[#181b20] to-amber-950/30 border border-amber-400/45 flex items-center justify-between gap-3 flex-wrap">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 text-sm font-extrabold text-amber-300">
              <Crown className="w-4 h-4 text-amber-400 shrink-0" />
              <span>Acesso Total do Criador Liberado</span>
            </div>
            <p className="text-xs text-stone-300 mt-1 leading-snug">
              Seu login <strong className="text-white">{profile.email}</strong> tem acesso ilimitado e gratuito a todos os avatares, versos de baralho, reações, brindes de mesa e Passe VIP, sem pagar nada.
            </p>
          </div>
          {onOpenSeasonPass && (
            <button
              type="button"
              onClick={onOpenSeasonPass}
              className="min-h-[40px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-xs font-extrabold flex items-center gap-1.5 shrink-0"
            >
              <Crown className="w-4 h-4" />
              <span>Abrir Passe T1</span>
            </button>
          )}
        </section>
      ) : (
        onOpenStorePackage && (
          <section className="p-4 rounded-2xl bg-gradient-to-br from-[#181b20] via-[#1c2026] to-[#241c0d] border border-amber-400/35 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div>
                <div className="flex items-center gap-1.5 text-sm font-extrabold text-amber-300">
                  <Coins className="w-4 h-4 text-amber-400" />
                  <span>Pacotes de Moedas (Pix Oficial)</span>
                </div>
                <p className="text-[11px] text-stone-400 mt-0.5">
                  Use moedas para avatares limitados e brindes na mesa (☕ 🍻 🏆 🎆).
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {onOpenSeasonPass && (
                  <button
                    type="button"
                    onClick={onOpenSeasonPass}
                    className="min-h-[34px] px-2.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-[11px] font-bold flex items-center gap-1"
                  >
                    <Crown className="w-3.5 h-3.5" />
                    <span>Passe T1</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => onOpenStorePackage('coins_1000')}
                  className="min-h-[34px] px-2.5 rounded-xl bg-white/10 hover:bg-white/15 text-stone-200 text-[11px] font-bold flex items-center gap-1"
                >
                  <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                  <span>Código</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {COIN_PACK_IDS.map((pkgId) => {
                const pkg = STORE_PIX_PACKAGES[pkgId];
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    onClick={() => onOpenStorePackage(pkg.id)}
                    className="p-3 rounded-xl bg-black/45 hover:bg-black/60 border border-amber-400/30 hover:border-amber-400/60 text-left flex flex-col justify-between gap-2 transition"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono-tab text-base font-extrabold text-white">
                          {pkg.coinsAmount} 🪙
                        </span>
                        {pkg.badge && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-400 text-stone-950 text-[9px] font-extrabold">
                            {pkg.badge}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-stone-400 mt-0.5 leading-snug">
                        {pkg.subtitle}
                      </div>
                    </div>
                    <div className="min-h-[34px] w-full rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 font-mono-tab font-extrabold text-xs flex items-center justify-center">
                      Pix R$ {pkg.priceBrl}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        )
      )}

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
      <div className="grid grid-cols-5 gap-1 p-1 rounded-xl bg-[#181b20] border border-white/10">
        {(
          [
            { id: 'all', label: 'Todos' },
            { id: 'limited', label: 'Temp. 1' },
            { id: 'avatar', label: 'Avatares' },
            { id: 'card_back', label: 'Versos' },
            { id: 'reaction', label: 'Reações' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`min-h-[42px] rounded-lg text-[11px] sm:text-xs font-bold whitespace-nowrap transition ${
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
          const canAfford = isCreator || profile.coins >= item.priceCoins;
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
                  : item.limitedLabel
                  ? 'bg-[#181b20] border-amber-400/40'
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
                  <div className="flex items-center justify-between gap-1.5 flex-wrap">
                    <span className="text-[11px] font-semibold text-stone-400">
                      {item.category === 'avatar'
                        ? 'Avatar Personalizado'
                        : item.category === 'card_back'
                        ? 'Verso Colecionável'
                        : 'Reação Animada'}
                    </span>
                    {item.limitedLabel && (
                      <span className="px-1.5 py-0.5 rounded bg-amber-400/20 border border-amber-400/45 text-[9px] font-extrabold text-amber-300">
                        {item.limitedLabel}
                      </span>
                    )}
                  </div>
                  <h3 className="font-display text-base font-bold text-white truncate mt-0.5">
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

