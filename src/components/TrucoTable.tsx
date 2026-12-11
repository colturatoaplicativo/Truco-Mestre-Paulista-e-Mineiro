import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Coins,
  Eye,
  EyeOff,
  Flame,
  Gift,
  HelpCircle,
  History,
  Lightbulb,
  Lock,
  LogOut,
  MessageSquare,
  RotateCcw,
  Share2,
  ShieldAlert,
  Smile,
  Sparkles,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  MatchState,
  PlayerSettings,
  SecretSignalType,
  TableThemeId,
} from '../types/truco.ts';
import {
  canSeatCallTruco,
  getCardPower,
  getMaoEspecialThreshold,
  getNextTrucoValue,
  getPartnerSeat,
  getTrucoCallLabel,
  resolveTrickWinner,
  SUIT_SYMBOL,
} from '../engine/trucoRules.ts';
import { getSmartHint } from '../engine/trucoAI.ts';
import { ANIMATED_REACTIONS, AVATAR_OPTIONS, TABLE_GIFTS } from '../engine/progression.ts';
import { PlayingCard } from './PlayingCard.tsx';
import { ScoreBoardTentos } from './ScoreBoardTentos.tsx';
import { TrucoImpactOverlay } from './TrucoImpactOverlay.tsx';
import { CreatorBadge, ProBadge } from './CreatorBadge.tsx';
import { soundEngine } from '../services/soundService.ts';

interface TrucoTableProps {
  match: MatchState;
  viewerPlayerId: string;
  settings: PlayerSettings;
  unlockedReactions: string[];
  viewerCoins?: number;
  isProViewer?: boolean;
  isCreatorViewer?: boolean;
  onOpenProModal?: () => void;
  onToggleMute: () => void;
  onOpenRules: () => void;
  onPlayCard: (seatIndex: number, cardId: string, faceDown: boolean) => void;
  onCallTruco: (seatIndex: number) => void;
  onRespondTruco: (seatIndex: number, decision: 'accept' | 'fold' | 'raise') => void;
  onDecideMaoEspecial: (seatIndex: number, decision: 'play' | 'fold') => void;
  onRevealPassAndPlay: () => void;
  onSendQuickPhrase: (seatIndex: number, text: string) => void;
  onSendSecretSignal: (seatIndex: number, signal: SecretSignalType) => void;
  onSendReaction: (seatIndex: number, reaction: { id: string; emoji: string; label: string }) => void;
  onSendTableGift?: (fromSeat: number, targetSeat: number, giftId: string) => boolean;
  matchBonusClaimed?: boolean;
  onClaimMatchBonus?: () => void;
  onRematch: () => void;
  onNextSeriesGame?: () => void;
  onExitMatch: () => void;
  tournamentStageLabel?: string;
  onAdvanceTournament?: () => void;
}

const TABLE_BACKGROUNDS: Record<TableThemeId, string> = {
  verde_classico: '/src/assets/images/table_felt_classic_1796813580264.jpg',
  madeira_boteco: '/src/assets/images/table_wood_boteco_1796813580559.jpg',
  grafite_neon: '/src/assets/images/table_graphite_neon_1796813579503.jpg',
  veludo_royal_pro: '/src/assets/images/table_pro_royal_1796815933551.jpg',
  obsidiana_vip_pro: '/src/assets/images/table_pro_obsidian_1796815933179.jpg',
  mesa_criador: '/src/assets/images/table_creator_gold_1796814937258.jpg',
};

const QUICK_PHRASES = [
  'Desce o Zap!',
  'Aqui é coragem!',
  'Corre que dá tempo!',
  'Blefe feio esse aí!',
  'Boa, parceiro!',
  'Essa já é nossa!',
];

const PRO_QUICK_PHRASES = [
  '⚡ Respeita o Jogador PRO!',
  '🏆 Carta pesada na mesa!',
  '🔥 Truco no estilo VIP!',
];

const SECRET_SIGNALS: { id: SecretSignalType; label: string; short: string }[] = [
  { id: 'zap', label: 'Tenho Zap (♣)', short: '♣ Zap' },
  { id: 'copas', label: 'Tenho 7 de Copas', short: '♥ Copas' },
  { id: 'espadilha', label: 'Tenho Espadilha', short: '♠ Espada' },
  { id: 'ouros', label: 'Tenho 7 de Ouros', short: '♦ Ouros' },
  { id: 'alta', label: 'Carta Alta (3/2)', short: '▲ Alta' },
  { id: 'fraca', label: 'Mão Fraca', short: '▼ Fraca' },
];

function getAvatarEmoji(avatarId: string): string {
  return AVATAR_OPTIONS.find((a) => a.id === avatarId)?.symbol || '♣️';
}

export const TrucoTable: React.FC<TrucoTableProps> = ({
  match,
  viewerPlayerId,
  settings,
  unlockedReactions,
  viewerCoins = 0,
  isProViewer = false,
  isCreatorViewer = false,
  onOpenProModal,
  onToggleMute,
  onOpenRules,
  onPlayCard,
  onCallTruco,
  onRespondTruco,
  onDecideMaoEspecial,
  onRevealPassAndPlay,
  onSendQuickPhrase,
  onSendSecretSignal,
  onSendReaction,
  onSendTableGift,
  matchBonusClaimed = false,
  onClaimMatchBonus,
  onRematch,
  onNextSeriesGame,
  onExitMatch,
  tournamentStageLabel,
  onAdvanceTournament,
}) => {
  const [coverNextCard, setCoverNextCard] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showLastTrick, setShowLastTrick] = useState(false);
  const [interactTab, setInteractTab] = useState<'phrases' | 'reactions' | 'gifts' | null>(null);
  const [showSignals, setShowSignals] = useState(false);
  const [giftTargetSeat, setGiftTargetSeat] = useState<number>(1);
  const [showHintBox, setShowHintBox] = useState(false);
  const [phraseCooldownUntil, setPhraseCooldownUntil] = useState(0);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const [activeImpact, setActiveImpact] = useState(match.lastImpact);
  const [shakeActive, setShakeActive] = useState(false);
  const [turnSecondsLeft, setTurnSecondsLeft] = useState<number | null>(null);
  const [copyFeedback, setCopyFeedback] = useState('');
  const [rxTick, setRxTick] = useState(0);

  // Determine active bottom seat
  const bottomSeatIndex = useMemo(() => {
    if (match.mode === 'pass_and_play') {
      if (match.passAndPlayRevealSeat !== null) return match.passAndPlayRevealSeat;
      if (match.phase === 'truco_pending' && match.pendingTruco) {
        const resp = match.seats.find((s) => s.team === match.pendingTruco!.respondingTeam);
        return resp ? resp.seatIndex : 0;
      }
      if (match.phase === 'mao_especial_decision' && match.maoEspecialTeam !== null) {
        const pending = match.seats.find(
          (s) => s.team === match.maoEspecialTeam && match.maoEspecialDecisions[s.seatIndex] === null
        );
        return pending ? pending.seatIndex : 0;
      }
      return match.turnSeat;
    }
    const found = match.seats.findIndex((s) => s.playerId === viewerPlayerId);
    return found >= 0 ? found : 0;
  }, [match, viewerPlayerId]);

  const bottomSeat = match.seats[bottomSeatIndex];
  const isSpectator =
    match.mode !== 'pass_and_play' && !match.seats.some((s) => s.playerId === viewerPlayerId);
  const myTeam: 0 | 1 = bottomSeat?.team ?? 0;
  const oppTeam: 0 | 1 = myTeam === 0 ? 1 : 0;
  const isPassAndPlay = match.mode === 'pass_and_play';
  const isDoubles = match.rules.format === '2v2';
  const displayScores: [number, number] = isPassAndPlay
    ? match.scores
    : [match.scores[myTeam], match.scores[oppTeam]];
  const displaySeriesWins: [number, number] | null = match.series
    ? isPassAndPlay
      ? match.series.wins
      : [match.series.wins[myTeam], match.series.wins[oppTeam]]
    : null;
  const seriesOver =
    !match.series ||
    (match.winnerTeam !== null && match.series.wins[match.winnerTeam] >= match.series.targetWins);
  const leftTeamLabel = isPassAndPlay
    ? isDoubles
      ? 'Dupla A'
      : 'Jog. 1'
    : isDoubles
    ? 'Nós (Dupla)'
    : 'Você';
  const rightTeamLabel = isPassAndPlay
    ? isDoubles
      ? 'Dupla B'
      : 'Jog. 2'
    : isDoubles
    ? 'Eles (Dupla)'
    : 'Rival';
  const activeTurnSeat = match.seats[match.turnSeat];
  const activeBoardTeam: 0 | 1 | null =
    match.phase === 'playing' && activeTurnSeat
      ? isPassAndPlay
        ? activeTurnSeat.team
        : activeTurnSeat.team === myTeam
        ? 0
        : 1
      : null;

  // Reset cover card & last-trick preview when trick changes back to 0 or turn changes
  useEffect(() => {
    setShowLastTrick(false);
    if (match.currentTrickIndex === 0 || match.isMaoDeFerro) {
      setCoverNextCard(false);
    }
  }, [match.currentTrickIndex, match.handNumber, match.isMaoDeFerro]);

  // Close transient popovers when phase leaves active play
  useEffect(() => {
    if (match.phase !== 'playing') {
      setInteractTab(null);
      setShowSignals(false);
      setShowHintBox(false);
    }
  }, [match.phase]);

  // Handle Truco Impact Animation (2.5 seconds)
  useEffect(() => {
    if (!match.lastImpact) return;
    setActiveImpact(match.lastImpact);
    if (!settings.batterySaver) {
      setShakeActive(true);
    }
    const useProImpact = Boolean(
      match.lastImpact.isProEffect && settings.proImpactEffects !== false
    );
    soundEngine.playTrucoSlam(match.lastImpact.label, useProImpact);
    const shakeT = window.setTimeout(() => setShakeActive(false), 550);
    const clearT = window.setTimeout(() => setActiveImpact(null), 2500);
    return () => {
      clearTimeout(shakeT);
      clearTimeout(clearT);
    };
  }, [match.lastImpact?.id, settings.batterySaver, settings.proImpactEffects]);

  // Special banner sound
  useEffect(() => {
    if (!match.lastBanner) return;
    if (match.lastBanner.type === 'zap_na_cara') {
      soundEngine.playZapNaCara();
    } else if (match.lastBanner.type === 'blefe_aprovado') {
      soundEngine.playBlefeAprovado();
    }
  }, [match.lastBanner?.id]);

  // Victory sound
  useEffect(() => {
    if (match.phase === 'match_over' && match.winnerTeam === myTeam) {
      soundEngine.playVictory();
    }
  }, [match.phase, match.winnerTeam, myTeam]);

  // Phrase cooldown ticker
  useEffect(() => {
    if (phraseCooldownUntil <= Date.now()) {
      setCooldownLeft(0);
      return;
    }
    const id = window.setInterval(() => {
      const rem = Math.ceil((phraseCooldownUntil - Date.now()) / 1000);
      if (rem <= 0) {
        setCooldownLeft(0);
        clearInterval(id);
      } else {
        setCooldownLeft(rem);
      }
    }, 250);
    return () => clearInterval(id);
  }, [phraseCooldownUntil]);

  // Online Turn Timer
  useEffect(() => {
    if (
      (match.mode !== 'online_matchmaking' &&
        match.mode !== 'online_room' &&
        match.mode !== 'online_tournament') ||
      !match.turnDeadlineAt
    ) {
      setTurnSecondsLeft(null);
      return;
    }
    const update = () => {
      const rem = Math.max(0, Math.ceil((match.turnDeadlineAt! - Date.now()) / 1000));
      setTurnSecondsLeft(rem);
    };
    update();
    const id = window.setInterval(update, 500);
    return () => clearInterval(id);
  }, [match.turnDeadlineAt, match.mode]);

  // Animated Reactions & Gifts auto-expiry ticker
  useEffect(() => {
    const reactions = match.reactions || [];
    const gifts = match.gifts || [];
    if (reactions.length === 0 && gifts.length === 0) return;
    const latestRx = reactions[reactions.length - 1];
    if (latestRx && Date.now() - latestRx.timestamp < 1500) {
      soundEngine.playReactionPop();
    }
    const latestGift = gifts[gifts.length - 1];
    if (latestGift && Date.now() - latestGift.timestamp < 1500) {
      soundEngine.playAccept();
    }
    const id = window.setInterval(() => setRxTick((n) => n + 1), 600);
    const stop = window.setTimeout(() => clearInterval(id), 4000);
    return () => {
      clearInterval(id);
      clearTimeout(stop);
    };
  }, [match.reactions?.length, match.gifts?.length]);

  const activeTableGift = useMemo(() => {
    void rxTick;
    const gifts = match.gifts || [];
    const now = Date.now();
    const latest = [...gifts].reverse().find((g) => now - g.timestamp < 3800);
    return latest || null;
  }, [match.gifts, rxTick]);

  const totalSeats = match.seats.length;
  const topSeat = match.seats[(bottomSeatIndex + (totalSeats === 2 ? 1 : 2)) % totalSeats];
  const leftSeat = totalSeats === 4 ? match.seats[(bottomSeatIndex + 1) % 4] : null;
  const rightSeat = totalSeats === 4 ? match.seats[(bottomSeatIndex + 3) % 4] : null;
  const giftTargetCandidates = useMemo(
    () => match.seats.filter((s) => s.seatIndex !== bottomSeatIndex),
    [match.seats, bottomSeatIndex]
  );

  useEffect(() => {
    if (
      giftTargetCandidates.length > 0 &&
      !giftTargetCandidates.some((s) => s.seatIndex === giftTargetSeat)
    ) {
      setGiftTargetSeat(giftTargetCandidates[0].seatIndex);
    }
  }, [giftTargetCandidates, giftTargetSeat]);

  const isMyTurnToPlay =
    !isSpectator && match.phase === 'playing' && match.turnSeat === bottomSeatIndex;
  const prevIsMyTurnRef = useRef(false);

  useEffect(() => {
    const canNotify =
      !isSpectator &&
      isMyTurnToPlay &&
      (match.mode !== 'pass_and_play' || match.passAndPlayRevealSeat === null);
    if (canNotify && !prevIsMyTurnRef.current) {
      soundEngine.playTurnNotify();
    }
    prevIsMyTurnRef.current = canNotify;
  }, [isSpectator, isMyTurnToPlay, match.mode, match.passAndPlayRevealSeat, match.handNumber, match.currentTrickIndex]);

  const canCover = isMyTurnToPlay && match.currentTrickIndex >= 1 && !match.isMaoDeFerro;
  const canTruco = !isSpectator && canSeatCallTruco(match, bottomSeatIndex);
  const nextTrucoVal = getNextTrucoValue(match.handStake, match.rules.modality);

  const isRespondingTruco =
    !isSpectator &&
    match.phase === 'truco_pending' &&
    match.pendingTruco?.respondingTeam === myTeam;
  const raiseValFromPending = match.pendingTruco
    ? getNextTrucoValue(match.pendingTruco.proposedStake, match.rules.modality)
    : null;

  const isMaoEspecialForMe =
    !isSpectator &&
    match.phase === 'mao_especial_decision' &&
    match.maoEspecialTeam === myTeam &&
    match.maoEspecialDecisions[bottomSeatIndex] === null;

  const partnerSeatIndex = getPartnerSeat(bottomSeatIndex, match.rules.format);
  const partnerSeat = partnerSeatIndex !== null ? match.seats[partnerSeatIndex] : null;

  const smartHint = useMemo(() => {
    if (!settings.smartHintEnabled || !isMyTurnToPlay) return null;
    return getSmartHint(match, bottomSeatIndex);
  }, [settings.smartHintEnabled, isMyTurnToPlay, match, bottomSeatIndex]);

  const especialThreshold = getMaoEspecialThreshold(match.rules.modality);
  const lastCardAlert =
    bottomSeat?.hand.length === 1 && match.phase === 'playing'
      ? 'Última Carta!'
      : match.phase === 'playing' &&
        (match.scores[0] >= especialThreshold || match.scores[1] >= especialThreshold)
      ? 'Mão Decisiva!'
      : null;

  const getSeatLatestBubble = (seatIdx: number) => {
    const now = Date.now();
    return [...match.bubbles]
      .reverse()
      .find(
        (b) =>
          b.seatIndex === seatIdx &&
          now - b.timestamp < 5500 &&
          (b.targetTeamOnly === undefined || b.targetTeamOnly === myTeam)
      );
  };

  const getSeatActiveReaction = (seatIdx: number) => {
    void rxTick;
    const now = Date.now();
    const rx = [...(match.reactions || [])]
      .reverse()
      .find((r) => r.seatIndex === seatIdx && now - r.timestamp < 2600);
    if (!rx) return null;
    const def = ANIMATED_REACTIONS.find((a) => a.id === rx.reactionId);
    const animCls =
      def?.animStyle === 'pulse'
        ? 'animate-rx-pulse'
        : def?.animStyle === 'spin'
        ? 'animate-rx-spin'
        : def?.animStyle === 'shake'
        ? 'animate-rx-shake'
        : 'animate-rx-bounce';
    return { ...rx, animCls };
  };

  const handleSendPhrase = (text: string) => {
    if (Date.now() < phraseCooldownUntil) return;
    setPhraseCooldownUntil(Date.now() + 3000);
    setCooldownLeft(3);
    setInteractTab(null);
    onSendQuickPhrase(bottomSeatIndex, text);
  };

  const handleSendSignal = (sig: SecretSignalType) => {
    soundEngine.playSignalChime();
    setShowSignals(false);
    onSendSecretSignal(bottomSeatIndex, sig);
  };

  const isViewerCreator = Boolean(isCreatorViewer || bottomSeat?.isCreator);
  const isViewerPro = Boolean(isProViewer || isViewerCreator || bottomSeat?.isPro);

  const buildShareText = () => {
    const won = match.winnerTeam === myTeam;
    const mod = match.rules.modality === 'paulista' ? 'Truco Paulista' : 'Truco Mineiro';
    const shutout = match.isShutout ? ' 🧹 LAVADA 12x0!' : '';
    const emoji = won ? '🏆 Vitória' : '🃏 Derrota';
    const creatorSig = isViewerCreator ? '\n👑 Mesa criada pelo autor do Truco Mestre' : '';
    return `${emoji} no Truco Mestre! (${mod} ${match.rules.format})\nPlacar: ${leftTeamLabel} ${displayScores[0]} x ${displayScores[1]} ${rightTeamLabel}${shutout}${creatorSig}\nVenha jogar comigo: ${window.location.origin}`;
  };

  const whatsappShareHref = `https://wa.me/?text=${encodeURIComponent(buildShareText())}`;

  const handleNativeShare = async () => {
    const text = buildShareText();
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Truco Mestre', text });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await navigator.clipboard?.writeText(text);
    setCopyFeedback('Resumo copiado!');
    setTimeout(() => setCopyFeedback(''), 2000);
  };

  const tableImg = TABLE_BACKGROUNDS[settings.tableTheme] || TABLE_BACKGROUNDS.verde_classico;

  return (
    <div
      className={`relative w-full h-[100dvh] overflow-hidden flex flex-col justify-between select-none bg-[#121417] ${
        shakeActive ? 'animate-truco-shake' : ''
      }`}
    >
      {/* Background Table Texture */}
      <img
        src={tableImg}
        alt="Mesa de Truco"
        referrerPolicy="no-referrer"
        className="absolute inset-0 w-full h-full object-cover opacity-85 pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-black/70 via-black/25 to-black/85 pointer-events-none" />

      {/* Top HUD */}
      <header className="relative z-20 pt-safe px-3 pb-1 max-w-3xl w-full mx-auto flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={onExitMatch}
            className="min-h-[44px] min-w-[44px] px-2.5 rounded-xl bg-black/50 border border-white/10 text-stone-200 hover:bg-black/70 flex items-center gap-1.5 text-xs font-semibold"
          >
            <LogOut className="w-4 h-4" />
            <span>Sair</span>
          </button>

          <div className="text-center min-w-0">
            <div className="text-xs font-semibold text-stone-200 truncate">
              {tournamentStageLabel ||
                (match.mode === 'pass_and_play'
                  ? 'Passa e Joga'
                  : match.mode === 'online_tournament'
                  ? 'Torneio Online'
                  : match.mode === 'online_room' || match.mode === 'online_matchmaking'
                  ? 'Mesa Online'
                  : 'Contra Robôs')}
              {isSpectator ? ' · Espectador' : ''}
            </div>
            {(match.series && displaySeriesWins) ||
            (turnSecondsLeft !== null && match.phase !== 'match_over') ||
            (match.spectatorsCount || 0) > 0 ? (
              <div className="flex items-center justify-center gap-1.5 text-[11px] flex-wrap">
                {match.series && displaySeriesWins && (
                  <span className="font-mono-tab font-bold text-emerald-300">
                    Queda {match.series.gameNumber}/3 ({displaySeriesWins[0]}×{displaySeriesWins[1]})
                  </span>
                )}
                {turnSecondsLeft !== null && match.phase !== 'match_over' && (
                  <span
                    className={`font-mono-tab ${
                      turnSecondsLeft <= 5
                        ? 'text-rose-400 font-extrabold animate-pulse'
                        : 'text-amber-300'
                    }`}
                  >
                    {match.series ? '· ' : ''}
                    {turnSecondsLeft}s
                  </span>
                )}
                {(match.spectatorsCount || 0) > 0 && (
                  <span className="font-mono-tab text-stone-400">
                    · {match.spectatorsCount} assistindo
                  </span>
                )}
              </div>
            ) : null}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowHistory(true)}
              aria-label="Histórico de mãos"
              className="min-h-[44px] min-w-[44px] rounded-xl bg-black/50 border border-white/10 text-stone-200 flex items-center justify-center"
            >
              <History className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onOpenRules}
              aria-label="Regras do Truco"
              className="min-h-[44px] min-w-[44px] rounded-xl bg-black/50 border border-white/10 text-stone-200 flex items-center justify-center"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onToggleMute}
              aria-label={settings.muted ? 'Ativar som' : 'Silenciar'}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-black/50 border border-white/10 text-stone-200 flex items-center justify-center"
            >
              {settings.muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4" />}
            </button>
          </div>
        </div>

        <ScoreBoardTentos
          scores={displayScores}
          modality={match.rules.modality}
          handStake={match.handStake}
          team0Label={leftTeamLabel}
          team1Label={rightTeamLabel}
          isMaoDeFerro={match.isMaoDeFerro}
          activeTeamIndex={activeBoardTeam}
        />
      </header>

      {/* Center Play Area */}
      <main className="relative z-10 flex-1 max-w-3xl w-full mx-auto px-3 flex flex-col justify-between py-1 min-h-0">
        {/* Top Seat (Parceiro no 2v2 / Rival no 1v1) */}
        {topSeat && (
          <div className="flex flex-col items-center relative">
            <div
              className={`flex items-center gap-2 px-3 py-1 rounded-xl border transition-all ${
                match.turnSeat === topSeat.seatIndex && match.phase === 'playing'
                  ? topSeat.team === myTeam
                    ? 'bg-emerald-950/95 border-amber-400 ring-2 ring-amber-400/60 shadow-lg shadow-amber-500/20'
                    : 'bg-rose-950/95 border-amber-400 ring-2 ring-amber-400/60 shadow-lg shadow-amber-500/20'
                  : topSeat.team === myTeam
                  ? 'bg-emerald-950/45 border-emerald-500/35'
                  : 'bg-black/55 border-white/10'
              }`}
            >
              <span className="text-base">{getAvatarEmoji(topSeat.avatarId)}</span>
              <div className="flex flex-col leading-tight min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-stone-100 max-w-[120px] truncate">
                    {topSeat.name}
                  </span>
                  {topSeat.isCreator && <CreatorBadge compact />}
                  {!topSeat.isCreator && topSeat.isPro && <ProBadge compact />}
                </div>
                <span
                  className={`text-[10px] font-bold ${
                    match.turnSeat === topSeat.seatIndex && match.phase === 'playing'
                      ? 'text-amber-300'
                      : topSeat.team === myTeam
                      ? 'text-emerald-300'
                      : 'text-rose-300'
                  }`}
                >
                  {match.turnSeat === topSeat.seatIndex && match.phase === 'playing'
                    ? 'Jogando agora'
                    : isDoubles
                    ? topSeat.team === myTeam
                      ? 'Parceiro · Sua Dupla'
                      : 'Dupla Rival'
                    : 'Adversário'}
                </span>
              </div>
              <span className="font-mono-tab text-[11px] text-stone-300">
                {topSeat.cardsCount}🃏
              </span>
            </div>
            {getSeatLatestBubble(topSeat.seatIndex) && (
              <div className="mt-1 px-2.5 py-1 rounded-xl bg-amber-400 text-stone-950 text-xs font-bold shadow-lg max-w-[240px] text-center">
                {getSeatLatestBubble(topSeat.seatIndex)!.text}
              </div>
            )}
            {getSeatActiveReaction(topSeat.seatIndex) && (
              <div
                key={getSeatActiveReaction(topSeat.seatIndex)!.id}
                className={`mt-1 px-2.5 py-1 rounded-xl bg-black/75 border border-amber-400/50 flex items-center gap-1 shadow-xl ${getSeatActiveReaction(topSeat.seatIndex)!.animCls}`}
              >
                <span className="text-xl">{getSeatActiveReaction(topSeat.seatIndex)!.emoji}</span>
                <span className="text-[11px] font-bold text-amber-300">
                  {getSeatActiveReaction(topSeat.seatIndex)!.label}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Middle Row: Left Seat + Trick Arena + Right Seat */}
        <div className="flex items-center justify-between gap-2 my-auto">
          {/* Left Seat (2v2) */}
          {leftSeat ? (
            <div className="w-18 sm:w-24 flex flex-col items-center gap-1">
              <div
                className={`px-2 py-1.5 rounded-xl border text-center w-full transition-all ${
                  match.turnSeat === leftSeat.seatIndex && match.phase === 'playing'
                    ? 'bg-rose-950/95 border-amber-400 ring-2 ring-amber-400/60 shadow-lg shadow-amber-500/20'
                    : 'bg-black/55 border-rose-500/25'
                }`}
              >
                <div className="text-sm">{getAvatarEmoji(leftSeat.avatarId)}</div>
                <div className="text-[11px] font-semibold truncate text-stone-100">
                  {leftSeat.name}
                </div>
                {match.turnSeat === leftSeat.seatIndex && match.phase === 'playing' ? (
                  <div className="text-[9px] font-bold text-amber-300">Jogando</div>
                ) : (
                  <div className="text-[9px] font-bold text-rose-300">Dupla Rival</div>
                )}
                {leftSeat.isCreator && (
                  <div className="my-0.5 flex justify-center">
                    <CreatorBadge compact />
                  </div>
                )}
                {!leftSeat.isCreator && leftSeat.isPro && (
                  <div className="my-0.5 flex justify-center">
                    <ProBadge compact />
                  </div>
                )}
                <div className="font-mono-tab text-[10px] text-stone-400">
                  {leftSeat.cardsCount} cartas
                </div>
              </div>
              {getSeatLatestBubble(leftSeat.seatIndex) && (
                <div className="relative z-20 px-2.5 py-1 rounded-xl bg-amber-400 text-stone-950 text-[11px] font-extrabold text-center shadow-lg min-w-[110px] max-w-[175px] leading-snug">
                  {getSeatLatestBubble(leftSeat.seatIndex)!.text}
                </div>
              )}
              {getSeatActiveReaction(leftSeat.seatIndex) && (
                <div
                  key={getSeatActiveReaction(leftSeat.seatIndex)!.id}
                  className={`px-2 py-0.5 rounded-lg bg-black/80 border border-amber-400/50 flex items-center gap-1 shadow ${getSeatActiveReaction(leftSeat.seatIndex)!.animCls}`}
                >
                  <span className="text-base">{getSeatActiveReaction(leftSeat.seatIndex)!.emoji}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="w-2" />
          )}

          {/* Center Trick Zone & Vira */}
          <div className="flex-1 flex flex-col items-center justify-center gap-2">
            {activeTableGift && (
              <div
                key={activeTableGift.id}
                className="px-3.5 py-1.5 rounded-2xl bg-gradient-to-r from-amber-500/95 via-yellow-400/95 to-amber-500/95 border border-amber-200 text-stone-950 shadow-xl flex items-center gap-2 animate-rx-bounce"
              >
                <span className="text-xl">{activeTableGift.emoji}</span>
                <div className="text-[11px] leading-tight text-left">
                  <div className="font-extrabold">
                    {activeTableGift.fromName} → {activeTableGift.targetName}
                  </div>
                  <div className="font-semibold opacity-90">{activeTableGift.message}</div>
                </div>
              </div>
            )}

            {/* Special Banner (Zap na Cara, Blefe Aprovado, Cangada, etc.) */}
            {match.lastBanner && (
              <div
                className={`px-3.5 py-1.5 rounded-xl border text-center shadow-lg ${
                  match.lastBanner.type === 'zap_na_cara'
                    ? 'bg-emerald-900/90 border-emerald-400 text-emerald-100'
                    : match.lastBanner.type === 'blefe_aprovado'
                    ? 'bg-amber-500/95 border-amber-200 text-stone-950'
                    : match.lastBanner.type === 'sinal_descoberto'
                    ? 'bg-rose-900/90 border-rose-400 text-rose-100'
                    : 'bg-stone-900/90 border-amber-400/50 text-amber-200'
                }`}
              >
                <div className="font-display text-sm font-extrabold tracking-tight">
                  {match.lastBanner.title}
                </div>
                <div className="text-[11px] opacity-90">
                  {match.lastBanner.type === 'mao_especial' &&
                  match.lastBanner.team !== undefined &&
                  !isPassAndPlay
                    ? `${match.lastBanner.team === myTeam ? 'Sua equipe' : 'Adversário'} decide se joga ou corre`
                    : match.lastBanner.subtitle}
                </div>
              </div>
            )}

            {/* Trick indicators + Vira + Last Trick Quick View */}
            <div className="flex items-center gap-2 sm:gap-3 flex-wrap justify-center">
              <div className="flex items-center gap-1.5 bg-black/50 px-2.5 py-1 rounded-xl border border-white/10">
                {[0, 1, 2].map((idx) => {
                  const res = match.trickWinners[idx];
                  const cls =
                    res === undefined
                      ? idx === match.currentTrickIndex
                        ? 'bg-amber-400 text-stone-950'
                        : 'bg-white/10 text-stone-400'
                      : res === 'tie'
                      ? 'bg-amber-600 text-white'
                      : res === myTeam
                      ? 'bg-emerald-500 text-stone-950'
                      : 'bg-rose-500 text-white';
                  const titleLabel =
                    res === undefined
                      ? `${idx + 1}ª Vaza`
                      : res === 'tie'
                      ? `${idx + 1}ª Vaza: Cangada`
                      : res === myTeam
                      ? `${idx + 1}ª Vaza: Nossa`
                      : `${idx + 1}ª Vaza: Deles`;
                  return (
                    <span
                      key={idx}
                      title={titleLabel}
                      className={`px-1.5 h-6 min-w-[26px] rounded-lg font-mono-tab text-[11px] font-bold flex items-center justify-center ${cls}`}
                    >
                      {res === undefined
                        ? `${idx + 1}ª`
                        : res === 'tie'
                        ? '='
                        : res === myTeam
                        ? '✓'
                        : '✕'}
                    </span>
                  );
                })}
              </div>

              {match.trickCards.length > 0 && (match.lastTrickCards?.length || 0) > 0 && (
                <button
                  type="button"
                  onClick={() => setShowLastTrick((v) => !v)}
                  className={`px-2.5 h-8 rounded-xl border text-[11px] font-semibold flex items-center gap-1 transition-colors ${
                    showLastTrick
                      ? 'bg-amber-500 text-stone-950 border-amber-300'
                      : 'bg-black/55 border-white/15 text-stone-200 hover:bg-black/75'
                  }`}
                >
                  <History className="w-3.5 h-3.5" />
                  <span>Última vaza</span>
                </button>
              )}

              {match.rules.modality === 'paulista' && match.vira && (
                <div className="flex items-center gap-1.5 bg-black/55 px-2 py-1 rounded-xl border border-amber-400/30">
                  <span className="text-[10px] font-semibold text-amber-300">Vira</span>
                  <PlayingCard
                    card={match.vira}
                    size="sm"
                    modality={match.rules.modality}
                    vira={match.vira}
                  />
                </div>
              )}
            </div>

            {showLastTrick && match.lastTrickCards && match.lastTrickCards.length > 0 && (
              <div className="px-3 py-2 rounded-2xl bg-[#181b20]/95 border border-amber-400/40 shadow-xl flex flex-col items-center gap-1.5">
                <div className="flex items-center justify-between w-full gap-3 text-[10px] font-bold text-amber-300">
                  <span>
                    Vaza anterior (
                    {match.lastTrickWinner === 'tie'
                      ? 'Cangada'
                      : match.lastTrickWinner === myTeam
                      ? 'Nossa'
                      : 'Deles'}
                    )
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowLastTrick(false)}
                    className="text-stone-400 hover:text-white"
                  >
                    Fechar
                  </button>
                </div>
                <div className="flex items-center justify-center gap-2 flex-wrap">
                  {match.lastTrickCards.map((play) => {
                    const playSeat = match.seats[play.seatIndex];
                    return (
                      <div key={`prev_${play.seatIndex}_${play.card.id}`} className="flex flex-col items-center gap-0.5">
                        <PlayingCard
                          card={play.card}
                          faceDown={play.faceDown}
                          modality={match.rules.modality}
                          vira={match.vira}
                          cardBack={settings.cardBack}
                          size="sm"
                        />
                        <span className="text-[9px] text-stone-300 max-w-[56px] truncate">
                          {playSeat?.name}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Played Cards on Table */}
            {(() => {
              const activeCards = match.trickCards;
              const finishedCards = activeCards.length === 0 ? match.lastTrickCards || [] : [];
              const displayCards = activeCards.length > 0 ? activeCards : finishedCards;
              const showingFinished = activeCards.length === 0 && finishedCards.length > 0;

              const openDisplayCards = displayCards.filter((p) => !p.faceDown);
              const trickEval =
                openDisplayCards.length > 0
                  ? resolveTrickWinner(
                      displayCards,
                      match.seats,
                      match.rules.modality,
                      match.vira
                    )
                  : { winnerTeam: 'tie' as const, winningPlay: null };

              const topPower =
                openDisplayCards.length > 0
                  ? Math.max(
                      ...openDisplayCards.map((p) =>
                        getCardPower(p.card, match.rules.modality, match.vira)
                      )
                    )
                  : -1;

              const winningSeat = trickEval.winningPlay
                ? match.seats[trickEval.winningPlay.seatIndex]
                : null;
              const winningCardText = trickEval.winningPlay
                ? `${trickEval.winningPlay.card.rank}${SUIT_SYMBOL[trickEval.winningPlay.card.suit]}`
                : '';

              return (
                <div className="flex flex-col items-center gap-1.5">
                  <div
                    className={`min-h-[116px] sm:min-h-[132px] flex items-end justify-center gap-2 sm:gap-3 flex-wrap pt-2 ${
                      showingFinished ? 'opacity-90' : ''
                    }`}
                  >
                    {displayCards.length === 0 ? (
                      <div className="self-center text-xs text-stone-200 bg-black/45 px-3 py-1.5 rounded-xl border border-white/10">
                        {match.phase === 'hand_over'
                          ? 'Preparando próxima mão...'
                          : activeTurnSeat
                          ? `Vez de ${activeTurnSeat.name}${
                              isDoubles
                                ? activeTurnSeat.team === myTeam
                                  ? ' · Sua Dupla'
                                  : ' · Dupla Rival'
                                : ''
                            }`
                          : 'Aguardando...'}
                      </div>
                    ) : (
                      displayCards.map((play) => {
                        const playSeat = match.seats[play.seatIndex];
                        const isSameTeam = playSeat?.team === myTeam;
                        const isWinningCard =
                          !play.faceDown &&
                          trickEval.winningPlay !== null &&
                          trickEval.winningPlay.seatIndex === play.seatIndex &&
                          trickEval.winningPlay.card.id === play.card.id;
                        const isTiedTop =
                          !play.faceDown &&
                          trickEval.winnerTeam === 'tie' &&
                          openDisplayCards.length > 0 &&
                          getCardPower(play.card, match.rules.modality, match.vira) === topPower;
                        const isDimmedLoser =
                          displayCards.length >= 2 &&
                          !isWinningCard &&
                          !isTiedTop;

                        const cardStatus = isWinningCard
                          ? isSameTeam
                            ? 'winning_mine'
                            : 'winning_rival'
                          : isTiedTop
                          ? 'tied'
                          : undefined;

                        return (
                          <div
                            key={`${play.seatIndex}_${play.card.id}`}
                            className={`flex flex-col items-center gap-1 animate-card-in transition-all duration-200 ${
                              isDimmedLoser ? 'opacity-75 scale-95' : ''
                            }`}
                          >
                            {isWinningCard && (
                              <span
                                className={`px-2 py-0.5 rounded-full text-[9px] font-extrabold tracking-wide uppercase shadow-md flex items-center gap-1 whitespace-nowrap ${
                                  isSameTeam
                                    ? 'bg-emerald-400 text-stone-950'
                                    : 'bg-rose-500 text-white'
                                }`}
                              >
                                <span>{isSameTeam ? '👑 Ganhando' : '🔥 Maior'}</span>
                              </span>
                            )}
                            {isTiedTop && (
                              <span className="px-2 py-0.5 rounded-full bg-amber-400 text-stone-950 text-[9px] font-extrabold tracking-wide uppercase shadow-md whitespace-nowrap">
                                ⚖️ Empate
                              </span>
                            )}
                            <PlayingCard
                              card={play.card}
                              faceDown={play.faceDown}
                              modality={match.rules.modality}
                              vira={match.vira}
                              cardBack={settings.cardBack}
                              size={isWinningCard ? 'trickLeader' : 'md'}
                              trickStatus={cardStatus}
                            />
                            <span
                              className={`text-[10px] font-semibold px-1.5 py-0.5 rounded max-w-[84px] truncate border ${
                                isWinningCard
                                  ? isSameTeam
                                    ? 'bg-emerald-500/95 border-emerald-200 text-stone-950 font-extrabold'
                                    : 'bg-rose-600/95 border-rose-300 text-white font-extrabold'
                                  : isSameTeam
                                  ? 'bg-emerald-950/85 border-emerald-400/40 text-emerald-200'
                                  : 'bg-rose-950/85 border-rose-400/40 text-rose-200'
                              }`}
                            >
                              {playSeat?.name}
                            </span>
                          </div>
                        );
                      })
                    )}
                  </div>

                  {!showingFinished && activeCards.length > 0 && (
                    <div
                      className={`text-[11px] font-bold px-2.5 py-0.5 rounded-lg border flex items-center gap-1.5 shadow ${
                        trickEval.winningPlay && winningSeat
                          ? trickEval.winnerTeam === myTeam
                            ? 'bg-emerald-950/85 border-emerald-400/60 text-emerald-200'
                            : 'bg-rose-950/85 border-rose-400/60 text-rose-200'
                          : openDisplayCards.length > 0
                          ? 'bg-amber-950/85 border-amber-400/60 text-amber-200'
                          : 'bg-black/60 border-white/15 text-stone-300'
                      }`}
                    >
                      {trickEval.winningPlay && winningSeat ? (
                        <span>
                          {trickEval.winnerTeam === myTeam
                            ? `🏆 ${
                                winningSeat.seatIndex === bottomSeatIndex
                                  ? 'Você está ganhando'
                                  : `${winningSeat.name} (Sua Dupla) ganhando`
                              } com ${winningCardText}`
                            : `⚠️ ${winningSeat.name}${
                                isDoubles ? ' (Rival)' : ''
                              } está ganhando com ${winningCardText}`}
                        </span>
                      ) : openDisplayCards.length > 0 ? (
                        <span>⚖️ Vaza empatada no momento (Cangada)</span>
                      ) : (
                        <span>🃏 Apenas carta coberta na mesa</span>
                      )}
                    </div>
                  )}

                  {showingFinished && match.phase === 'playing' && (
                    <div className="text-[11px] font-semibold text-amber-200 bg-black/55 px-2.5 py-0.5 rounded-lg border border-white/10">
                      {match.lastTrickWinner === 'tie'
                        ? 'Vaza cangada!'
                        : match.lastTrickWinner === myTeam
                        ? isDoubles
                          ? 'Vaza da Sua Dupla!'
                          : 'Você levou a vaza!'
                        : isDoubles
                        ? 'Vaza da Dupla Rival!'
                        : 'Rival levou a vaza!'}
                    </div>
                  )}

                  {/* Waiting/Status Pill (only shown when Truco/Mão Especial needs attention, avoiding duplicate turn spam) */}
                  {match.phase === 'truco_pending' && match.pendingTruco && (
                    <div className="px-3 py-1 rounded-xl border border-amber-400/60 bg-amber-500/20 text-amber-200 text-xs font-bold flex items-center gap-1.5">
                      <Zap className="w-3.5 h-3.5 text-amber-400" />
                      <span>
                        {isRespondingTruco
                          ? 'Responda ao Truco!'
                          : 'Aguardando resposta do Truco...'}
                      </span>
                    </div>
                  )}

                  {match.phase === 'mao_especial_decision' &&
                    match.maoEspecialTeam === myTeam &&
                    match.maoEspecialDecisions[bottomSeatIndex] === 'play' && (
                      <div className="px-3 py-1 rounded-xl border border-emerald-400/50 bg-emerald-950/75 text-emerald-200 text-xs font-bold">
                        Você aceitou jogar — aguardando seu parceiro decidir...
                      </div>
                    )}
                </div>
              );
            })()}
          </div>

          {/* Right Seat (2v2) */}
          {rightSeat ? (
            <div className="w-18 sm:w-24 flex flex-col items-center gap-1">
              <div
                className={`px-2 py-1.5 rounded-xl border text-center w-full transition-all ${
                  match.turnSeat === rightSeat.seatIndex && match.phase === 'playing'
                    ? 'bg-rose-950/95 border-amber-400 ring-2 ring-amber-400/60 shadow-lg shadow-amber-500/20'
                    : 'bg-black/55 border-rose-500/25'
                }`}
              >
                <div className="text-sm">{getAvatarEmoji(rightSeat.avatarId)}</div>
                <div className="text-[11px] font-semibold truncate text-stone-100">
                  {rightSeat.name}
                </div>
                {match.turnSeat === rightSeat.seatIndex && match.phase === 'playing' ? (
                  <div className="text-[9px] font-bold text-amber-300">Jogando</div>
                ) : (
                  <div className="text-[9px] font-bold text-rose-300">Dupla Rival</div>
                )}
                {rightSeat.isCreator && (
                  <div className="my-0.5 flex justify-center">
                    <CreatorBadge compact />
                  </div>
                )}
                {!rightSeat.isCreator && rightSeat.isPro && (
                  <div className="my-0.5 flex justify-center">
                    <ProBadge compact />
                  </div>
                )}
                <div className="font-mono-tab text-[10px] text-stone-400">
                  {rightSeat.cardsCount} cartas
                </div>
              </div>
              {getSeatLatestBubble(rightSeat.seatIndex) && (
                <div className="relative z-20 px-2.5 py-1 rounded-xl bg-amber-400 text-stone-950 text-[11px] font-extrabold text-center shadow-lg min-w-[110px] max-w-[175px] leading-snug">
                  {getSeatLatestBubble(rightSeat.seatIndex)!.text}
                </div>
              )}
              {getSeatActiveReaction(rightSeat.seatIndex) && (
                <div
                  key={getSeatActiveReaction(rightSeat.seatIndex)!.id}
                  className={`px-2 py-0.5 rounded-lg bg-black/80 border border-amber-400/50 flex items-center gap-1 shadow ${getSeatActiveReaction(rightSeat.seatIndex)!.animCls}`}
                >
                  <span className="text-base">{getSeatActiveReaction(rightSeat.seatIndex)!.emoji}</span>
                </div>
              )}
            </div>
          ) : (
            <div className="w-2" />
          )}
        </div>

        {/* Smart Hint / Alerts / Own Bubble & Reaction */}
        <div className="flex flex-col items-center gap-1 mb-1">
          {getSeatActiveReaction(bottomSeatIndex) && (
            <div
              key={getSeatActiveReaction(bottomSeatIndex)!.id}
              className={`px-3 py-1 rounded-xl bg-black/80 border border-emerald-400/50 flex items-center gap-1.5 shadow-xl ${getSeatActiveReaction(bottomSeatIndex)!.animCls}`}
            >
              <span className="text-2xl">{getSeatActiveReaction(bottomSeatIndex)!.emoji}</span>
              <span className="text-xs font-bold text-emerald-300">
                {getSeatActiveReaction(bottomSeatIndex)!.label}
              </span>
            </div>
          )}
          {getSeatLatestBubble(bottomSeatIndex) && (
            <div className="px-3 py-1 rounded-xl bg-emerald-400 text-stone-950 text-xs font-bold shadow">
              {getSeatLatestBubble(bottomSeatIndex)!.text}
            </div>
          )}
          {showHintBox && smartHint && (
            <div className="px-3 py-1.5 rounded-xl bg-amber-950/90 border border-amber-400/60 text-amber-100 text-xs text-center max-w-sm">
              <strong className="text-amber-300">Dica: </strong>
              {smartHint.reason}
              {smartHint.shouldCallTruco && ' · Vale pedir Truco!'}
            </div>
          )}
          {lastCardAlert && (
            <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
              <Flame className="w-3.5 h-3.5" />
              <span>{lastCardAlert}</span>
            </div>
          )}
        </div>
      </main>

      {/* Bottom Hand & Ergonomic Controls (respects Left/Right handed!) */}
      <footer className="relative z-20 pb-safe px-3 pt-1 max-w-3xl w-full mx-auto flex flex-col gap-2">
        {isSpectator ? (
          <div className="p-3 rounded-2xl bg-[#181b20]/90 border border-white/15 flex items-center justify-between gap-3 mb-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="text-lg">{getAvatarEmoji(bottomSeat?.avatarId || 'zap_clubs')}</span>
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">
                  {bottomSeat?.name} · {bottomSeat?.cardsCount || 0} cartas
                </div>
                <div className="text-[11px] text-amber-300 flex items-center gap-1">
                  <Eye className="w-3.5 h-3.5" />
                  <span>Modo Espectador · Assistindo ao vivo</span>
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onExitMatch}
              className="min-h-[42px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-stone-100 shrink-0"
            >
              Sair da Mesa
            </button>
          </div>
        ) : (
          <>
            {/* Truco Response Panel (positioned above the hand so your cards remain 100% visible) */}
            {isRespondingTruco && match.pendingTruco ? (
              <div className="w-full rounded-2xl bg-[#181b20]/95 border-2 border-amber-400 p-3 shadow-2xl space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-display text-lg sm:text-xl font-extrabold text-amber-400 leading-tight">
                      {getTrucoCallLabel(match.pendingTruco.proposedStake, match.rules.modality)}
                    </div>
                    <p className="text-xs text-stone-300 truncate">
                      {match.seats[match.pendingTruco.callerSeat]?.name} pediu{' '}
                      <strong className="text-white">{match.pendingTruco.proposedStake} tentos</strong>
                    </p>
                  </div>
                  <span className="px-2 py-1 rounded-lg bg-amber-500/15 border border-amber-400/40 text-[10px] font-bold text-amber-300 shrink-0">
                    Sua resposta
                  </span>
                </div>

                {match.pendingTruco.partnerProposal && (
                  <div
                    className={`p-2.5 rounded-xl border flex items-start gap-2.5 ${
                      match.pendingTruco.partnerProposal.decision === 'fold'
                        ? 'bg-rose-950/50 border-rose-500/40'
                        : 'bg-emerald-950/60 border-emerald-400/50'
                    }`}
                  >
                    <span className="text-lg shrink-0">
                      {getAvatarEmoji(match.pendingTruco.partnerProposal.partnerAvatarId)}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs font-extrabold text-white">
                          {match.pendingTruco.partnerProposal.partnerName}
                        </span>
                        <span
                          className={`text-[10px] font-bold ${
                            match.pendingTruco.partnerProposal.decision === 'fold'
                              ? 'text-rose-300'
                              : 'text-emerald-300'
                          }`}
                        >
                          {match.pendingTruco.partnerProposal.decision === 'fold'
                            ? 'Acha arriscado'
                            : match.pendingTruco.partnerProposal.decision === 'raise'
                            ? 'Quer jogar e aumentar!'
                            : 'Aceita jogar com você!'}
                        </span>
                      </div>
                      <p className="text-xs text-stone-100 mt-0.5 leading-snug">
                        “{match.pendingTruco.partnerProposal.message}”
                      </p>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playFold();
                      onRespondTruco(bottomSeatIndex, 'fold');
                    }}
                    className="min-h-[44px] rounded-xl bg-rose-900/75 hover:bg-rose-800 border border-rose-500/40 text-rose-100 font-bold text-xs"
                  >
                    Correr
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundEngine.playAccept();
                      onRespondTruco(bottomSeatIndex, 'accept');
                    }}
                    className={`min-h-[44px] px-1 rounded-xl font-bold text-xs sm:text-sm ${
                      match.pendingTruco.partnerProposal?.decision === 'accept'
                        ? 'bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-extrabold ring-2 ring-emerald-300'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                    }`}
                  >
                    {match.pendingTruco.partnerProposal &&
                    match.pendingTruco.partnerProposal.decision !== 'fold'
                      ? 'Sim, Aceitar!'
                      : 'Aceitar'}
                  </button>
                  {raiseValFromPending ? (
                    <button
                      type="button"
                      onClick={() => onRespondTruco(bottomSeatIndex, 'raise')}
                      className={`min-h-[44px] rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-extrabold text-xs ${
                        match.pendingTruco.partnerProposal?.decision === 'raise'
                          ? 'ring-2 ring-amber-200'
                          : ''
                      }`}
                    >
                      Pedir {getTrucoCallLabel(raiseValFromPending, match.rules.modality)}
                    </button>
                  ) : (
                    <div className="min-h-[44px] rounded-xl bg-white/5 text-stone-500 flex items-center justify-center text-xs">
                      Máximo
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* Action Controls Row — Single clean row with unified Interagir drawer */
              <div
                className={`flex items-center justify-between gap-2 ${
                  settings.leftHanded ? 'flex-row-reverse' : 'flex-row'
                }`}
              >
                {/* Secondary utility buttons */}
                <div className="flex items-center gap-1.5 min-w-0">
                  {canCover && (
                    <button
                      type="button"
                      onClick={() => setCoverNextCard((v) => !v)}
                      className={`min-h-[42px] px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1 shrink-0 ${
                        coverNextCard
                          ? 'bg-amber-500 text-stone-950 border-amber-300'
                          : 'bg-black/60 text-stone-200 border-white/15'
                      }`}
                    >
                      {coverNextCard ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      <span>Cobrir</span>
                    </button>
                  )}

                  {match.rules.format === '2v2' && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowSignals((v) => !v);
                        setInteractTab(null);
                      }}
                      className={`min-h-[42px] px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1 shrink-0 ${
                        showSignals
                          ? 'bg-emerald-500 text-stone-950 border-emerald-300'
                          : 'bg-black/60 border-white/15 text-emerald-300'
                      }`}
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>Sinais</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setInteractTab((cur) => (cur ? null : 'phrases'));
                      setShowSignals(false);
                    }}
                    className={`min-h-[42px] px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 shrink-0 ${
                      interactTab
                        ? 'bg-amber-500 text-stone-950 border-amber-300'
                        : 'bg-black/60 border-white/15 text-stone-100 hover:bg-black/75'
                    }`}
                  >
                    <MessageSquare className="w-4 h-4" />
                    <span>{cooldownLeft > 0 ? `Interagir (${cooldownLeft}s)` : 'Interagir'}</span>
                  </button>

                  {settings.smartHintEnabled && isMyTurnToPlay && (
                    <button
                      type="button"
                      onClick={() => setShowHintBox((v) => !v)}
                      aria-label="Dica inteligente"
                      className={`min-h-[42px] min-w-[42px] rounded-xl border flex items-center justify-center shrink-0 ${
                        showHintBox
                          ? 'bg-amber-400 text-stone-950 border-amber-200'
                          : 'bg-black/60 text-amber-300 border-white/15'
                      }`}
                    >
                      <Lightbulb className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {/* Primary Truco / Raise CTA */}
                <div className="ml-auto shrink-0">
                  {canTruco && nextTrucoVal && (
                    <button
                      type="button"
                      onClick={() => onCallTruco(bottomSeatIndex)}
                      className="min-h-[44px] px-4 sm:px-5 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-95 text-stone-950 font-display font-extrabold text-sm tracking-wide shadow-lg shadow-amber-500/25 whitespace-nowrap flex items-center gap-1.5"
                    >
                      <Zap className="w-4 h-4" />
                      <span>
                        {match.handStake > 1
                          ? `Aumentar · ${getTrucoCallLabel(nextTrucoVal, match.rules.modality)}`
                          : getTrucoCallLabel(nextTrucoVal, match.rules.modality)}
                      </span>
                    </button>
                  )}
                  {isMyTurnToPlay && !canTruco && (
                    <div className="px-3 py-2 rounded-xl bg-emerald-500/20 border border-emerald-400/50 text-emerald-300 text-xs font-bold whitespace-nowrap">
                      Sua vez!
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Unified Interagir Drawer (Frases · Reações · Brindes) */}
            {!isRespondingTruco && interactTab && (
              <div className="p-2.5 rounded-2xl bg-[#1a1d22]/95 backdrop-blur-md border border-white/15 space-y-2.5 shadow-2xl">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1 bg-black/40 p-1 rounded-xl">
                    <button
                      type="button"
                      onClick={() => setInteractTab('phrases')}
                      className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold flex items-center gap-1 ${
                        interactTab === 'phrases'
                          ? 'bg-emerald-500 text-stone-950'
                          : 'text-stone-300 hover:text-white'
                      }`}
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Frases</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setInteractTab('reactions')}
                      className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold flex items-center gap-1 ${
                        interactTab === 'reactions'
                          ? 'bg-amber-400 text-stone-950'
                          : 'text-stone-300 hover:text-white'
                      }`}
                    >
                      <Smile className="w-3.5 h-3.5" />
                      <span>Reações</span>
                    </button>
                    {onSendTableGift && match.mode !== 'pass_and_play' && (
                      <button
                        type="button"
                        onClick={() => setInteractTab('gifts')}
                        className={`min-h-[34px] px-2.5 rounded-lg text-xs font-bold flex items-center gap-1 ${
                          interactTab === 'gifts'
                            ? 'bg-amber-400 text-stone-950'
                            : 'text-stone-300 hover:text-white'
                        }`}
                      >
                        <Gift className="w-3.5 h-3.5" />
                        <span>Brindes</span>
                      </button>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setInteractTab(null)}
                    aria-label="Fechar painel"
                    className="min-h-[36px] min-w-[36px] rounded-lg text-stone-400 hover:text-white flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {interactTab === 'phrases' && (
                  <div className="space-y-2">
                    <div className="grid grid-cols-2 gap-1.5">
                      {QUICK_PHRASES.map((phrase) => (
                        <button
                          key={phrase}
                          type="button"
                          disabled={cooldownLeft > 0}
                          onClick={() => handleSendPhrase(phrase)}
                          className="min-h-[40px] px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-medium text-stone-100 text-left disabled:opacity-40"
                        >
                          {phrase}
                        </button>
                      ))}
                    </div>
                    <div className="pt-1.5 border-t border-white/10">
                      <div className="text-[10px] font-bold text-amber-300 uppercase tracking-wider mb-1">
                        Frases Exclusivas ⚡ PRO
                      </div>
                      <div className="grid grid-cols-1 gap-1.5">
                        {PRO_QUICK_PHRASES.map((phrase) => (
                          <button
                            key={phrase}
                            type="button"
                            disabled={isViewerPro && cooldownLeft > 0}
                            onClick={() => {
                              if (!isViewerPro) {
                                setInteractTab(null);
                                onOpenProModal?.();
                                return;
                              }
                              handleSendPhrase(phrase);
                            }}
                            className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs font-medium text-left flex items-center justify-between gap-2 ${
                              isViewerPro
                                ? 'bg-amber-500/15 border-amber-400/35 text-amber-100 hover:bg-amber-500/25 disabled:opacity-40'
                                : 'bg-black/45 border-white/10 text-stone-400'
                            }`}
                          >
                            <span>{phrase}</span>
                            {!isViewerPro && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-300 shrink-0">
                                <Lock className="w-3 h-3" />
                                <span>PRO</span>
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {interactTab === 'reactions' && (
                  <div className="flex flex-wrap gap-1.5">
                    {ANIMATED_REACTIONS.filter((rx) => unlockedReactions.includes(rx.id)).map((rx) => (
                      <button
                        key={rx.id}
                        type="button"
                        onClick={() => {
                          onSendReaction(bottomSeatIndex, {
                            id: rx.id,
                            emoji: rx.emoji,
                            label: rx.label,
                          });
                          setInteractTab(null);
                        }}
                        className="min-h-[42px] px-3 py-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-xs font-bold text-amber-200 flex items-center gap-1.5"
                      >
                        <span className="text-base">{rx.emoji}</span>
                        <span>{rx.label}</span>
                      </button>
                    ))}
                  </div>
                )}

                {interactTab === 'gifts' && onSendTableGift && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-stone-400">Envie um brinde para a mesa</span>
                      <span className="font-mono-tab text-amber-200 font-bold flex items-center gap-1">
                        <Coins className="w-3 h-3" />
                        <span>{isViewerCreator ? '∞ Ilimitado' : `${viewerCoins} moedas`}</span>
                      </span>
                    </div>

                    {giftTargetCandidates.length > 1 && (
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] text-stone-400">Para:</span>
                        {giftTargetCandidates.map((cand) => (
                          <button
                            key={cand.seatIndex}
                            type="button"
                            onClick={() => setGiftTargetSeat(cand.seatIndex)}
                            className={`px-2 py-1 rounded-lg text-[11px] font-bold border ${
                              giftTargetSeat === cand.seatIndex
                                ? 'bg-emerald-500 text-stone-950 border-emerald-300'
                                : 'bg-black/40 text-stone-200 border-white/10'
                            }`}
                          >
                            {cand.team === myTeam ? 'Parceiro · ' : ''}
                            {cand.name}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {TABLE_GIFTS.map((gift) => {
                        const canAfford = isViewerCreator || viewerCoins >= gift.priceCoins;
                        return (
                          <button
                            key={gift.id}
                            type="button"
                            disabled={!canAfford}
                            onClick={() => {
                              if (onSendTableGift(bottomSeatIndex, giftTargetSeat, gift.id)) {
                                setInteractTab(null);
                              }
                            }}
                            className={`min-h-[44px] px-2 py-1.5 rounded-xl border text-left flex items-center justify-between gap-1.5 ${
                              canAfford
                                ? 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-400/35 text-amber-100'
                                : 'bg-black/40 border-white/10 text-stone-500 cursor-not-allowed'
                            }`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="text-lg shrink-0">{gift.emoji}</span>
                              <span className="text-[11px] font-bold truncate">{gift.name}</span>
                            </div>
                            <span className="font-mono-tab text-[10px] font-extrabold text-amber-300 shrink-0">
                              {isViewerCreator ? 'Grátis' : `${gift.priceCoins}🪙`}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Secret Signals Popover (2v2) */}
            {!isRespondingTruco && showSignals && (
              <div className="p-2.5 rounded-2xl bg-[#1a1d22]/95 backdrop-blur-md border border-emerald-500/35 shadow-2xl">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] text-stone-400">
                    Sinal secreto para {partnerSeat?.name || 'parceiro'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowSignals(false)}
                    className="text-stone-400 hover:text-white"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {SECRET_SIGNALS.map((sig) => (
                    <button
                      key={sig.id}
                      type="button"
                      onClick={() => handleSendSignal(sig.id)}
                      className="min-h-[42px] px-2 py-1.5 rounded-xl bg-emerald-950/60 hover:bg-emerald-900 border border-emerald-500/30 text-xs font-semibold text-emerald-200"
                    >
                      {sig.short}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Player's Hand & Turn Prompt */}
            <div
              className={`flex flex-col items-center gap-1.5 pb-1 transition-all ${
                isMyTurnToPlay && coverNextCard
                  ? 'rounded-2xl px-2.5 pt-2 pb-1.5 bg-amber-950/35 ring-2 ring-amber-400/75 shadow-lg shadow-amber-500/15'
                  : isMyTurnToPlay
                  ? 'rounded-2xl px-2.5 pt-2 pb-1.5 bg-emerald-950/35 ring-2 ring-emerald-400/65 shadow-lg shadow-emerald-500/15'
                  : isRespondingTruco
                  ? 'rounded-2xl px-2.5 pt-1.5 pb-1.5 bg-amber-950/25 ring-1 ring-amber-400/50'
                  : ''
              }`}
            >
              {isRespondingTruco ? (
                <div className="text-[11px] font-bold text-amber-200">
                  Suas cartas — avalie sua mão para responder
                </div>
              ) : isMyTurnToPlay && coverNextCard ? (
                <div className="flex items-center gap-1.5 text-xs font-extrabold text-amber-300">
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Modo Cobrir ativo — toque na carta para jogar virada</span>
                </div>
              ) : isMyTurnToPlay ? (
                <div className="text-xs font-extrabold text-emerald-300">
                  Sua vez — toque em uma carta
                </div>
              ) : (
                match.phase === 'playing' &&
                activeTurnSeat && (
                  <div className="text-[11px] font-medium text-stone-400">
                    Aguardando {activeTurnSeat.name} jogar...
                  </div>
                )
              )}

              <div className="flex items-end justify-center gap-2.5 sm:gap-4">
                {bottomSeat?.hand.map((card) => (
                  <PlayingCard
                    key={card.id}
                    card={card}
                    hiddenBlind={
                      match.isMaoDeFerro ||
                      (isPassAndPlay &&
                        (match.phase === 'hand_over' || match.passAndPlayRevealSeat !== null))
                    }
                    modality={match.rules.modality}
                    vira={match.vira}
                    cardBack={settings.cardBack}
                    size="lg"
                    disabled={!isMyTurnToPlay}
                    hinted={showHintBox && smartHint?.recommendedCardId === card.id}
                    coverPreview={isMyTurnToPlay && coverNextCard}
                    onClick={
                      isMyTurnToPlay
                        ? () => {
                            soundEngine.playCardSnap();
                            onPlayCard(bottomSeatIndex, card.id, coverNextCard);
                            setCoverNextCard(false);
                            setShowHintBox(false);
                          }
                        : undefined
                    }
                  />
                ))}
              </div>
            </div>
          </>
        )}
      </footer>

      {/* Mão de 11 Decision Overlay (2v2 shows partner cards!) */}
      {isMaoEspecialForMe && (
        <div className="fixed inset-0 z-40 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#181b20] border border-amber-400/60 p-5 shadow-2xl">
            <div className="flex items-center gap-2 text-amber-400">
              <ShieldAlert className="w-5 h-5" />
              <h2 className="font-display text-xl font-extrabold">Mão de 11!</h2>
            </div>
            <p className="text-xs text-stone-300 mt-1.5">
              Sua equipe decide: jogar valendo <strong>3 tentos</strong> ou correr (adversário
              ganha 1).
            </p>

            {/* Your cards */}
            <div className="mt-4">
              <div className="text-[11px] font-semibold text-stone-400 mb-1.5">Suas cartas</div>
              <div className="flex items-center justify-center gap-2">
                {bottomSeat?.hand.map((c) => (
                  <PlayingCard
                    key={c.id}
                    card={c}
                    modality={match.rules.modality}
                    vira={match.vira}
                    size="md"
                  />
                ))}
              </div>
            </div>

            {/* Partner cards in 2v2 */}
            {partnerSeat && partnerSeat.hand.length > 0 && (
              <div className="mt-4 pt-3 border-t border-white/10">
                <div className="text-[11px] font-semibold text-emerald-300 mb-1.5">
                  Cartas do parceiro ({partnerSeat.name})
                </div>
                <div className="flex items-center justify-center gap-2">
                  {partnerSeat.hand.map((c) => (
                    <PlayingCard
                      key={c.id}
                      card={c}
                      modality={match.rules.modality}
                      vira={match.vira}
                      size="md"
                    />
                  ))}
                </div>
              </div>
            )}

            <div className="mt-5 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  soundEngine.playFold();
                  onDecideMaoEspecial(bottomSeatIndex, 'fold');
                }}
                className="min-h-[48px] rounded-xl bg-rose-900/70 hover:bg-rose-800 text-rose-100 font-bold text-sm"
              >
                Correr
              </button>
              <button
                type="button"
                onClick={() => {
                  soundEngine.playAccept();
                  onDecideMaoEspecial(bottomSeatIndex, 'play');
                }}
                className="min-h-[48px] rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-sm"
              >
                Jogar a Mão
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pass & Play Privacy Screen */}
      {match.mode === 'pass_and_play' &&
        match.passAndPlayRevealSeat !== null &&
        match.phase !== 'match_over' && (
          <div className="fixed inset-0 z-40 bg-[#121417]/98 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center">
            <div className="w-16 h-16 rounded-2xl bg-emerald-500/15 border border-emerald-400/40 flex items-center justify-center text-3xl mb-4">
              {getAvatarEmoji(match.seats[match.passAndPlayRevealSeat]?.avatarId || 'zap_clubs')}
            </div>
            <h2 className="font-display text-2xl font-extrabold text-white text-balance">
              Passe o celular para {match.seats[match.passAndPlayRevealSeat]?.name}
            </h2>
            <p className="text-sm text-stone-400 mt-2 max-w-xs">
              Cartas protegidas para evitar espiadas. Toque abaixo somente quando estiver com o aparelho.
            </p>
            <button
              type="button"
              onClick={onRevealPassAndPlay}
              className="mt-6 min-h-[52px] px-8 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-display font-extrabold text-base shadow-xl"
            >
              Toque para revelar suas cartas
            </button>
          </div>
        )}

      {/* Match Over Summary Modal */}
      {match.phase === 'match_over' && (
        <div className="fixed inset-0 z-40 bg-black/85 backdrop-blur-md flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-3xl bg-[#181b20] border border-white/15 p-6 shadow-2xl text-center">
            <div className="text-4xl mb-2">
              {isSpectator ? '👀' : match.winnerTeam === myTeam ? '🏆' : '🃏'}
            </div>
            <h2 className="font-display text-2xl font-extrabold text-white">
              {isSpectator
                ? `${match.winnerTeam === 0 ? leftTeamLabel : rightTeamLabel} venceu!`
                : match.winnerTeam === myTeam
                ? seriesOver && match.series
                  ? 'Campeão da Queda!'
                  : 'Vitória na Mesa!'
                : seriesOver && match.series
                ? 'Derrota na Queda'
                : 'Derrota desta vez'}
            </h2>
            {match.series && displaySeriesWins && (
              <div className="mt-1.5 text-xs font-bold text-emerald-300">
                Melhor de 3 (Queda {match.series.gameNumber}/3): {displaySeriesWins[0]} ×{' '}
                {displaySeriesWins[1]}
                {!seriesOver && ' · Disputa continua!'}
              </div>
            )}
            {!isSpectator && (isViewerCreator || isViewerPro) && (
              <div className="mt-1.5 flex items-center justify-center gap-1.5 text-xs text-stone-300">
                <span>{bottomSeat?.name}</span>
                {isViewerCreator ? <CreatorBadge fullLabel /> : <ProBadge />}
              </div>
            )}
            {match.isShutout && (
              <div className="mt-2 inline-block px-3 py-1 rounded-lg bg-amber-500/20 border border-amber-400/50 text-amber-300 text-xs font-bold">
                Lavada 12 x 0!
              </div>
            )}
            <div className="mt-4 py-3 px-4 rounded-2xl bg-black/40 border border-white/10 flex items-center justify-around">
              <div>
                <div className="text-xs text-emerald-300">{leftTeamLabel}</div>
                <div className="font-mono-tab text-3xl font-extrabold text-white">
                  {displayScores[0]}
                </div>
              </div>
              <div className="text-stone-500 font-bold">×</div>
              <div>
                <div className="text-xs text-rose-300">{rightTeamLabel}</div>
                <div className="font-mono-tab text-3xl font-extrabold text-white">
                  {displayScores[1]}
                </div>
              </div>
            </div>

            {/* Clean non-intrusive ad/promo strip for free players; zero ads for PRO */}
            {!isSpectator && !isViewerPro && onOpenProModal && (
              <button
                type="button"
                onClick={onOpenProModal}
                className="mt-3 w-full p-2.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/15 border border-amber-400/30 flex items-center justify-between gap-2 text-left"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <Zap className="w-4 h-4 text-amber-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-[11px] font-bold text-amber-200 truncate">
                      Remova anúncios com o Truco PRO Vitalício
                    </div>
                    <div className="text-[10px] text-stone-400 truncate">
                      De R$ 29,90 por R$ 14,90 via Pix · Pagamento único
                    </div>
                  </div>
                </div>
                <span className="px-2 py-1 rounded-lg bg-amber-400 text-stone-950 text-[10px] font-extrabold shrink-0">
                  Ver PRO
                </span>
              </button>
            )}

            <div className="mt-5 flex flex-col gap-2.5">
              {!isSpectator && match.mode !== 'pass_and_play' && (
                <div className="space-y-2">
                  <div className="text-xs text-amber-300 font-semibold">
                    +{match.winnerTeam === myTeam ? (match.isShutout ? 70 : 45) : 15} moedas ganhas na partida · +{match.winnerTeam === myTeam ? 45 : 20} XP Temporada
                  </div>
                  {isViewerPro ? (
                    <div className="text-[11px] text-emerald-300 font-bold">
                      ⚡ Bônus PRO/VIP ativo (+25% moedas extras creditadas!)
                    </div>
                  ) : (
                    onClaimMatchBonus &&
                    (matchBonusClaimed ? (
                      <div className="text-[11px] text-emerald-300 font-bold">
                        ✓ Bônus extra de +25 moedas resgatado nesta partida!
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={onClaimMatchBonus}
                        className="min-h-[42px] w-full rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 font-bold text-xs flex items-center justify-center gap-1.5"
                      >
                        <Coins className="w-4 h-4 text-amber-300" />
                        <span>Pegar Bônus Extra (+25 moedas grátis)</span>
                      </button>
                    ))
                  )}
                </div>
              )}

              {!isSpectator && match.series && !seriesOver && onNextSeriesGame ? (
                <button
                  type="button"
                  onClick={onNextSeriesGame}
                  className="min-h-[48px] w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-display font-extrabold text-sm flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Próximo Jogo da Queda ({match.series.gameNumber + 1}/3)</span>
                </button>
              ) : !isSpectator && onAdvanceTournament && match.winnerTeam === myTeam ? (
                <button
                  type="button"
                  onClick={onAdvanceTournament}
                  className="min-h-[48px] w-full rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-display font-extrabold text-sm"
                >
                  Avançar no Campeonato
                </button>
              ) : match.mode === 'tournament' ? (
                <button
                  type="button"
                  onClick={onExitMatch}
                  className="min-h-[48px] w-full rounded-xl bg-rose-900/70 hover:bg-rose-800 border border-rose-500/40 text-rose-100 font-display font-extrabold text-sm"
                >
                  Eliminado do Torneio · Voltar ao Menu
                </button>
              ) : match.mode === 'online_tournament' ? (
                <button
                  type="button"
                  onClick={onExitMatch}
                  className="min-h-[48px] w-full rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-display font-extrabold text-sm"
                >
                  Voltar à Chave do Torneio
                </button>
              ) : !isSpectator ? (
                <button
                  type="button"
                  onClick={onRematch}
                  className="min-h-[48px] w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-display font-extrabold text-sm flex items-center justify-center gap-2"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Pedir Revanche</span>
                </button>
              ) : null}

              <div className="grid grid-cols-2 gap-2">
                <a
                  href={whatsappShareHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[46px] rounded-xl bg-[#25D366]/20 hover:bg-[#25D366]/30 border border-[#25D366]/50 text-[#4ade80] font-semibold text-xs flex items-center justify-center gap-1.5"
                >
                  <Share2 className="w-4 h-4" />
                  <span>WhatsApp</span>
                </a>
                <button
                  type="button"
                  onClick={handleNativeShare}
                  className="min-h-[46px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-stone-200 font-semibold text-xs flex items-center justify-center gap-1.5"
                >
                  <Share2 className="w-4 h-4" />
                  <span>{copyFeedback || 'Compartilhar'}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onExitMatch}
                className="min-h-[44px] w-full rounded-xl text-stone-400 hover:text-white text-xs font-medium"
              >
                Voltar ao Menu Principal
              </button>
            </div>
          </div>
        </div>
      )}

      {/* History Drawer */}
      {showHistory && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl sm:rounded-3xl bg-[#181b20] border border-white/15 p-5 max-h-[75vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <h3 className="font-display text-lg font-bold text-white">Histórico das Mãos</h3>
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center text-stone-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-3 overflow-y-auto space-y-2 pr-1">
              {match.history.length === 0 ? (
                <p className="text-sm text-stone-400 py-6 text-center">
                  Nenhuma mão concluída ainda nesta partida.
                </p>
              ) : (
                match.history.map((h) => (
                  <div
                    key={h.handNumber}
                    className="p-3 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-semibold text-stone-100">
                        {h.winningTeam === 'tie'
                          ? `Mão #${h.handNumber}: Cangada total (0 pts)`
                          : `Mão #${h.handNumber}: ${
                              isPassAndPlay
                                ? h.winningTeam === 0
                                  ? leftTeamLabel
                                  : rightTeamLabel
                                : h.winningTeam === myTeam
                                ? 'Nós'
                                : 'Eles'
                            } +${h.pointsAwarded}${h.folded ? ' (Correu)' : ''}`}
                      </div>
                      <div className="text-[11px] text-stone-400 mt-0.5">
                        Vazas:{' '}
                        {h.tricks
                          .map((t) =>
                            t === 'tie'
                              ? 'Empate'
                              : isPassAndPlay
                              ? t === 0
                                ? leftTeamLabel
                                : rightTeamLabel
                              : t === myTeam
                              ? 'Nós'
                              : 'Eles'
                          )
                          .join(' · ')}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      {h.zapNaCara && (
                        <div className="text-[10px] font-bold text-emerald-400">Zap na Cara</div>
                      )}
                      {h.blefeAprovado && (
                        <div className="text-[10px] font-bold text-amber-400">Blefe!</div>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Truco Impact Overlay (2–3s) */}
      <TrucoImpactOverlay impact={activeImpact} batterySaver={settings.batterySaver} />
    </div>
  );
};
