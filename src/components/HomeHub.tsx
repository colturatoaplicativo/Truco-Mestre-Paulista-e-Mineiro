import React, { useEffect, useState } from 'react';
import {
  Award,
  BarChart3,
  Bot,
  Coins,
  Crown,
  Eye,
  Globe,
  GraduationCap,
  HelpCircle,
  KeyRound,
  Lock,
  MessageCircle,
  Play,
  Settings,
  ShoppingBag,
  Smartphone,
  Swords,
  Trophy,
  UserCircle2,
  X,
  Zap,
} from 'lucide-react';
import {
  BotDifficulty,
  CardBackId,
  ChatMessage,
  FriendNotification,
  FriendRequestItem,
  GameFormat,
  MatchRulesConfig,
  Modality,
  OnlineTournamentState,
  PlayerSettings,
  ProPendingRequestItem,
  SeriesMode,
  ShopItem,
  SocialUserDirectoryItem,
  StorePackageId,
  StorePixRequestItem,
  TableThemeId,
  TournamentState,
  UserProfileState,
} from '../types/truco.ts';
import {
  AVATAR_OPTIONS,
  getRankForXp,
  isCreatorEmail,
  isProAccount,
  normalizeSeasonPass,
  SEASON_PASS_TIERS,
  SEASON_PASS_TITLE,
} from '../engine/progression.ts';
import { MissionsTab, SettingsTab, StatsTab } from './ModalsAndTabs.tsx';
import { ShopView } from './ShopView.tsx';
import { OnlineTournamentView } from './OnlineTournamentView.tsx';
import { LeaderboardView } from './LeaderboardView.tsx';
import { DailyCheckInCard } from './DailyCheckInCard.tsx';
import { SocialChatView } from './SocialChatView.tsx';
import { CreatorBadge, ProBadge } from './CreatorBadge.tsx';
import { PWAInstallBannerCard, PWAInstallHeaderButton } from './PWAInstallPrompt.tsx';
import { ShareRewardCard } from './ShareRewardCard.tsx';

export type HubTabId = 'jogar' | 'torneios' | 'loja' | 'social' | 'perfil';

interface HomeHubProps {
  profile: UserProfileState;
  playerId: string;
  activeTab: HubTabId;
  onChangeTab: (tab: HubTabId) => void;
  rules: MatchRulesConfig;
  onChangeRules: (patch: Partial<MatchRulesConfig>) => void;
  onStartBots: () => void;
  onStartPassAndPlay: () => void;
  onStartTournament: (tier?: 'copa_boteco' | 'copa_campeoes') => void;
  tournament: TournamentState | null;
  onContinueTournamentMatch: () => void;
  onResetTournament: () => void;
  queueWaiting: boolean;
  queueSeconds: number;
  onJoinQueue: () => void;
  onLeaveQueue: () => void;
  onCreateOnlineRoom: (custom?: { roomName?: string; password?: string }) => void;
  onJoinOnlineRoom: (code: string) => void;
  onSpectateOnlineRoom: (code: string) => void;
  onOpenAuth: () => void;
  onOpenRules: () => void;
  onOpenTutorial: () => void;
  onOpenProModal: () => void;
  onClaimCheckIn: () => { coins: number; xp: number; day: number } | null;
  onUpdateSettings: (patch: Partial<PlayerSettings>) => void;
  onClaimMission: (missionId: string) => void;
  onSelectTheme: (theme: TableThemeId) => void;
  onSelectCardBack: (back: CardBackId) => void;
  onSelectExclusiveRank: (rank: string | null) => void;
  onPurchaseShopItem: (item: ShopItem) => void;
  onResetStats: () => void;
  roomError: string;
  // Online Tournaments
  onlineTournaments: OnlineTournamentState[];
  onCreateOnlineTournament: (params: { title: string; modality: Modality; format: GameFormat }) => void;
  onJoinOnlineTournament: (tournamentId: string) => void;
  onStartOnlineTournament: (tournamentId: string) => void;
  // Social & Chat
  socialMe: SocialUserDirectoryItem | null;
  friends: SocialUserDirectoryItem[];
  blockedUsers: SocialUserDirectoryItem[];
  incomingRequests: FriendRequestItem[];
  outgoingRequests: FriendRequestItem[];
  notifications: FriendNotification[];
  searchResults: SocialUserDirectoryItem[];
  socialError: string;
  activeChatFriendId: string | null;
  chatMessages: ChatMessage[];
  onSelectChatFriend: (friendId: string | null) => void;
  onSearchUsers: (query: string) => void;
  onSendFriendRequest: (targetSocialId: string) => void;
  onRespondFriendRequest: (requestId: string, accept: boolean) => void;
  onDismissNotification: (notificationId: string) => void;
  onBlockUser: (targetId: string) => void;
  onUnblockUser: (targetId: string) => void;
  onInviteFriendToRoom: (friendId: string, roomCode: string) => void;
  onSendChatMessage: (payload: {
    recipientId: string;
    kind: 'text' | 'audio' | 'image';
    text?: string;
    mediaDataUrl?: string;
    audioDurationSec?: number;
  }) => void;
  onEditChatMessage: (recipientId: string, messageId: string, text: string) => void;
  onDeleteChatMessage: (recipientId: string, messageId: string) => void;
  // Creator test shortcuts
  onCreatorTriggerImpact: () => void;
  onCreatorTestScorePreset: (preset: 'mao_especial' | 'mao_ferro' | 'custom', scores?: [number, number]) => void;
  onCreatorToggleModality: () => void;
  onClaimShareReward: () => boolean;
  onOpenStorePackage?: (pkgId: StorePackageId) => void;
  onClaimSeasonTier?: (tier: number, track: 'free' | 'vip') => void;
  pendingProCount?: number;
  pendingStoreCount?: number;
  proRequestsRefreshKey?: number;
  storeRequestsRefreshKey?: number;
  openCreatorPanelTrigger?: number;
  onCreatorRequestsUpdated?: (requests: ProPendingRequestItem[]) => void;
  onCreatorStoreRequestsUpdated?: (requests: StorePixRequestItem[]) => void;
}

export const HomeHub: React.FC<HomeHubProps> = ({
  profile,
  playerId,
  activeTab,
  onChangeTab,
  rules,
  onChangeRules,
  onStartBots,
  onStartPassAndPlay,
  onStartTournament,
  tournament,
  onContinueTournamentMatch,
  onResetTournament,
  queueWaiting,
  queueSeconds,
  onJoinQueue,
  onLeaveQueue,
  onCreateOnlineRoom,
  onJoinOnlineRoom,
  onSpectateOnlineRoom,
  onOpenAuth,
  onOpenRules,
  onOpenTutorial,
  onOpenProModal,
  onClaimCheckIn,
  onUpdateSettings,
  onClaimMission,
  onSelectTheme,
  onSelectCardBack,
  onSelectExclusiveRank,
  onPurchaseShopItem,
  onResetStats,
  roomError,
  onlineTournaments,
  onCreateOnlineTournament,
  onJoinOnlineTournament,
  onStartOnlineTournament,
  socialMe,
  friends,
  blockedUsers,
  incomingRequests,
  outgoingRequests,
  notifications,
  searchResults,
  socialError,
  activeChatFriendId,
  chatMessages,
  onSelectChatFriend,
  onSearchUsers,
  onSendFriendRequest,
  onRespondFriendRequest,
  onDismissNotification,
  onBlockUser,
  onUnblockUser,
  onInviteFriendToRoom,
  onSendChatMessage,
  onEditChatMessage,
  onDeleteChatMessage,
  onCreatorTriggerImpact,
  onCreatorTestScorePreset,
  onCreatorToggleModality,
  onClaimShareReward,
  onOpenStorePackage,
  onClaimSeasonTier,
  pendingProCount = 0,
  pendingStoreCount = 0,
  proRequestsRefreshKey = 0,
  storeRequestsRefreshKey = 0,
  openCreatorPanelTrigger = 0,
  onCreatorRequestsUpdated,
  onCreatorStoreRequestsUpdated,
}) => {
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [showCustomRoomBox, setShowCustomRoomBox] = useState(false);
  const [customRoomName, setCustomRoomName] = useState('');
  const [customRoomPassword, setCustomRoomPassword] = useState('');
  const [showTournamentModal, setShowTournamentModal] = useState(false);
  const [modalTier, setModalTier] = useState<'copa_boteco' | 'copa_campeoes'>('copa_boteco');
  const [profileSubTab, setProfileSubTab] = useState<'missoes' | 'stats' | 'ajustes'>('missoes');
  const [torneioSubTab, setTorneioSubTab] = useState<'chaves' | 'ranking'>('chaves');

  useEffect(() => {
    if (openCreatorPanelTrigger > 0) {
      setProfileSubTab('ajustes');
    }
  }, [openCreatorPanelTrigger]);

  const isCreator = !profile.isGuest && isCreatorEmail(profile.email);
  const isPro = isProAccount(profile);
  const totalPendingCreatorCount = pendingProCount + pendingStoreCount;
  const seasonState = normalizeSeasonPass(profile.seasonPass, isPro);
  const seasonMaxXp = SEASON_PASS_TIERS[SEASON_PASS_TIERS.length - 1]?.xpRequired || 920;
  const seasonTierCount = SEASON_PASS_TIERS.filter((t) => seasonState.xp >= t.xpRequired).length;
  const rank = getRankForXp(profile.xp);
  const displayedRank = profile.activeExclusiveRank || rank.current.title;
  const avatar = AVATAR_OPTIONS.find((a) => a.id === profile.settings.avatarId)?.symbol || '♣️';
  const socialAlertsCount = incomingRequests.length + notifications.filter((n) => n.kind !== 'request_received').length;

  return (
    <div className="min-h-[100dvh] bg-[#121417] text-stone-100 flex flex-col">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 pt-safe bg-[#121417]/95 backdrop-blur-md border-b border-white/10">
        <div className="max-w-4xl mx-auto px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-950 border border-amber-400/50 flex items-center justify-center text-xl shrink-0">
              {avatar}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                <span className="font-display text-base font-extrabold text-white truncate">
                  {profile.settings.nickname}
                </span>
                {isCreator && <CreatorBadge fullLabel />}
                {!isCreator && isPro && <ProBadge onClick={onOpenProModal} />}
              </div>
              <div className="text-[11px] text-stone-400 truncate">
                {displayedRank} · <span className="font-mono-tab text-emerald-400">{profile.xp} XP</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {!isPro && (
              <button
                type="button"
                onClick={onOpenProModal}
                className="min-h-[40px] px-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-yellow-300 text-stone-950 text-xs font-extrabold flex items-center gap-1 whitespace-nowrap shadow-sm"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>PRO</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onChangeTab('loja')}
              title={isCreator ? 'Acesso Total do Criador — Moedas e itens ilimitados' : undefined}
              className="min-h-[40px] px-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-amber-300 text-xs font-bold font-mono-tab flex items-center gap-1 whitespace-nowrap"
            >
              <Coins className="w-3.5 h-3.5" />
              <span>{isCreator ? '∞' : profile.coins}</span>
            </button>

            <PWAInstallHeaderButton />
            <button
              type="button"
              onClick={onOpenRules}
              aria-label="Regras"
              className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-stone-200"
            >
              <HelpCircle className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={onOpenAuth}
              className="min-h-[44px] px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-stone-100 flex items-center gap-1.5 whitespace-nowrap"
            >
              <UserCircle2 className="w-4 h-4 text-emerald-400" />
              <span>{profile.isGuest ? 'Entrar' : 'Conta'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 pt-4">
        {/* Guest Notice Banner */}
        {profile.isGuest && activeTab === 'jogar' && (
          <div className="mb-4 p-3 rounded-2xl bg-amber-500/10 border border-amber-400/35 flex items-center justify-between gap-3">
            <p className="text-xs text-amber-200 leading-snug">
              Modo visitante: faça login com e-mail e senha para salvar seus dados.
            </p>
            <button
              type="button"
              onClick={onOpenAuth}
              className="min-h-[38px] px-3 rounded-xl bg-amber-500 text-stone-950 text-xs font-bold shrink-0 whitespace-nowrap"
            >
              Fazer Login
            </button>
          </div>
        )}

        {activeTab === 'jogar' && (
          <div className="space-y-5 pb-24">
            {/* XP Rank Progress + Quick Ranking Shortcut */}
            <section className="p-4 rounded-2xl bg-[#181b20] border border-white/10">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-stone-200 truncate">
                  Patente: <strong className="text-amber-400">{displayedRank}</strong>
                </span>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span className="font-mono-tab text-stone-400">
                    {rank.next ? `Próxima: ${rank.next.minXp} XP` : 'Patente Máxima'}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setTorneioSubTab('ranking');
                      onChangeTab('torneios');
                    }}
                    className="px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-amber-300 text-[11px] font-bold flex items-center gap-1"
                  >
                    <Trophy className="w-3 h-3" />
                    <span>Ranking</span>
                  </button>
                </div>
              </div>
              <div className="mt-2 h-2 rounded-full bg-black/50 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all"
                  style={{ width: `${rank.progressPct}%` }}
                />
              </div>
            </section>

            {/* Daily Check-in 7-Day Streak */}
            <DailyCheckInCard
              profile={profile}
              onClaimCheckIn={onClaimCheckIn}
              onOpenAuth={onOpenAuth}
            />

            {/* Compact Season Pass Teaser */}
            <button
              type="button"
              onClick={() => {
                setProfileSubTab('missoes');
                onChangeTab('perfil');
              }}
              className="w-full p-3.5 rounded-2xl bg-[#181b20] hover:bg-[#1e2228] border border-amber-400/30 flex items-center justify-between gap-3 text-left transition"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center shrink-0">
                  <Crown className="w-4 h-4 text-amber-400" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-white truncate">
                    {SEASON_PASS_TITLE} · Nível {seasonTierCount}/{SEASON_PASS_TIERS.length}
                  </div>
                  <div className="text-[11px] text-stone-400 font-mono-tab truncate">
                    {isCreator
                      ? 'Criador · Tudo Liberado ✓'
                      : `${seasonState.xp}/${seasonMaxXp} XP · ${seasonState.vipActive ? 'Passe VIP Ativo ✓' : 'Resgate moedas e itens'}`}
                  </div>
                </div>
              </div>
              <span className="px-2.5 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[11px] font-extrabold shrink-0">
                Ver Passe
              </span>
            </button>

            {/* Direct 1-click Download / Install Banner (auto-hidden when installed) */}
            <PWAInstallBannerCard compact />

            {/* Clean non-intrusive ad/promo banner (hidden completely for PRO & Creator) */}
            {!isPro && (
              <button
                type="button"
                onClick={onOpenProModal}
                className="w-full p-3.5 rounded-2xl bg-gradient-to-r from-amber-500/15 via-[#181b20] to-amber-500/10 border border-amber-400/35 flex items-center justify-between gap-3 text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-400/20 flex items-center justify-center shrink-0">
                    <Zap className="w-4 h-4 text-amber-400" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-extrabold text-amber-200 truncate">
                      Truco PRO Vitalício — De R$ 29,90 por R$ 14,90
                    </div>
                    <div className="text-[11px] text-stone-300 truncate">
                      Zero anúncios, salas com senha, mesas VIP e Copa dos Campeões.
                    </div>
                  </div>
                </div>
                <span className="px-2.5 py-1.5 rounded-xl bg-amber-400 text-stone-950 text-[11px] font-extrabold shrink-0">
                  Ativar PRO
                </span>
              </button>
            )}

            {/* Modality & Format Selector */}
            <section className="p-4 rounded-2xl bg-[#181b20] border border-white/10 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <div className="text-xs font-semibold text-stone-400 mb-1.5">Modalidade</div>
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-black/40">
                    {(
                      [
                        { id: 'paulista', label: 'Paulista' },
                        { id: 'mineiro', label: 'Mineiro' },
                      ] as { id: Modality; label: string }[]
                    ).map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => onChangeRules({ modality: m.id })}
                        className={`min-h-[42px] rounded-lg text-xs font-bold transition ${
                          rules.modality === m.id
                            ? 'bg-emerald-500 text-stone-950'
                            : 'text-stone-300 hover:text-white'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-xs font-semibold text-stone-400 mb-1.5">Formato</div>
                  <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-black/40">
                    {(
                      [
                        { id: '1v1', label: '1v1 Individual' },
                        { id: '2v2', label: '2v2 Em Duplas' },
                      ] as { id: GameFormat; label: string }[]
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => onChangeRules({ format: f.id })}
                        className={`min-h-[42px] rounded-lg text-xs font-bold transition ${
                          rules.format === f.id
                            ? 'bg-emerald-500 text-stone-950'
                            : 'text-stone-300 hover:text-white'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-stone-400 mb-1.5">Disputa</div>
                <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-black/40">
                  {(
                    [
                      { id: 'single', label: 'Partida Única (12 pts)' },
                      { id: 'best_of_3', label: 'Melhor de 3 (Queda)' },
                    ] as { id: SeriesMode; label: string }[]
                  ).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => onChangeRules({ seriesMode: s.id })}
                      className={`min-h-[40px] rounded-lg text-xs font-bold transition ${
                        (rules.seriesMode || 'single') === s.id
                          ? 'bg-amber-500 text-stone-950'
                          : 'text-stone-300 hover:text-white'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/10">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-2 text-xs text-stone-300 cursor-pointer min-h-[36px]">
                    <input
                      type="checkbox"
                      checked={rules.noTruco}
                      onChange={(e) => onChangeRules({ noTruco: e.target.checked })}
                      className="w-4 h-4 accent-emerald-500"
                    />
                    <span>Modo "Sem Truco"</span>
                  </label>

                  <label className="flex items-center gap-2 text-xs text-stone-300 cursor-pointer min-h-[36px]">
                    <input
                      type="checkbox"
                      checked={rules.autoMaoDeFerro}
                      onChange={(e) => onChangeRules({ autoMaoDeFerro: e.target.checked })}
                      className="w-4 h-4 accent-emerald-500"
                    />
                    <span>Mão de Ferro Automático</span>
                  </label>
                </div>

                <button
                  type="button"
                  onClick={onOpenTutorial}
                  className="min-h-[36px] px-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-300 text-xs font-bold flex items-center gap-1.5"
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>Tutorial 30s</span>
                </button>
              </div>
            </section>

            {/* Play Modes Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {/* Contra Robôs */}
              <section className="p-4 rounded-2xl bg-[#181b20] border border-white/10 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-emerald-400 font-display font-bold text-base">
                    <Bot className="w-5 h-5" />
                    <span>Contra Robôs</span>
                  </div>
                  <p className="text-xs text-stone-400 mt-1">
                    Partida rápida com inteligência ajustável e dica opcional.
                  </p>
                  <div className="mt-3 grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'iniciante', label: 'Iniciante' },
                        { id: 'experiente', label: 'Experiente' },
                        { id: 'blefeiro', label: 'Blefeiro' },
                      ] as { id: BotDifficulty; label: string }[]
                    ).map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        onClick={() => onChangeRules({ difficulty: d.id })}
                        className={`min-h-[38px] rounded-xl text-[11px] font-bold border ${
                          rules.difficulty === d.id
                            ? 'bg-amber-500 text-stone-950 border-amber-400'
                            : 'bg-black/40 text-stone-300 border-white/10'
                        }`}
                      >
                        {d.label}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onStartBots}
                  className="min-h-[48px] w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-display font-extrabold text-sm flex items-center justify-center gap-2"
                >
                  <Play className="w-4 h-4" />
                  <span>Jogar Agora</span>
                </button>
              </section>

              {/* Torneios Online (Chaves Eliminatórias) */}
              <section className="p-4 rounded-2xl bg-[#181b20] border border-amber-400/30 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-amber-400 font-display font-bold text-base">
                    <Crown className="w-5 h-5" />
                    <span>Torneios Online</span>
                  </div>
                  <p className="text-xs text-stone-400 mt-1">
                    Chaves eliminatórias (Quartas, Semi e Final) com +350 XP, moedas e patente exclusiva.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onChangeTab('torneios')}
                  className="min-h-[48px] w-full rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-display font-extrabold text-sm flex items-center justify-center gap-2"
                >
                  <Trophy className="w-4 h-4" />
                  <span>Ver Chaves Online</span>
                </button>
              </section>

              {/* Copa do Boteco (Torneio Offline) */}
              <section className="p-4 rounded-2xl bg-[#181b20] border border-white/10 flex flex-col justify-between gap-3">
                <div className="flex items-start gap-3">
                  <img
                    src="/src/assets/images/copa_boteco_trophy_1796813578592.jpg"
                    alt="Troféu Copa do Boteco"
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 rounded-xl object-cover border border-amber-400/40 shrink-0"
                  />
                  <div>
                    <div className="flex items-center gap-1.5 text-amber-300 font-display font-bold text-base">
                      <Swords className="w-4 h-4" />
                      <span>Copa do Boteco (Solo)</span>
                    </div>
                    <p className="text-xs text-stone-400 mt-1">
                      Desafio offline em 3 fases contra bots campeões.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setModalTier('copa_boteco');
                    setShowTournamentModal(true);
                  }}
                  className="min-h-[46px] w-full rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-sm"
                >
                  {tournament?.active && tournament.tier !== 'copa_campeoes'
                    ? 'Ver Chave Atual'
                    : 'Abrir Copa Solo'}
                </button>
              </section>

              {/* Copa dos Campeões (Torneio PRO Estendido em 5 fases) */}
              <section className="p-4 rounded-2xl bg-gradient-to-br from-[#181b20] to-amber-950/20 border border-amber-400/35 flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-amber-300 font-display font-bold text-base">
                      <Crown className="w-5 h-5 text-amber-400" />
                      <span>Copa dos Campeões</span>
                      <ProBadge compact />
                    </div>
                    <p className="text-xs text-stone-400 mt-1">
                      Torneio estendido em 5 fases (Oitavas à Final) com estilos variados e +220 XP.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!isPro) {
                      onOpenProModal();
                      return;
                    }
                    setModalTier('copa_campeoes');
                    setShowTournamentModal(true);
                  }}
                  className={`min-h-[46px] w-full rounded-xl font-bold text-sm flex items-center justify-center gap-1.5 ${
                    isPro
                      ? 'bg-amber-500 hover:bg-amber-400 text-stone-950 font-display font-extrabold'
                      : 'bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200'
                  }`}
                >
                  {!isPro && <Lock className="w-4 h-4" />}
                  <span>
                    {tournament?.active && tournament.tier === 'copa_campeoes'
                      ? 'Continuar Copa PRO'
                      : isPro
                      ? 'Abrir Copa dos Campeões'
                      : 'Liberar com PRO'}
                  </span>
                </button>
              </section>

              {/* Passa e Joga */}
              <section className="p-4 rounded-2xl bg-[#181b20] border border-white/10 flex flex-col justify-between gap-3 md:col-span-2">
                <div>
                  <div className="flex items-center gap-2 text-stone-100 font-display font-bold text-base">
                    <Smartphone className="w-5 h-5 text-emerald-400" />
                    <span>Passa e Joga (Local)</span>
                  </div>
                  <p className="text-xs text-stone-400 mt-1">
                    Jogue com amigos no mesmo celular com tela de proteção entre turnos.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onStartPassAndPlay}
                  className="min-h-[46px] w-full rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-sm"
                >
                  Iniciar Passa e Joga
                </button>
              </section>

              {/* Online Aleatório & Sala Privada */}
              <section className="p-4 rounded-2xl bg-[#181b20] border border-white/10 flex flex-col justify-between gap-3 md:col-span-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 text-stone-100 font-display font-bold text-base">
                      <Globe className="w-5 h-5 text-emerald-400" />
                      <span>Multiplayer Online</span>
                    </div>
                    <p className="text-xs text-stone-400 mt-1">
                      Matchmaking por modalidade/formato ou sala privada por link e código.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (!isPro) {
                        onOpenProModal();
                        return;
                      }
                      setShowCustomRoomBox((v) => !v);
                    }}
                    className={`min-h-[34px] px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1 shrink-0 ${
                      isPro
                        ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                        : 'bg-black/40 border-white/10 text-stone-300'
                    }`}
                  >
                    <Lock className="w-3 h-3 text-amber-400" />
                    <span>Sala Custom</span>
                    {!isPro && <ProBadge compact />}
                  </button>
                </div>

                {roomError && (
                  <div className="p-2 rounded-lg bg-rose-950/70 border border-rose-500/40 text-xs text-rose-200">
                    {roomError}
                  </div>
                )}

                {/* PRO Custom Private Room Drawer */}
                {showCustomRoomBox && isPro && (
                  <div className="p-3 rounded-xl bg-black/45 border border-amber-400/35 space-y-2">
                    <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5" />
                      <span>Sala Privada Customizada (PRO)</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        maxLength={30}
                        value={customRoomName}
                        onChange={(e) => setCustomRoomName(e.target.value)}
                        placeholder="Nome da mesa (ex: Truco da Firma)"
                        className="h-10 px-3 rounded-lg bg-[#121417] border border-white/15 text-xs text-white"
                      />
                      <input
                        type="password"
                        maxLength={24}
                        value={customRoomPassword}
                        onChange={(e) => setCustomRoomPassword(e.target.value)}
                        placeholder="Senha opcional da sala"
                        className="h-10 px-3 rounded-lg bg-[#121417] border border-white/15 text-xs text-white"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        onCreateOnlineRoom({
                          roomName: customRoomName.trim() || undefined,
                          password: customRoomPassword.trim() || undefined,
                        });
                        setShowCustomRoomBox(false);
                      }}
                      className="min-h-[40px] w-full rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-display font-extrabold text-xs"
                    >
                      Criar Sala Customizada ({rules.modality} · {rules.format})
                    </button>
                  </div>
                )}

                {queueWaiting ? (
                  <div className="p-3 rounded-xl bg-emerald-950/50 border border-emerald-500/40 flex items-center justify-between gap-2">
                    <div className="text-xs text-emerald-200">
                      Procurando mesa ({rules.modality} · {rules.format})...{' '}
                      <span className="font-mono-tab font-bold">{queueSeconds}s</span>
                    </div>
                    <button
                      type="button"
                      onClick={onLeaveQueue}
                      className="min-h-[38px] px-3 rounded-lg bg-rose-800 text-white text-xs font-bold"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={onJoinQueue}
                        className="min-h-[44px] rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-300 font-bold text-xs"
                      >
                        Fila Aleatória
                      </button>
                      <button
                        type="button"
                        onClick={() => onCreateOnlineRoom()}
                        className="min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs"
                      >
                        Criar Sala
                      </button>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <KeyRound className="w-4 h-4 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          maxLength={8}
                          value={roomCodeInput}
                          onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                          placeholder="Código da sala"
                          className="w-full h-11 pl-9 pr-3 rounded-xl bg-black/50 border border-white/15 text-xs text-white font-mono-tab uppercase"
                        />
                      </div>
                      <button
                        type="button"
                        disabled={!roomCodeInput.trim()}
                        onClick={() => onJoinOnlineRoom(roomCodeInput.trim())}
                        className="min-h-[44px] px-4 rounded-xl bg-amber-500 disabled:bg-white/10 text-stone-950 disabled:text-stone-500 font-bold text-xs"
                      >
                        Entrar
                      </button>
                      <button
                        type="button"
                        disabled={!roomCodeInput.trim()}
                        title="Assistir como espectador"
                        aria-label="Assistir como espectador"
                        onClick={() => onSpectateOnlineRoom(roomCodeInput.trim())}
                        className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-40 text-amber-300 flex items-center justify-center"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                )}
              </section>
            </div>

            {/* Share App to Earn Store Points (+7 up to 3x) */}
            <ShareRewardCard
              profile={profile}
              onClaimShareReward={onClaimShareReward}
              compact
            />
          </div>
        )}

        {activeTab === 'torneios' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#181b20] border border-white/10">
              <button
                type="button"
                onClick={() => setTorneioSubTab('chaves')}
                className={`min-h-[42px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 ${
                  torneioSubTab === 'chaves'
                    ? 'bg-emerald-500 text-stone-950'
                    : 'text-stone-300 hover:text-white'
                }`}
              >
                <Crown className="w-4 h-4" />
                <span>Torneios Online</span>
              </button>
              <button
                type="button"
                onClick={() => setTorneioSubTab('ranking')}
                className={`min-h-[42px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 ${
                  torneioSubTab === 'ranking'
                    ? 'bg-amber-500 text-stone-950'
                    : 'text-stone-300 hover:text-white'
                }`}
              >
                <Trophy className="w-4 h-4" />
                <span>Ranking</span>
              </button>
            </div>

            {torneioSubTab === 'chaves' ? (
              <OnlineTournamentView
                tournaments={onlineTournaments}
                playerId={playerId}
                playerName={profile.settings.nickname}
                playerAvatar={profile.settings.avatarId}
                exclusiveRanks={profile.exclusiveRanks}
                activeExclusiveRank={profile.activeExclusiveRank}
                onSelectExclusiveRank={onSelectExclusiveRank}
                onCreateTournament={onCreateOnlineTournament}
                onJoinTournament={onJoinOnlineTournament}
                onStartTournament={onStartOnlineTournament}
                onJoinMatchRoom={onJoinOnlineRoom}
                onSpectateMatchRoom={onSpectateOnlineRoom}
              />
            ) : (
              <LeaderboardView
                profile={profile}
                playerId={playerId}
                friends={friends}
              />
            )}
          </div>
        )}

        {activeTab === 'loja' && (
          <ShopView
            profile={profile}
            onPurchaseItem={onPurchaseShopItem}
            onEquipAvatar={(avatarId) => onUpdateSettings({ avatarId })}
            onEquipCardBack={onSelectCardBack}
            onClaimShareReward={onClaimShareReward}
            onOpenStorePackage={onOpenStorePackage}
            onOpenSeasonPass={() => {
              setProfileSubTab('missoes');
              onChangeTab('perfil');
            }}
          />
        )}

        {activeTab === 'social' && (
          <SocialChatView
            playerId={playerId}
            me={socialMe}
            friends={friends}
            blockedUsers={blockedUsers}
            incomingRequests={incomingRequests}
            outgoingRequests={outgoingRequests}
            notifications={notifications}
            searchResults={searchResults}
            socialError={socialError}
            activeChatFriendId={activeChatFriendId}
            messages={chatMessages}
            onSelectChatFriend={onSelectChatFriend}
            onSearchUsers={onSearchUsers}
            onSendFriendRequest={onSendFriendRequest}
            onRespondFriendRequest={onRespondFriendRequest}
            onDismissNotification={onDismissNotification}
            onBlockUser={onBlockUser}
            onUnblockUser={onUnblockUser}
            onInviteFriendToRoom={onInviteFriendToRoom}
            onJoinInvitedRoom={onJoinOnlineRoom}
            onSendChatMessage={onSendChatMessage}
            onEditChatMessage={onEditChatMessage}
            onDeleteChatMessage={onDeleteChatMessage}
          />
        )}

        {activeTab === 'perfil' && (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#181b20] border border-white/10">
              <button
                type="button"
                onClick={() => setProfileSubTab('missoes')}
                className={`min-h-[42px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  profileSubTab === 'missoes'
                    ? 'bg-emerald-500 text-stone-950'
                    : 'text-stone-300 hover:text-white'
                }`}
              >
                <Award className="w-4 h-4" />
                <span>Missões</span>
              </button>
              <button
                type="button"
                onClick={() => setProfileSubTab('stats')}
                className={`min-h-[42px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  profileSubTab === 'stats'
                    ? 'bg-emerald-500 text-stone-950'
                    : 'text-stone-300 hover:text-white'
                }`}
              >
                <BarChart3 className="w-4 h-4" />
                <span>Placar</span>
              </button>
              <button
                type="button"
                onClick={() => setProfileSubTab('ajustes')}
                className={`min-h-[42px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  profileSubTab === 'ajustes'
                    ? 'bg-emerald-500 text-stone-950'
                    : 'text-stone-300 hover:text-white'
                }`}
              >
                <Settings className="w-4 h-4" />
                <span>Ajustes</span>
                {isCreator && totalPendingCreatorCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-amber-400 text-stone-950 text-[10px] font-extrabold leading-none">
                    {totalPendingCreatorCount}
                  </span>
                )}
              </button>
            </div>

            {profileSubTab === 'missoes' && (
              <MissionsTab
                profile={profile}
                onClaimMission={onClaimMission}
                onSelectTheme={onSelectTheme}
                onSelectCardBack={onSelectCardBack}
                onOpenProModal={onOpenProModal}
                onClaimSeasonTier={onClaimSeasonTier}
                onBuyVipPass={() => onOpenStorePackage?.('season_vip_1')}
              />
            )}
            {profileSubTab === 'stats' && (
              <StatsTab
                profile={profile}
                onResetStats={onResetStats}
                onOpenProModal={onOpenProModal}
              />
            )}
            {profileSubTab === 'ajustes' && (
              <SettingsTab
                profile={profile}
                activeModality={rules.modality}
                onUpdateSettings={onUpdateSettings}
                onSelectExclusiveRank={onSelectExclusiveRank}
                onOpenAuth={onOpenAuth}
                onOpenRules={onOpenRules}
                onOpenProModal={onOpenProModal}
                onCreatorTriggerImpact={onCreatorTriggerImpact}
                onCreatorTestScorePreset={onCreatorTestScorePreset}
                onCreatorToggleModality={onCreatorToggleModality}
                proRequestsRefreshKey={proRequestsRefreshKey}
                onCreatorRequestsUpdated={onCreatorRequestsUpdated}
                storeRequestsRefreshKey={storeRequestsRefreshKey}
                onCreatorStoreRequestsUpdated={onCreatorStoreRequestsUpdated}
              />
            )}
          </div>
        )}
      </main>

      {/* Bottom Mobile Thumb Navigation */}
      <nav className="fixed bottom-0 left-0 right-0 z-30 bg-[#121417]/95 backdrop-blur-md border-t border-white/10 pb-safe">
        <div className="max-w-4xl mx-auto grid grid-cols-5 h-16">
          {(
            [
              { id: 'jogar', label: 'Jogar', icon: Play },
              { id: 'torneios', label: 'Torneios', icon: Crown },
              { id: 'loja', label: 'Loja', icon: ShoppingBag },
              { id: 'social', label: 'Amigos', icon: MessageCircle },
              { id: 'perfil', label: 'Perfil', icon: Award },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`relative flex flex-col items-center justify-center gap-0.5 whitespace-nowrap ${
                  active ? 'text-emerald-400' : 'text-stone-400 hover:text-stone-200'
                }`}
              >
                <div className="relative">
                  <Icon className="w-5 h-5" />
                  {item.id === 'social' && socialAlertsCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white font-mono-tab text-[10px] font-extrabold flex items-center justify-center">
                      {socialAlertsCount}
                    </span>
                  )}
                  {item.id === 'perfil' && isCreator && totalPendingCreatorCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-amber-400 text-stone-950 font-mono-tab text-[10px] font-extrabold flex items-center justify-center">
                      {totalPendingCreatorCount}
                    </span>
                  )}
                </div>
                <span className="text-[11px] font-semibold tracking-tight">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Copa do Boteco / Copa dos Campeões Bracket Modal */}
      {showTournamentModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#181b20] border border-amber-400/40 p-5 shadow-2xl max-h-[88dvh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2 text-amber-400">
                <Trophy className="w-5 h-5" />
                <h2 className="font-display text-lg font-extrabold">
                  {modalTier === 'copa_campeoes' ? 'Copa dos Campeões PRO' : 'Copa do Boteco'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowTournamentModal(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-stone-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!tournament || tournament.tier !== modalTier ? (
              <div className="mt-4 space-y-4">
                <p className="text-xs text-stone-300 leading-relaxed">
                  {modalTier === 'copa_campeoes' ? (
                    <>
                      Desafio PRO em <strong>5 fases eliminatórias</strong> (das Oitavas à Grande
                      Final) no formato{' '}
                      <strong>
                        {rules.modality === 'paulista' ? 'Truco Paulista' : 'Truco Mineiro'} ({rules.format})
                      </strong>{' '}
                      valendo +220 XP e +180 moedas!
                    </>
                  ) : (
                    <>
                      Enfrente 3 adversários em sequência no formato{' '}
                      <strong>
                        {rules.modality === 'paulista' ? 'Truco Paulista' : 'Truco Mineiro'} ({rules.format})
                      </strong>{' '}
                      para conquistar o troféu da Copa do Boteco!
                    </>
                  )}
                </p>
                {tournament?.active && tournament.tier !== modalTier && (
                  <p className="text-[11px] text-amber-300 bg-amber-500/10 border border-amber-400/30 rounded-xl p-2.5">
                    Você tem outro torneio em andamento. Iniciar este substituirá a chave anterior.
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    onStartTournament(modalTier);
                    setShowTournamentModal(false);
                  }}
                  className="min-h-[48px] w-full rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-display font-extrabold text-sm"
                >
                  {modalTier === 'copa_campeoes'
                    ? 'Iniciar Oitavas (5 Fases PRO)'
                    : 'Iniciar Quartas de Final'}
                </button>
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                {tournament.stages.map((st, idx) => {
                  const isCurrent = tournament.active && idx === tournament.currentStage;
                  return (
                    <div
                      key={st.id}
                      className={`p-3 rounded-2xl border flex items-center justify-between ${
                        isCurrent
                          ? 'bg-amber-500/15 border-amber-400'
                          : st.completed
                          ? 'bg-emerald-950/35 border-emerald-500/30'
                          : 'bg-black/40 border-white/10 opacity-70'
                      }`}
                    >
                      <div>
                        <div className="text-[11px] font-bold text-amber-300">{st.roundName}</div>
                        <div className="text-sm font-bold text-white">{st.opponentName}</div>
                        <div className="text-[11px] text-stone-400">{st.opponentStyle}</div>
                      </div>
                      <div className="text-xs font-bold">
                        {st.completed
                          ? st.won
                            ? 'Venceu ✓'
                            : 'Eliminado'
                          : isCurrent
                          ? 'Próximo'
                          : 'Bloqueado'}
                      </div>
                    </div>
                  );
                })}

                {tournament.champion && (
                  <div className="p-3 rounded-2xl bg-amber-500/20 border border-amber-400 text-center text-sm font-extrabold text-amber-300">
                    🏆 Campeão da{' '}
                    {tournament.tier === 'copa_campeoes' ? 'Copa dos Campeões!' : 'Copa do Boteco!'}
                  </div>
                )}

                <div className="flex gap-2 pt-2">
                  {tournament.active && !tournament.champion && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowTournamentModal(false);
                        onContinueTournamentMatch();
                      }}
                      className="min-h-[48px] flex-1 rounded-xl bg-emerald-500 text-stone-950 font-display font-extrabold text-sm"
                    >
                      Jogar Fase Atual
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      onResetTournament();
                      onStartTournament(modalTier);
                      setShowTournamentModal(false);
                    }}
                    className="min-h-[48px] px-4 rounded-xl bg-white/10 text-stone-200 text-xs font-bold"
                  >
                    Novo Torneio
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
