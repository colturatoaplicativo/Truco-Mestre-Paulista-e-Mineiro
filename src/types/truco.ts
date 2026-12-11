export type Modality = 'paulista' | 'mineiro';
export type GameFormat = '1v1' | '2v2';
export type BotDifficulty = 'iniciante' | 'experiente' | 'blefeiro';
export type GameMode =
  | 'bots'
  | 'tournament'
  | 'online_tournament'
  | 'pass_and_play'
  | 'online_matchmaking'
  | 'online_room';

export type Suit = 'clubs' | 'hearts' | 'spades' | 'diamonds';
export type Rank = '4' | '5' | '6' | '7' | 'Q' | 'J' | 'K' | 'A' | '2' | '3';

export interface Card {
  id: string;
  rank: Rank;
  suit: Suit;
}

export interface PlayedCard {
  seatIndex: number;
  card: Card;
  faceDown: boolean;
}

export type SecretSignalType = 'zap' | 'copas' | 'espadilha' | 'ouros' | 'alta' | 'fraca';

export type TableThemeId =
  | 'verde_classico'
  | 'madeira_boteco'
  | 'grafite_neon'
  | 'veludo_royal_pro'
  | 'obsidiana_vip_pro'
  | 'mesa_criador';
export type CardBackId =
  | 'classico'
  | 'ouro_imperial'
  | 'boteco_retro'
  | 'neon_carbono'
  | 'esmeralda_real'
  | 'fogo_paulista'
  | 'dourado_mineiro'
  | 'sombra_obsidian'
  | 'veludo_pro'
  | 'relampago_pro';

export type SoundPackId = 'mesa_padrao' | 'boteco_classico' | 'cassino_suave' | 'apenas_vibracao';
export type AnimSpeed = 'normal' | 'rapida' | 'turbo';

export interface PlayerSeat {
  seatIndex: number;
  team: 0 | 1;
  playerId: string;
  name: string;
  avatarId: string;
  isBot: boolean;
  isCreator?: boolean;
  isPro?: boolean;
  difficulty?: BotDifficulty;
  ready: boolean;
  connected: boolean;
  hand: Card[];
  cardsCount: number;
}

export interface HandHistoryEntry {
  handNumber: number;
  pointsAwarded: number;
  winningTeam: 0 | 1 | 'tie';
  tricks: (0 | 1 | 'tie')[];
  trucoLevel: number;
  folded: boolean;
  zapNaCara: boolean;
  blefeAprovado: boolean;
  summary: string;
}

export interface TrucoImpactEvent {
  id: string;
  callerSeat: number;
  callerName: string;
  targetValue: number;
  label: string;
  isProEffect?: boolean;
}

export interface SpecialEffectBanner {
  id: string;
  type: 'zap_na_cara' | 'blefe_aprovado' | 'cangada' | 'mao_especial' | 'sinal_descoberto';
  title: string;
  subtitle: string;
  team?: 0 | 1;
}

export interface TableBubble {
  id: string;
  seatIndex: number;
  senderName: string;
  text: string;
  isSignal?: boolean;
  signalType?: SecretSignalType;
  targetTeamOnly?: 0 | 1;
  timestamp: number;
}

export interface AnimatedTableReaction {
  id: string;
  seatIndex: number;
  senderName: string;
  reactionId: string;
  emoji: string;
  label: string;
  timestamp: number;
}

export interface TableGiftDef {
  id: string;
  name: string;
  emoji: string;
  priceCoins: number;
  message: string;
}

export interface TableGiftEvent {
  id: string;
  fromSeat: number;
  fromName: string;
  targetSeat: number;
  targetName: string;
  giftId: string;
  emoji: string;
  name: string;
  message: string;
  timestamp: number;
}

export type SeriesMode = 'single' | 'best_of_3';

export interface MatchRulesConfig {
  modality: Modality;
  format: GameFormat;
  noTruco: boolean;
  autoMaoDeFerro: boolean;
  difficulty: BotDifficulty;
  seriesMode?: SeriesMode;
}

export type HandPhase =
  | 'dealing'
  | 'mao_especial_decision'
  | 'playing'
  | 'truco_pending'
  | 'hand_over'
  | 'match_over';

export interface MatchState {
  matchId: string;
  mode: GameMode;
  rules: MatchRulesConfig;
  seats: PlayerSeat[];
  scores: [number, number];
  dealerSeat: number;
  turnSeat: number;
  handNumber: number;
  vira: Card | null;
  currentTrickIndex: number;
  trickCards: PlayedCard[];
  lastTrickCards?: PlayedCard[];
  lastTrickWinner?: 0 | 1 | 'tie' | null;
  trickWinners: (0 | 1 | 'tie')[];
  trickStarterSeat: number;
  handStake: number;
  lastTrucoTeam: 0 | 1 | null;
  pendingTruco: {
    callerSeat: number;
    callerTeam: 0 | 1;
    respondingTeam: 0 | 1;
    proposedStake: number;
    callerHadWeakHand: boolean;
    partnerProposal?: {
      seatIndex: number;
      partnerName: string;
      partnerAvatarId: string;
      decision: 'accept' | 'raise' | 'fold';
      message: string;
    } | null;
  } | null;
  trucoCallerTeamForHand: 0 | 1 | null;
  trucoCallerHadWeakHand: boolean;
  isMaoDeFerro: boolean;
  maoEspecialTeam: 0 | 1 | null;
  maoEspecialDecisions: Record<number, 'play' | 'fold' | null>;
  phase: HandPhase;
  winnerTeam: 0 | 1 | null;
  isShutout: boolean;
  history: HandHistoryEntry[];
  lastImpact: TrucoImpactEvent | null;
  lastBanner: SpecialEffectBanner | null;
  bubbles: TableBubble[];
  reactions?: AnimatedTableReaction[];
  gifts?: TableGiftEvent[];
  signalsUsedInHand: Record<number, number>;
  turnDeadlineAt: number | null;
  passAndPlayRevealSeat: number | null;
  tournamentId?: string;
  tournamentMatchId?: string;
  series?: {
    targetWins: number;
    wins: [number, number];
    gameNumber: number;
  } | null;
  spectatorsCount?: number;
}

export interface ModeStats {
  gamesPlayed: number;
  wins: number;
  losses: number;
  currentStreak: number;
  bestStreak: number;
  shutouts: number;
  trucosWon: number;
  bluffsWon: number;
  zapsNaCara: number;
}

export interface PlayerStats {
  geral: ModeStats;
  paulista: ModeStats;
  mineiro: ModeStats;
}

export interface DailyMission {
  id: string;
  title: string;
  target: number;
  progress: number;
  xpReward: number;
  claimed: boolean;
  kind: 'win_any' | 'win_truco' | 'play_matches' | 'zap_cara' | 'blefe';
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  icon: string;
  xpReward: number;
}

export interface PlayerSettings {
  nickname: string;
  avatarId: string;
  leftHanded: boolean;
  animSpeed: AnimSpeed;
  soundPack: SoundPackId;
  muted: boolean;
  batterySaver: boolean;
  smartHintEnabled: boolean;
  tableTheme: TableThemeId;
  cardBack: CardBackId;
  noTrucoDefault: boolean;
  autoMaoDeFerroDefault: boolean;
  proImpactEffects?: boolean;
}

export interface MatchHistorySummary {
  id: string;
  endedAt: number;
  modality: Modality;
  format: GameFormat;
  mode: GameMode;
  won: boolean;
  scores: [number, number];
  isShutout: boolean;
  trucosWon: number;
  bluffsWon: number;
  zapsNaCara: number;
  partnerName?: string;
}

export interface ProDetailedStats {
  matches2v2: number;
  wins2v2: number;
  bluffsAttempted: number;
  bluffsWon: number;
  partnerCounts: Record<string, { name: string; games: number; wins: number }>;
}

export interface UserProfileState {
  uid: string | null;
  email: string | null;
  isGuest: boolean;
  isPro: boolean;
  proActivatedAt: number | null;
  proPendingReceipt?: string | null;
  xp: number;
  coins: number;
  stats: PlayerStats;
  matchHistory: MatchHistorySummary[];
  proStats: ProDetailedStats;
  achievements: string[];
  missions: DailyMission[];
  missionsDate: string;
  settings: PlayerSettings;
  unlockedThemes: TableThemeId[];
  unlockedBacks: CardBackId[];
  unlockedAvatars: string[];
  unlockedReactions: string[];
  exclusiveRanks: string[];
  activeExclusiveRank: string | null;
  tournamentWins: number;
  onlineTournamentWins: number;
  shareRewardsClaimed: number;
  dailyCheckInStreak?: number;
  lastCheckInDate?: string | null;
  seasonPass?: SeasonPassState;
}

export interface SeasonPassRewardItem {
  kind: 'coins' | 'avatar' | 'reaction' | 'rank';
  label: string;
  emoji: string;
  coins?: number;
  itemId?: string;
}

export interface SeasonPassTierDef {
  tier: number;
  xpRequired: number;
  freeReward: SeasonPassRewardItem;
  vipReward: SeasonPassRewardItem;
}

export interface SeasonPassState {
  seasonId: string;
  xp: number;
  vipActive: boolean;
  claimedFreeTiers: number[];
  claimedVipTiers: number[];
}

export interface TournamentMatchNode {
  id: string;
  roundName: 'Oitavas de Final' | 'Quartas de Final' | 'Semifinal' | 'Final de Conferência' | 'Grande Final';
  opponentName: string;
  opponentStyle: string;
  difficulty: BotDifficulty;
  completed: boolean;
  won?: boolean;
}

export interface TournamentState {
  active: boolean;
  tier?: 'copa_boteco' | 'copa_campeoes';
  modality: Modality;
  format: GameFormat;
  currentStage: number;
  champion: boolean;
  stages: TournamentMatchNode[];
}

export interface OnlineTournamentParticipant {
  playerId: string;
  name: string;
  avatarId: string;
  isBot: boolean;
  eliminated: boolean;
}

export interface OnlineTournamentMatch {
  matchId: string;
  roundIndex: 0 | 1 | 2; // 0 = Quartas, 1 = Semi, 2 = Final
  roundName: 'Quartas de Final' | 'Semifinal' | 'Grande Final';
  slotA: OnlineTournamentParticipant | null;
  slotB: OnlineTournamentParticipant | null;
  winnerId: string | null;
  roomCode: string | null;
  status: 'waiting' | 'in_progress' | 'finished';
}

export interface OnlineTournamentState {
  tournamentId: string;
  title: string;
  hostPlayerId: string;
  modality: Modality;
  format: GameFormat;
  status: 'registration' | 'running' | 'completed';
  participants: OnlineTournamentParticipant[];
  matches: OnlineTournamentMatch[];
  championId: string | null;
  championName: string | null;
  rewardXp: number;
  rewardCoins: number;
  rewardExclusiveRank: string;
}

export interface SwapRequest {
  fromSeat: number;
  toSeat: number;
  fromName: string;
}

export interface LobbyChatBubble {
  id: string;
  senderName: string;
  text: string;
  isPro?: boolean;
  timestamp: number;
}

export interface OnlineLobbyState {
  roomCode: string;
  roomName?: string;
  hasPassword?: boolean;
  hostPlayerId: string;
  rules: MatchRulesConfig;
  seats: PlayerSeat[];
  swapRequest: SwapRequest | null;
  started: boolean;
  lobbyBubbles?: LobbyChatBubble[];
  spectators?: { playerId: string; name: string }[];
}

// --- Shop ---
export type ShopCategory = 'avatar' | 'card_back' | 'reaction';

export interface ShopItem {
  id: string;
  category: ShopCategory;
  name: string;
  description: string;
  priceCoins: number;
  previewSymbol: string;
  animStyle?: 'bounce' | 'pulse' | 'spin' | 'shake';
  limitedLabel?: string;
}

export type StorePackageId = 'coins_350' | 'coins_1000' | 'coins_2500' | 'season_vip_1';

export interface StorePixPackage {
  id: StorePackageId;
  kind: 'coins' | 'season_vip';
  name: string;
  subtitle: string;
  badge?: string;
  priceBrl: string;
  priceNum: number;
  coinsAmount: number;
  bonusCoins?: number;
}

export interface StorePixRequestItem {
  id: string;
  packageId: StorePackageId;
  packageName: string;
  priceBrl: string;
  coinsAmount: number;
  grantSeasonVip: boolean;
  email: string;
  uid?: string;
  nickname: string;
  receiptRef: string;
  requestedAt: number;
  approvedAt?: number;
  status: 'pending' | 'approved';
  code?: string;
  emailDispatched?: boolean;
}

// --- Social & Chat ---
export interface SocialUserDirectoryItem {
  socialId: string;
  friendCode: string;
  nickname: string;
  avatarId: string;
  online: boolean;
  rankTitle: string;
}

export interface FriendRequestItem {
  requestId: string;
  fromId: string;
  fromName: string;
  fromAvatar: string;
  fromCode: string;
  toId: string;
  toName: string;
  createdAt: number;
}

export interface FriendNotification {
  id: string;
  kind: 'request_received' | 'request_accepted' | 'room_invite';
  fromId: string;
  fromName: string;
  fromAvatar: string;
  requestId?: string;
  roomCode?: string;
  message: string;
  createdAt: number;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  recipientId: string;
  kind: 'text' | 'audio' | 'image';
  text?: string;
  mediaDataUrl?: string;
  audioDurationSec?: number;
  createdAt: number;
  editedAt?: number;
  deleted?: boolean;
}

export interface ProRegistrationSnapshot {
  uid: string;
  email: string;
  nickname: string;
  xp: number;
  rankTitle: string;
  gamesPlayed: number;
  wins: number;
  registeredAt?: number;
}

export interface ProPendingRequestItem {
  id: string;
  email: string;
  nickname: string;
  receiptRef: string;
  requestedAt: number;
  approvedAt?: number;
  status: 'pending' | 'approved';
  code?: string;
  emailDispatched?: boolean;
  registrationData?: ProRegistrationSnapshot;
}

export interface LeaderboardEntry {
  playerId: string;
  nickname: string;
  avatarId: string;
  xp: number;
  rankTitle: string;
  wins: number;
  gamesPlayed: number;
  bestStreak: number;
  shutouts: number;
  tournamentWins: number;
  isPro?: boolean;
  isCreator?: boolean;
  isFriend?: boolean;
  isSelf?: boolean;
}
