import {
  AchievementDef,
  CardBackId,
  DailyMission,
  ModeStats,
  PlayerSettings,
  PlayerStats,
  ProDetailedStats,
  SeasonPassState,
  SeasonPassTierDef,
  ShopItem,
  StorePackageId,
  StorePixPackage,
  TableGiftDef,
  TableThemeId,
  UserProfileState,
} from '../types/truco.ts';

export interface RankDef {
  id: string;
  title: string;
  minXp: number;
  unlockTheme?: TableThemeId;
  unlockBack?: CardBackId;
}

export const RANKS: RankDef[] = [
  { id: 'calouro', title: 'Calouro do Boteco', minXp: 0, unlockTheme: 'verde_classico', unlockBack: 'classico' },
  { id: 'parceiro', title: 'Parceiro de Esquina', minXp: 150, unlockBack: 'boteco_retro' },
  { id: 'estrategista', title: 'Birita Estrategista', minXp: 400, unlockTheme: 'madeira_boteco' },
  { id: 'cangada', title: 'Rei da Cangada', minXp: 800, unlockBack: 'ouro_imperial' },
  { id: 'mestre_zap', title: 'Mestre do Zap', minXp: 1400, unlockTheme: 'grafite_neon' },
  { id: 'lenda', title: 'Lenda do Truco', minXp: 2200, unlockBack: 'neon_carbono' },
];

export const CREATOR_EMAIL = 'colturato.br@gmail.com';

export const SHARE_REWARD_COINS = 7;
export const SHARE_REWARD_MAX_COUNT = 3;

export function isCreatorEmail(email: string | null | undefined): boolean {
  return typeof email === 'string' && email.trim().toLowerCase() === CREATOR_EMAIL;
}

export function isCreatorAccount(
  profile: Pick<UserProfileState, 'isGuest' | 'email'> | null | undefined
): boolean {
  return Boolean(profile && !profile.isGuest && isCreatorEmail(profile.email));
}

export function isProAccount(
  profile: Pick<UserProfileState, 'isGuest' | 'isPro' | 'email'> | null | undefined
): boolean {
  if (!profile || profile.isGuest) return false;
  return Boolean(profile.isPro) || isCreatorEmail(profile.email);
}

export const EXCLUSIVE_TOURNAMENT_RANKS = [
  'Campeão da Copa Online',
  'Soberano do Mata-Mata',
  'Rei Invicto da Final',
];

export const CREATOR_EXCLUSIVE_RANKS = [
  ...EXCLUSIVE_TOURNAMENT_RANKS,
  'Rei do Boteco T1',
];

export function mergeCreatorExclusiveRanks(
  existingRanks: string[] | undefined | null,
  isCreator: boolean
): string[] {
  const base = Array.isArray(existingRanks) ? existingRanks : [];
  if (!isCreator) return base;
  return Array.from(new Set([...base, ...CREATOR_EXCLUSIVE_RANKS]));
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_win', title: 'Primeira Batida', description: 'Vença sua primeira partida de Truco.', icon: '🏆', xpReward: 60 },
  { id: 'shutout_12_0', title: 'Lavada 12 x 0', description: 'Vença uma partida sem deixar o adversário pontuar.', icon: '🧹', xpReward: 150 },
  { id: 'zap_na_cara', title: 'Zap na Cara', description: 'Feche uma mão decisiva com o Zap.', icon: '♣️', xpReward: 80 },
  { id: 'blefe_mestre', title: 'Blefe Aprovado', description: 'Peça truco sem carta forte e vença a mão.', icon: '🎭', xpReward: 100 },
  { id: 'copa_boteco', title: 'Campeão do Boteco', description: 'Conquiste o troféu da Copa do Boteco.', icon: '🥇', xpReward: 200 },
  { id: 'online_champ', title: 'Campeão Online', description: 'Vença um torneio online eliminatório.', icon: '👑', xpReward: 250 },
  { id: 'paulista_5', title: 'Fera do Paulista', description: 'Vença 5 partidas no Truco Paulista.', icon: '🌆', xpReward: 90 },
  { id: 'mineiro_5', title: 'Rei do Mineiro', description: 'Vença 5 partidas no Truco Mineiro.', icon: '⛰️', xpReward: 90 },
  { id: 'streak_3', title: 'Embalado', description: 'Alcance 3 vitórias seguidas.', icon: '🔥', xpReward: 80 },
  { id: 'truco_10', title: 'Garganta de Ouro', description: 'Vença 10 mãos com Truco ou aumento.', icon: '📢', xpReward: 110 },
  { id: 'dupla_sinais', title: 'Sintonia Fina', description: 'Vença uma partida em dupla 2v2.', icon: '🤝', xpReward: 70 },
];

export const AVATAR_OPTIONS: {
  id: string;
  label: string;
  symbol: string;
  free: boolean;
  proOnly?: boolean;
  creatorOnly?: boolean;
}[] = [
  { id: 'zap_clubs', label: 'Zap', symbol: '♣️', free: true },
  { id: 'copas_heart', label: 'Copas', symbol: '♥️', free: true },
  { id: 'espada_spade', label: 'Espadilha', symbol: '♠️', free: true },
  { id: 'ouros_diamond', label: 'Ouros', symbol: '♦️', free: true },
  { id: 'rei_coroa', label: 'Rei', symbol: '👑', free: true },
  { id: 'boteco_chopp', label: 'Boteco', symbol: '🍺', free: true },
  { id: 'raposa_blefe', label: 'Blefeiro', symbol: '🦊', free: true },
  { id: 'fogo_truco', label: 'Brabo', symbol: '🔥', free: true },
  { id: 'avatar_jaguar', label: 'Onça', symbol: '🐆', free: false },
  { id: 'avatar_tucano', label: 'Tucano', symbol: '🦜', free: false },
  { id: 'avatar_cangaceiro', label: 'Valente', symbol: '🤠', free: false },
  { id: 'avatar_coringa', label: 'Coringa', symbol: '🃏', free: false },
  { id: 'avatar_cartola', label: 'Cartola', symbol: '🎩', free: false },
  { id: 'avatar_coruja', label: 'Coruja', symbol: '🦉', free: false },
  { id: 'avatar_lobo', label: 'Lobo', symbol: '🐺', free: false },
  { id: 'avatar_touro', label: 'Touro', symbol: '🐂', free: false },
  { id: 'avatar_tubarao', label: 'Tubarão', symbol: '🦈', free: false },
  { id: 'avatar_escorpiao', label: 'Escorpião', symbol: '🦂', free: false },
  { id: 'avatar_ninja', label: 'Ninja', symbol: '🥷', free: false },
  { id: 'avatar_mago', label: 'Mago', symbol: '🧙', free: false },
  { id: 'avatar_dragao', label: 'Dragão', symbol: '🐉', free: false },
  { id: 'pro_trovao', label: 'Trovão PRO', symbol: '⚡', free: false, proOnly: true },
  { id: 'pro_aguia', label: 'Águia VIP', symbol: '🦅', free: false, proOnly: true },
  { id: 'pro_diamante', label: 'Diamante', symbol: '💎', free: false, proOnly: true },
  { id: 'pro_leao', label: 'Leão PRO', symbol: '🦁', free: false, proOnly: true },
  { id: 'lim_fogueira', label: 'Fogueira T1', symbol: '🔥', free: false },
  { id: 'lim_champagne', label: 'Champanhe T1', symbol: '🥂', free: false },
  { id: 's1_medalha', label: 'Craque T1', symbol: '🎖️', free: false },
  { id: 's1_barao', label: 'Barão VIP', symbol: '🎩', free: false },
  { id: 'criador_coroa', label: 'Criador', symbol: '👑', free: false, creatorOnly: true },
];

export const FREE_AVATAR_IDS = AVATAR_OPTIONS.filter((a) => a.free).map((a) => a.id);

export const DEFAULT_FREE_REACTIONS = ['react_boa', 'react_eita'];

export const ANIMATED_REACTIONS: {
  id: string;
  label: string;
  emoji: string;
  animStyle: 'bounce' | 'pulse' | 'spin' | 'shake';
}[] = [
  { id: 'react_boa', label: 'Boa!', emoji: '👏', animStyle: 'bounce' },
  { id: 'react_eita', label: 'Eita!', emoji: '😮', animStyle: 'pulse' },
  { id: 'react_risada', label: 'Kkkk!', emoji: '😂', animStyle: 'shake' },
  { id: 'react_fogo', label: 'Pegou Fogo!', emoji: '🔥', animStyle: 'pulse' },
  { id: 'react_choro', label: 'Chorou!', emoji: '😭', animStyle: 'shake' },
  { id: 'react_zap_boom', label: 'Toma Zap!', emoji: '💥', animStyle: 'spin' },
  { id: 'react_brinde', label: 'Saúde!', emoji: '🍻', animStyle: 'bounce' },
  { id: 'react_trofeu', label: 'Campeão!', emoji: '🏆', animStyle: 'bounce' },
  { id: 'react_fogos', label: 'É Doze!', emoji: '🎆', animStyle: 'spin' },
];

export const TABLE_GIFTS: TableGiftDef[] = [
  {
    id: 'gift_cafe',
    name: 'Cafézinho',
    emoji: '☕',
    priceCoins: 15,
    message: 'Mandou um cafézinho para acordar na rodada!',
  },
  {
    id: 'gift_chopp',
    name: 'Chopp Gelado',
    emoji: '🍻',
    priceCoins: 25,
    message: 'Pagou uma rodada de chopp na mesa!',
  },
  {
    id: 'gift_trofeu',
    name: 'Troféu Ouro',
    emoji: '🏆',
    priceCoins: 40,
    message: 'Homenageou com o Troféu Ouro da mesa!',
  },
  {
    id: 'gift_fogos',
    name: 'Show de Fogos',
    emoji: '🎆',
    priceCoins: 60,
    message: 'Soltou fogos comemorando a jogada!',
  },
];

export const STORE_PIX_PACKAGES: Record<StorePackageId, StorePixPackage> = {
  coins_350: {
    id: 'coins_350',
    kind: 'coins',
    name: 'Pacote Boteco · 350 Moedas',
    subtitle: 'Ideal para brindes na mesa e reações animadas',
    priceBrl: '4,90',
    priceNum: 4.9,
    coinsAmount: 350,
  },
  coins_1000: {
    id: 'coins_1000',
    kind: 'coins',
    name: 'Pacote Rei · 1.000 Moedas',
    subtitle: '900 moedas + 100 moedas bônus grátis',
    badge: 'Mais Popular',
    priceBrl: '9,90',
    priceNum: 9.9,
    coinsAmount: 1000,
    bonusCoins: 100,
  },
  coins_2500: {
    id: 'coins_2500',
    kind: 'coins',
    name: 'Pacote Lenda · 2.500 Moedas',
    subtitle: '2.200 moedas + 300 moedas bônus para completar a loja',
    badge: 'Melhor Custo',
    priceBrl: '19,90',
    priceNum: 19.9,
    coinsAmount: 2500,
    bonusCoins: 300,
  },
  season_vip_1: {
    id: 'season_vip_1',
    kind: 'season_vip',
    name: 'Passe VIP · Temporada 1',
    subtitle: 'Libera toda a trilha VIP (+580 moedas, reação e patente exclusiva)',
    badge: 'Incluído no PRO',
    priceBrl: '9,90',
    priceNum: 9.9,
    coinsAmount: 100,
    bonusCoins: 100,
  },
};

export const SEASON_PASS_ID = 'temporada_1_rei_do_boteco';
export const SEASON_PASS_TITLE = 'Temporada 1 · Rei do Boteco';

export const SEASON_PASS_TIERS: SeasonPassTierDef[] = [
  {
    tier: 1,
    xpRequired: 40,
    freeReward: { kind: 'coins', label: '+25 moedas', emoji: '🪙', coins: 25 },
    vipReward: { kind: 'coins', label: '+60 moedas', emoji: '🪙', coins: 60 },
  },
  {
    tier: 2,
    xpRequired: 100,
    freeReward: { kind: 'coins', label: '+35 moedas', emoji: '🪙', coins: 35 },
    vipReward: { kind: 'avatar', label: 'Avatar Craque T1', emoji: '🎖️', itemId: 's1_medalha' },
  },
  {
    tier: 3,
    xpRequired: 180,
    freeReward: { kind: 'coins', label: '+45 moedas', emoji: '🪙', coins: 45 },
    vipReward: { kind: 'coins', label: '+90 moedas', emoji: '🪙', coins: 90 },
  },
  {
    tier: 4,
    xpRequired: 280,
    freeReward: { kind: 'reaction', label: 'Reação Campeão', emoji: '🏆', itemId: 'react_trofeu' },
    vipReward: { kind: 'coins', label: '+110 moedas', emoji: '🪙', coins: 110 },
  },
  {
    tier: 5,
    xpRequired: 400,
    freeReward: { kind: 'coins', label: '+60 moedas', emoji: '🪙', coins: 60 },
    vipReward: { kind: 'reaction', label: 'Reação É Doze!', emoji: '🎆', itemId: 'react_fogos' },
  },
  {
    tier: 6,
    xpRequired: 550,
    freeReward: { kind: 'coins', label: '+80 moedas', emoji: '🪙', coins: 80 },
    vipReward: { kind: 'avatar', label: 'Avatar Barão VIP', emoji: '🎩', itemId: 's1_barao' },
  },
  {
    tier: 7,
    xpRequired: 720,
    freeReward: { kind: 'coins', label: '+100 moedas', emoji: '🪙', coins: 100 },
    vipReward: { kind: 'coins', label: '+150 moedas', emoji: '🪙', coins: 150 },
  },
  {
    tier: 8,
    xpRequired: 920,
    freeReward: { kind: 'coins', label: '+150 moedas', emoji: '🪙', coins: 150 },
    vipReward: { kind: 'rank', label: 'Patente Rei do Boteco T1', emoji: '👑', itemId: 'Rei do Boteco T1', coins: 170 },
  },
];

export function createDefaultSeasonPass(vipActive = false): SeasonPassState {
  return {
    seasonId: SEASON_PASS_ID,
    xp: 0,
    vipActive,
    claimedFreeTiers: [],
    claimedVipTiers: [],
  };
}

export const SHOP_ITEMS: ShopItem[] = [
  // Avatares
  { id: 'avatar_tucano', category: 'avatar', name: 'Tucano Real', description: 'Estilo tropical brasileiro para seu perfil.', priceCoins: 140, previewSymbol: '🦜' },
  { id: 'avatar_jaguar', category: 'avatar', name: 'Onça Pintada', description: 'Avatar exclusivo de predador da mesa.', priceCoins: 165, previewSymbol: '🐆' },
  { id: 'avatar_coruja', category: 'avatar', name: 'Coruja Estrategista', description: 'Visão aguçada para ler cada jogada.', priceCoins: 180, previewSymbol: '🦉' },
  { id: 'avatar_cangaceiro', category: 'avatar', name: 'Chapéu Valente', description: 'Para quem nunca corre de um seis.', priceCoins: 200, previewSymbol: '🤠' },
  { id: 'avatar_lobo', category: 'avatar', name: 'Lobo Astuto', description: 'Calculista nas vazas e frio no blefe.', priceCoins: 220, previewSymbol: '🐺' },
  { id: 'avatar_touro', category: 'avatar', name: 'Touro Bravo', description: 'Pressão total desde a primeira vaza.', priceCoins: 245, previewSymbol: '🐂' },
  { id: 'avatar_coringa', category: 'avatar', name: 'Mestre Coringa', description: 'Símbolo máximo de blefe e ousadia.', priceCoins: 260, previewSymbol: '🃏' },
  { id: 'avatar_tubarao', category: 'avatar', name: 'Tubarão da Mesa', description: 'Fareja cada tento fácil na rodada.', priceCoins: 280, previewSymbol: '🦈' },
  { id: 'avatar_cartola', category: 'avatar', name: 'Cartola de Ouro', description: 'Elegância clássica de salão.', priceCoins: 310, previewSymbol: '🎩' },
  { id: 'avatar_escorpiao', category: 'avatar', name: 'Escorpião Letal', description: 'Ataque certeiro na hora do nove ou doze.', priceCoins: 320, previewSymbol: '🦂' },
  { id: 'avatar_ninja', category: 'avatar', name: 'Ninja do Zap', description: 'Esconde o jogo até baixar o Zap na cara.', priceCoins: 360, previewSymbol: '🥷' },
  { id: 'avatar_mago', category: 'avatar', name: 'Mago do Blefe', description: 'Faz carta fraca parecer manilha na mesa.', priceCoins: 400, previewSymbol: '🧙' },
  { id: 'avatar_dragao', category: 'avatar', name: 'Dragão Dourado', description: 'Presença lendária para campeões do truco.', priceCoins: 450, previewSymbol: '🐉' },

  // Versos de Cartas Colecionáveis
  { id: 'esmeralda_real', category: 'card_back', name: 'Esmeralda Real', description: 'Verso esmeralda lapidado com borda dourada.', priceCoins: 190, previewSymbol: '💚' },
  { id: 'fogo_paulista', category: 'card_back', name: 'Fogo Paulista', description: 'Rubi intenso com filigranas de chama.', priceCoins: 240, previewSymbol: '♦️' },
  { id: 'dourado_mineiro', category: 'card_back', name: 'Ouro das Gerais', description: 'Acabamento dourado inspirado nas serras.', priceCoins: 280, previewSymbol: '⚜️' },
  { id: 'sombra_obsidian', category: 'card_back', name: 'Sombra Obsidiana', description: 'Preto fosco colecionável com selo prata.', priceCoins: 340, previewSymbol: '🖤' },

  // Reações Animadas
  { id: 'react_risada', category: 'reaction', name: 'Gargalhada', description: 'Reação animada quando o adversário cai no blefe.', priceCoins: 100, previewSymbol: '😂', animStyle: 'shake' },
  { id: 'react_choro', category: 'reaction', name: 'Choradeira', description: 'Provoque quando o oponente correr do truco.', priceCoins: 120, previewSymbol: '😭', animStyle: 'shake' },
  { id: 'react_fogo', category: 'reaction', name: 'Pegou Fogo', description: 'Chamas pulsantes na mesa durante o seis.', priceCoins: 130, previewSymbol: '🔥', animStyle: 'pulse' },
  { id: 'react_brinde', category: 'reaction', name: 'Brinde de Boteco', description: 'Comemore cada mão vencida com um brinde.', priceCoins: 150, previewSymbol: '🍻', animStyle: 'bounce' },
  { id: 'react_zap_boom', category: 'reaction', name: 'Explosão do Zap', description: 'Impacto giratório especial na mesa.', priceCoins: 180, previewSymbol: '💥', animStyle: 'spin' },

  // Coleção Limitada Temporada 1
  { id: 'lim_fogueira', category: 'avatar', name: 'Fogueira da Virada', description: 'Avatar comemorativo de edição limitada da Temporada 1.', priceCoins: 290, previewSymbol: '🔥', limitedLabel: 'Edição Limitada · T1' },
  { id: 'lim_champagne', category: 'avatar', name: 'Brinde Dourado', description: 'Taças festivas exclusivas enquanto durar a Temporada 1.', priceCoins: 390, previewSymbol: '🥂', limitedLabel: 'Edição Limitada · T1' },
  { id: 'react_trofeu', category: 'reaction', name: 'Troféu na Mesa', description: 'Exiba o troféu animado comemorando a vitória.', priceCoins: 210, previewSymbol: '🏆', animStyle: 'bounce', limitedLabel: 'Edição Limitada · T1' },
  { id: 'react_fogos', category: 'reaction', name: 'Show de Fogos', description: 'Fogos giratórios para celebrar um Doze na mesa!', priceCoins: 260, previewSymbol: '🎆', animStyle: 'spin', limitedLabel: 'Edição Limitada · T1' },
];

export const TABLE_THEMES: {
  id: TableThemeId;
  name: string;
  subtitle: string;
  unlockHint: string;
  proOnly?: boolean;
  creatorOnly?: boolean;
}[] = [
  { id: 'verde_classico', name: 'Verde Clássico', subtitle: 'Feltro tradicional de campeonato', unlockHint: 'Liberado inicialmente' },
  { id: 'madeira_boteco', name: 'Madeira de Boteco', subtitle: 'Tampo rústico de madeira envelhecida', unlockHint: 'Patente Birita Estrategista (400 XP)' },
  { id: 'grafite_neon', name: 'Grafite Neon', subtitle: 'Carbono escuro com filetes dourados', unlockHint: 'Patente Mestre do Zap (1400 XP)' },
  { id: 'veludo_royal_pro', name: 'Veludo Royal PRO', subtitle: 'Azul real profundo com filetes champanhe', unlockHint: 'Exclusivo Truco PRO Vitalício', proOnly: true },
  { id: 'obsidiana_vip_pro', name: 'Obsidiana VIP PRO', subtitle: 'Fibra de carbono e bronze escovado', unlockHint: 'Exclusivo Truco PRO Vitalício', proOnly: true },
  { id: 'mesa_criador', name: 'Mesa do Criador', subtitle: 'Veludo esmeralda com filetes de ouro 24k', unlockHint: 'Edição do Criador', creatorOnly: true },
];

export const CARD_BACKS: { id: CardBackId; name: string; unlockHint: string; proOnly?: boolean }[] = [
  { id: 'classico', name: 'Baralho Clássico', unlockHint: 'Liberado inicialmente' },
  { id: 'boteco_retro', name: 'Boteco Retrô', unlockHint: 'Patente Parceiro de Esquina (150 XP)' },
  { id: 'ouro_imperial', name: 'Ouro Imperial', unlockHint: 'Patente Rei da Cangada (800 XP)' },
  { id: 'neon_carbono', name: 'Neon Carbono', unlockHint: 'Patente Lenda do Truco (2200 XP)' },
  { id: 'esmeralda_real', name: 'Esmeralda Real', unlockHint: 'Desbloqueável na Loja (190 moedas)' },
  { id: 'fogo_paulista', name: 'Fogo Paulista', unlockHint: 'Desbloqueável na Loja (240 moedas)' },
  { id: 'dourado_mineiro', name: 'Ouro das Gerais', unlockHint: 'Desbloqueável na Loja (280 moedas)' },
  { id: 'sombra_obsidian', name: 'Sombra Obsidiana', unlockHint: 'Desbloqueável na Loja (340 moedas)' },
  { id: 'veludo_pro', name: 'Veludo Real PRO', unlockHint: 'Exclusivo Truco PRO Vitalício', proOnly: true },
  { id: 'relampago_pro', name: 'Relâmpago PRO', unlockHint: 'Exclusivo Truco PRO Vitalício', proOnly: true },
];

export function getRankForXp(xp: number): { current: RankDef; next: RankDef | null; progressPct: number } {
  let current = RANKS[0];
  let next: RankDef | null = RANKS[1] ?? null;
  for (let i = 0; i < RANKS.length; i++) {
    if (xp >= RANKS[i].minXp) {
      current = RANKS[i];
      next = RANKS[i + 1] ?? null;
    }
  }
  if (!next) return { current, next: null, progressPct: 100 };
  const span = next.minXp - current.minXp;
  const pct = Math.min(100, Math.max(0, Math.round(((xp - current.minXp) / span) * 100)));
  return { current, next, progressPct: pct };
}

export function getTodayDateKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

export function getYesterdayDateKey(): string {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

export const DAILY_CHECKIN_REWARDS: { day: number; coins: number; xp: number }[] = [
  { day: 1, coins: 15, xp: 10 },
  { day: 2, coins: 25, xp: 15 },
  { day: 3, coins: 35, xp: 20 },
  { day: 4, coins: 50, xp: 25 },
  { day: 5, coins: 75, xp: 35 },
  { day: 6, coins: 100, xp: 45 },
  { day: 7, coins: 180, xp: 75 },
];

export function getDailyCheckInStatus(
  profile: Pick<UserProfileState, 'dailyCheckInStreak' | 'lastCheckInDate'>
): {
  claimedToday: boolean;
  currentStreak: number;
  nextDayIndex: number;
  nextReward: { day: number; coins: number; xp: number };
} {
  const today = getTodayDateKey();
  const yesterday = getYesterdayDateKey();
  const last = profile.lastCheckInDate || null;
  const rawStreak = Math.max(0, Math.min(7, Number(profile.dailyCheckInStreak || 0)));

  if (last === today) {
    const dayIdx = rawStreak > 0 ? rawStreak : 1;
    return {
      claimedToday: true,
      currentStreak: dayIdx,
      nextDayIndex: dayIdx,
      nextReward: DAILY_CHECKIN_REWARDS[dayIdx - 1] || DAILY_CHECKIN_REWARDS[0],
    };
  }

  const continued = last === yesterday && rawStreak > 0;
  const nextDayIndex = continued ? (rawStreak % 7) + 1 : 1;
  return {
    claimedToday: false,
    currentStreak: continued ? rawStreak : 0,
    nextDayIndex,
    nextReward: DAILY_CHECKIN_REWARDS[nextDayIndex - 1] || DAILY_CHECKIN_REWARDS[0],
  };
}

export function generateDailyMissions(dateKey: string): DailyMission[] {
  const pool: Omit<DailyMission, 'progress' | 'claimed'>[] = [
    { id: 'm_win_2', title: 'Vença 2 partidas hoje', target: 2, xpReward: 90, kind: 'win_any' },
    { id: 'm_truco_3', title: 'Vença 3 mãos com Truco', target: 3, xpReward: 80, kind: 'win_truco' },
    { id: 'm_play_3', title: 'Dispute 3 partidas completas', target: 3, xpReward: 70, kind: 'play_matches' },
    { id: 'm_zap_1', title: 'Acerte 1 Zap na Cara', target: 1, xpReward: 100, kind: 'zap_cara' },
    { id: 'm_blefe_1', title: 'Conquiste 1 Blefe Aprovado', target: 1, xpReward: 110, kind: 'blefe' },
  ];
  const seed = dateKey.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
  const picked: DailyMission[] = [];
  for (let i = 0; i < 3; i++) {
    const item = pool[(seed + i * 2) % pool.length];
    picked.push({ ...item, progress: 0, claimed: false });
  }
  return picked;
}

export function createEmptyModeStats(): ModeStats {
  return {
    gamesPlayed: 0,
    wins: 0,
    losses: 0,
    currentStreak: 0,
    bestStreak: 0,
    shutouts: 0,
    trucosWon: 0,
    bluffsWon: 0,
    zapsNaCara: 0,
  };
}

export function createEmptyStats(): PlayerStats {
  return {
    geral: createEmptyModeStats(),
    paulista: createEmptyModeStats(),
    mineiro: createEmptyModeStats(),
  };
}

export function createEmptyProStats(): ProDetailedStats {
  return {
    matches2v2: 0,
    wins2v2: 0,
    bluffsAttempted: 0,
    bluffsWon: 0,
    partnerCounts: {},
  };
}

export function createDefaultSettings(): PlayerSettings {
  return {
    nickname: 'Jogador',
    avatarId: 'zap_clubs',
    leftHanded: false,
    animSpeed: 'normal',
    soundPack: 'mesa_padrao',
    muted: false,
    batterySaver: false,
    smartHintEnabled: true,
    tableTheme: 'verde_classico',
    cardBack: 'classico',
    noTrucoDefault: false,
    autoMaoDeFerroDefault: true,
    proImpactEffects: true,
  };
}

export function createGuestProfile(): UserProfileState {
  const today = getTodayDateKey();
  return {
    uid: null,
    email: null,
    isGuest: true,
    isPro: false,
    proActivatedAt: null,
    proPendingReceipt: null,
    xp: 0,
    coins: 100, // Moedas iniciais de boas-vindas para testar a loja
    stats: createEmptyStats(),
    matchHistory: [],
    proStats: createEmptyProStats(),
    achievements: [],
    missions: generateDailyMissions(today),
    missionsDate: today,
    settings: createDefaultSettings(),
    unlockedThemes: ['verde_classico'],
    unlockedBacks: ['classico'],
    unlockedAvatars: [...FREE_AVATAR_IDS],
    unlockedReactions: [...DEFAULT_FREE_REACTIONS],
    exclusiveRanks: [],
    activeExclusiveRank: null,
    tournamentWins: 0,
    onlineTournamentWins: 0,
    shareRewardsClaimed: 0,
    dailyCheckInStreak: 0,
    lastCheckInDate: null,
    seasonPass: createDefaultSeasonPass(false),
  };
}

export const PRO_THEME_IDS: TableThemeId[] = TABLE_THEMES.filter((t) => t.proOnly).map((t) => t.id);
export const PRO_BACK_IDS: CardBackId[] = CARD_BACKS.filter((b) => b.proOnly).map((b) => b.id);
export const PRO_AVATAR_IDS: string[] = AVATAR_OPTIONS.filter((a) => a.proOnly).map((a) => a.id);

export function computeUnlocksForProfile(profile: UserProfileState): {
  unlockedThemes: TableThemeId[];
  unlockedBacks: CardBackId[];
  unlockedAvatars: string[];
  unlockedReactions: string[];
} {
  const isCreator = !profile.isGuest && isCreatorEmail(profile.email);
  const isPro = isProAccount(profile);
  const themes = new Set<TableThemeId>(['verde_classico', ...(profile.unlockedThemes || [])]);
  const backs = new Set<CardBackId>(['classico', ...(profile.unlockedBacks || [])]);
  const avatars = new Set<string>([...FREE_AVATAR_IDS, ...(profile.unlockedAvatars || [])]);
  const reactions = new Set<string>([...DEFAULT_FREE_REACTIONS, ...(profile.unlockedReactions || [])]);

  for (const r of RANKS) {
    if (profile.xp >= r.minXp) {
      if (r.unlockTheme) themes.add(r.unlockTheme);
      if (r.unlockBack) backs.add(r.unlockBack);
    }
  }
  if (profile.achievements.includes('shutout_12_0')) {
    themes.add('madeira_boteco');
  }
  if (profile.achievements.includes('copa_boteco')) {
    backs.add('ouro_imperial');
  }

  if (isPro) {
    for (const t of PRO_THEME_IDS) themes.add(t);
    for (const b of PRO_BACK_IDS) backs.add(b);
    for (const a of PRO_AVATAR_IDS) avatars.add(a);
  } else {
    for (const t of PRO_THEME_IDS) themes.delete(t);
    for (const b of PRO_BACK_IDS) backs.delete(b);
    for (const a of PRO_AVATAR_IDS) avatars.delete(a);
  }

  if (isCreator) {
    for (const t of TABLE_THEMES) themes.add(t.id);
    for (const b of CARD_BACKS) backs.add(b.id);
    for (const a of AVATAR_OPTIONS) avatars.add(a.id);
    for (const r of ANIMATED_REACTIONS) reactions.add(r.id);
  } else {
    themes.delete('mesa_criador');
    avatars.delete('criador_coroa');
  }

  return {
    unlockedThemes: Array.from(themes),
    unlockedBacks: Array.from(backs),
    unlockedAvatars: Array.from(avatars),
    unlockedReactions: Array.from(reactions),
  };
}

export function normalizeSeasonPass(
  raw: Partial<SeasonPassState> | undefined | null,
  isProOrCreator: boolean
): SeasonPassState {
  const base = createDefaultSeasonPass(isProOrCreator);
  if (!raw || raw.seasonId !== SEASON_PASS_ID) {
    return base;
  }
  return {
    seasonId: SEASON_PASS_ID,
    xp: typeof raw.xp === 'number' && raw.xp >= 0 ? Math.min(100000, Math.floor(raw.xp)) : 0,
    vipActive: Boolean(raw.vipActive) || isProOrCreator,
    claimedFreeTiers: Array.isArray(raw.claimedFreeTiers)
      ? Array.from(new Set(raw.claimedFreeTiers.filter((n) => typeof n === 'number')))
      : [],
    claimedVipTiers: Array.isArray(raw.claimedVipTiers)
      ? Array.from(new Set(raw.claimedVipTiers.filter((n) => typeof n === 'number')))
      : [],
  };
}

function sha1Hex(input: string): string {
  const bytes = new TextEncoder().encode(input);
  const words: number[] = [];
  for (let i = 0; i < bytes.length; i++) {
    words[i >> 2] = (words[i >> 2] || 0) | (bytes[i] << (24 - (i % 4) * 8));
  }
  const bitLen = bytes.length * 8;
  words[bytes.length >> 2] = (words[bytes.length >> 2] || 0) | (0x80 << (24 - (bytes.length % 4) * 8));
  const paddedLen = (((bytes.length + 8) >> 6) + 1) * 16;
  while (words.length < paddedLen) words.push(0);
  words[paddedLen - 2] = Math.floor(bitLen / 0x100000000);
  words[paddedLen - 1] = bitLen >>> 0;

  let h0 = 0x67452301;
  let h1 = 0xefcdab89;
  let h2 = 0x98badcfe;
  let h3 = 0x10325476;
  let h4 = 0xc3d2e1f0;
  const w = new Array<number>(80);

  for (let i = 0; i < words.length; i += 16) {
    for (let t = 0; t < 16; t++) w[t] = words[i + t] || 0;
    for (let t = 16; t < 80; t++) {
      const n = w[t - 3] ^ w[t - 8] ^ w[t - 14] ^ w[t - 16];
      w[t] = (n << 1) | (n >>> 31);
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;

    for (let t = 0; t < 80; t++) {
      let f = 0;
      let k = 0;
      if (t < 20) {
        f = (b & c) | (~b & d);
        k = 0x5a827999;
      } else if (t < 40) {
        f = b ^ c ^ d;
        k = 0x6ed9eba1;
      } else if (t < 60) {
        f = (b & c) | (b & d) | (c & d);
        k = 0x8f1bbcdc;
      } else {
        f = b ^ c ^ d;
        k = 0xca62c1d6;
      }
      const temp = (((a << 5) | (a >>> 27)) + f + e + k + w[t]) >>> 0;
      e = d;
      d = c;
      c = ((b << 30) | (b >>> 2)) >>> 0;
      b = a;
      a = temp;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
  }

  return [h0, h1, h2, h3, h4]
    .map((x) => x.toString(16).padStart(8, '0'))
    .join('')
    .toUpperCase();
}

export function computeFriendCode(socialId: string): string {
  const clean = String(socialId || '').trim();
  if (!clean) return 'TR0000';
  const hash = sha1Hex(clean);
  return `TR${hash.slice(0, 4)}`;
}

