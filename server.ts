import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { createServer as createViteServer } from 'vite';
import {
  GameFormat,
  LeaderboardEntry,
  MatchRulesConfig,
  MatchState,
  Modality,
  OnlineLobbyState,
  OnlineTournamentMatch,
  OnlineTournamentState,
  PlayerSeat,
  ProPendingRequestItem,
  ProRegistrationSnapshot,
  SecretSignalType,
  StorePackageId,
  StorePixRequestItem,
  UserProfileState,
} from './src/types/truco.ts';
import {
  addFriendByCodeCore,
  advanceOnlineTournamentWinner,
  broadcastTournamentsList,
  createOnlineTournament,
  ensureSocialUser,
  findUserByFriendCode,
  getSocialStateSnapshot,
  handleAddFriendByCode,
  handleBlockUser,
  handleDeleteChatMessage,
  handleDismissNotification,
  handleEditChatMessage,
  handleGetChatHistory,
  handleInviteFriendToRoom,
  handleRespondFriendRequest,
  handleSearchUsers,
  handleSendChatMessage,
  handleSendFriendRequest,
  handleUnblockUser,
  joinOnlineTournament,
  markSocialOffline,
  onlineSocketsBySocialId,
  populateAndStartOnlineTournament,
  registerSocialPresence,
  searchSocialUsers,
  sendFriendRequestCore,
} from './server/socialAndTournament.ts';
import {
  advanceSeriesNextGame,
  applyCallTruco,
  applyMaoEspecialDecision,
  applyPlayCard,
  applyRespondTruco,
  createInitialMatch,
  dealNewHandState,
  getPartnerSeat,
  getTotalSeats,
} from './src/engine/trucoRules.ts';
import {
  decideBotAction,
  evaluateBotPartnerTrucoProposal,
  getPartnerSignalReaction,
} from './src/engine/trucoAI.ts';
import {
  computeUnlocksForProfile,
  CREATOR_EMAIL,
  createEmptyProStats,
  createGuestProfile,
  generateDailyMissions,
  getRankForXp,
  getTodayDateKey,
  isCreatorEmail,
  mergeCreatorExclusiveRanks,
  normalizeSeasonPass,
  SHARE_REWARD_MAX_COUNT,
  STORE_PIX_PACKAGES,
  TABLE_GIFTS,
} from './src/engine/progression.ts';

const PORT = 3000;
const TOKEN_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const FIREBASE_PROJECT_ID = 'gen-lang-client-0973660418';

// --- Safe Server-Side Account Store (Fallback for Email/Password when Firebase Email Provider isn't enabled) ---
const DATA_DIR = path.resolve(process.cwd(), '.data');
const ACCOUNTS_FILE = path.resolve(DATA_DIR, 'accounts.json');
const PRO_REQUESTS_FILE = path.resolve(DATA_DIR, 'pro_requests.json');
const PRO_GRANTS_FILE = path.resolve(DATA_DIR, 'pro_grants.json');
const STORE_REQUESTS_FILE = path.resolve(DATA_DIR, 'store_requests.json');
const STORE_GRANTS_FILE = path.resolve(DATA_DIR, 'store_grants.json');

interface StoredAccount {
  uid: string;
  email: string;
  passwordHash: string;
  salt: string;
  resetCode?: string;
  resetExpiresAt?: number;
  createdAt?: number;
  profile: UserProfileState;
}

interface ProLifetimeGrant {
  email: string;
  uid?: string;
  nickname?: string;
  proActivatedAt: number;
  approvedBy: string;
  code?: string;
}

interface StoreGrantRecord {
  id: string;
  email: string;
  packageId: StorePackageId;
  packageName: string;
  coinsAmount: number;
  grantSeasonVip: boolean;
  code: string;
  approvedAt: number;
  claimedAt?: number;
}

const accountsByEmail = new Map<string, StoredAccount>();
const proGrantsByEmail = new Map<string, ProLifetimeGrant>();
let proRequests: ProPendingRequestItem[] = [];
let storeRequests: StorePixRequestItem[] = [];
let storeGrants: StoreGrantRecord[] = [];

function loadAccounts() {
  try {
    if (!ACCOUNTS_FILE.startsWith(DATA_DIR + path.sep)) return;
    if (fs.existsSync(ACCOUNTS_FILE)) {
      const raw = fs.readFileSync(ACCOUNTS_FILE, 'utf-8');
      const parsed = JSON.parse(raw) as StoredAccount[];
      if (Array.isArray(parsed)) {
        for (const acc of parsed) {
          if (acc && typeof acc.email === 'string') {
            accountsByEmail.set(acc.email.toLowerCase(), acc);
          }
        }
      }
    }
    if (PRO_REQUESTS_FILE.startsWith(DATA_DIR + path.sep) && fs.existsSync(PRO_REQUESTS_FILE)) {
      const reqRaw = fs.readFileSync(PRO_REQUESTS_FILE, 'utf-8');
      const reqParsed = JSON.parse(reqRaw) as ProPendingRequestItem[];
      if (Array.isArray(reqParsed)) {
        proRequests = reqParsed.slice(0, 200);
      }
    }
    if (PRO_GRANTS_FILE.startsWith(DATA_DIR + path.sep) && fs.existsSync(PRO_GRANTS_FILE)) {
      const grantsRaw = fs.readFileSync(PRO_GRANTS_FILE, 'utf-8');
      const grantsParsed = JSON.parse(grantsRaw) as ProLifetimeGrant[];
      if (Array.isArray(grantsParsed)) {
        for (const g of grantsParsed) {
          if (g && typeof g.email === 'string') {
            proGrantsByEmail.set(g.email.trim().toLowerCase(), g);
          }
        }
      }
    }
    if (STORE_REQUESTS_FILE.startsWith(DATA_DIR + path.sep) && fs.existsSync(STORE_REQUESTS_FILE)) {
      const srRaw = fs.readFileSync(STORE_REQUESTS_FILE, 'utf-8');
      const srParsed = JSON.parse(srRaw) as StorePixRequestItem[];
      if (Array.isArray(srParsed)) {
        storeRequests = srParsed.slice(0, 200);
      }
    }
    if (STORE_GRANTS_FILE.startsWith(DATA_DIR + path.sep) && fs.existsSync(STORE_GRANTS_FILE)) {
      const sgRaw = fs.readFileSync(STORE_GRANTS_FILE, 'utf-8');
      const sgParsed = JSON.parse(sgRaw) as StoreGrantRecord[];
      if (Array.isArray(sgParsed)) {
        storeGrants = sgParsed.slice(0, 500);
      }
    }
  } catch (err) {
    console.error('Erro ao carregar contas locais:', err);
  }
}

function saveAccounts() {
  try {
    if (!ACCOUNTS_FILE.startsWith(DATA_DIR + path.sep)) return;
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(ACCOUNTS_FILE, JSON.stringify(Array.from(accountsByEmail.values()), null, 2));
  } catch (err) {
    console.error('Erro ao salvar contas locais:', err);
  }
}

function saveProRequests() {
  try {
    if (!PRO_REQUESTS_FILE.startsWith(DATA_DIR + path.sep)) return;
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(PRO_REQUESTS_FILE, JSON.stringify(proRequests.slice(0, 200), null, 2));
  } catch (err) {
    console.error('Erro ao salvar solicitações PRO:', err);
  }
}

function saveProGrants() {
  try {
    if (!PRO_GRANTS_FILE.startsWith(DATA_DIR + path.sep)) return;
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(
      PRO_GRANTS_FILE,
      JSON.stringify(Array.from(proGrantsByEmail.values()), null, 2)
    );
  } catch (err) {
    console.error('Erro ao salvar liberações PRO:', err);
  }
}

function saveStoreRequests() {
  try {
    if (!STORE_REQUESTS_FILE.startsWith(DATA_DIR + path.sep)) return;
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(STORE_REQUESTS_FILE, JSON.stringify(storeRequests.slice(0, 200), null, 2));
  } catch (err) {
    console.error('Erro ao salvar pedidos da loja:', err);
  }
}

function saveStoreGrants() {
  try {
    if (!STORE_GRANTS_FILE.startsWith(DATA_DIR + path.sep)) return;
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(STORE_GRANTS_FILE, JSON.stringify(storeGrants.slice(0, 500), null, 2));
  } catch (err) {
    console.error('Erro ao salvar liberações da loja:', err);
  }
}

function syncAccountToSocial(acc: StoredAccount) {
  const rankTitle =
    acc.profile.activeExclusiveRank || getRankForXp(acc.profile.xp || 0).current.title;
  ensureSocialUser({
    socialId: acc.uid,
    nickname: acc.profile.settings?.nickname || 'Jogador',
    avatarId: acc.profile.settings?.avatarId || 'zap_clubs',
    rankTitle,
  });
}

loadAccounts();
for (const acc of accountsByEmail.values()) {
  syncAccountToSocial(acc);
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, expectedHash: string): boolean {
  if (!password || !salt || !expectedHash) return false;
  const actual = Buffer.from(hashPassword(password, salt), 'hex');
  const expected = Buffer.from(expectedHash, 'hex');
  if (actual.length === 0 || actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

function signToken(uid: string, email: string): string {
  const payload = Buffer.from(
    JSON.stringify({ uid, email, exp: Date.now() + 1000 * 60 * 60 * 24 * 7 })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifyToken(token: string): { uid: string; email: string } | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const expectedSig = crypto.createHmac('sha256', TOKEN_SECRET).update(payload).digest('base64url');
    const a = Buffer.from(sig);
    const b = Buffer.from(expectedSig);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
    if (!parsed || typeof parsed.uid !== 'string' || typeof parsed.email !== 'string') return null;
    if (typeof parsed.exp !== 'number' || parsed.exp < Date.now()) return null;
    return { uid: parsed.uid, email: parsed.email };
  } catch {
    return null;
  }
}

let cachedGoogleCerts: { certs: Record<string, string>; expiresAt: number } = {
  certs: {},
  expiresAt: 0,
};

async function getGoogleCerts(): Promise<Record<string, string>> {
  if (Date.now() < cachedGoogleCerts.expiresAt && Object.keys(cachedGoogleCerts.certs).length > 0) {
    return cachedGoogleCerts.certs;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) return cachedGoogleCerts.certs;
  const certs = (await resp.json()) as Record<string, string>;
  cachedGoogleCerts = { certs, expiresAt: Date.now() + 1000 * 60 * 50 };
  return certs;
}

async function verifyCallerIdentity(
  authHeader: string | undefined
): Promise<{ uid: string; email: string } | null> {
  const rawHeader = authHeader || '';
  const token = rawHeader.startsWith('Bearer ') ? rawHeader.slice(7).trim() : '';
  if (!token) return null;

  const localVerified = verifyToken(token);
  if (localVerified) return localVerified;

  // Verify Firebase ID token if 3-part JWT
  const segments = token.split('.');
  if (segments.length !== 3) return null;
  try {
    const header = JSON.parse(Buffer.from(segments[0], 'base64url').toString('utf-8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(Buffer.from(segments[1], 'base64url').toString('utf-8')) as {
      iss?: string;
      aud?: string;
      sub?: string;
      email?: string;
      exp?: number;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;
    if (
      payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}` ||
      payload.aud !== FIREBASE_PROJECT_ID ||
      typeof payload.sub !== 'string' ||
      typeof payload.email !== 'string' ||
      typeof payload.exp !== 'number' ||
      payload.exp * 1000 < Date.now()
    ) {
      return null;
    }
    const certs = await getGoogleCerts();
    const cert = certs[header.kid];
    if (!cert) return null;
    const verifier = crypto.createVerify('RSA-SHA256');
    verifier.update(`${segments[0]}.${segments[1]}`);
    const sigBuf = Buffer.from(segments[2], 'base64url');
    if (!verifier.verify(cert, sigBuf)) return null;
    return { uid: payload.sub, email: payload.email.trim().toLowerCase() };
  } catch {
    return null;
  }
}

function generateProActivationCode(email: string): string {
  const clean = email.trim().toLowerCase();
  const sig = crypto
    .createHmac('sha256', TOKEN_SECRET)
    .update(`pro_v1:${clean}`)
    .digest('hex')
    .slice(0, 10)
    .toUpperCase();
  return `PRO-${sig.slice(0, 5)}-${sig.slice(5, 10)}`;
}

function verifyProActivationCode(email: string, code: string): boolean {
  const expected = generateProActivationCode(email);
  const actual = code.trim().toUpperCase();
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function hashRoomPassword(password: string): string {
  return crypto.createHash('sha256').update(`room_pw:${password}`).digest('hex');
}

function sanitizeProfilePayload(
  raw: unknown,
  uid: string,
  email: string,
  existingProfile?: UserProfileState
): UserProfileState {
  const base = createGuestProfile();
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Partial<UserProfileState>;
  const today = getTodayDateKey();
  const missionsDate = typeof obj.missionsDate === 'string' && obj.missionsDate === today ? today : today;
  const missions =
    obj.missionsDate === today && Array.isArray(obj.missions) && obj.missions.length <= 5
      ? obj.missions
      : generateDailyMissions(today);

  const cleanEmail = email.trim().toLowerCase();
  const creatorAuto = isCreatorEmail(cleanEmail);
  const existingGrant = proGrantsByEmail.get(cleanEmail);
  const authoritativeIsPro =
    creatorAuto || Boolean(existingProfile?.isPro) || Boolean(existingGrant);
  const authoritativeProAt = creatorAuto
    ? existingProfile?.proActivatedAt || Date.now()
    : existingProfile?.proActivatedAt || existingGrant?.proActivatedAt || null;

  const rawHistory = Array.isArray(obj.matchHistory) ? obj.matchHistory : existingProfile?.matchHistory || [];
  const maxHistory = authoritativeIsPro ? 50 : 10;

  const merged: UserProfileState = {
    ...base,
    uid,
    email,
    isGuest: false,
    isPro: authoritativeIsPro,
    proActivatedAt: authoritativeProAt,
    proPendingReceipt:
      typeof obj.proPendingReceipt === 'string'
        ? obj.proPendingReceipt.slice(0, 80)
        : existingProfile?.proPendingReceipt || null,
    xp: typeof obj.xp === 'number' && obj.xp >= 0 ? Math.min(10000000, obj.xp) : 0,
    coins: typeof obj.coins === 'number' && obj.coins >= 0 ? Math.min(10000000, obj.coins) : base.coins,
    stats: obj.stats && typeof obj.stats === 'object' ? obj.stats : base.stats,
    matchHistory: rawHistory.slice(0, maxHistory),
    proStats:
      obj.proStats && typeof obj.proStats === 'object'
        ? { ...createEmptyProStats(), ...obj.proStats }
        : existingProfile?.proStats || createEmptyProStats(),
    achievements: Array.isArray(obj.achievements) ? obj.achievements.slice(0, 40) : [],
    missions,
    missionsDate,
    settings: {
      ...base.settings,
      ...(obj.settings && typeof obj.settings === 'object' ? obj.settings : {}),
      nickname:
        obj.settings && typeof obj.settings.nickname === 'string'
          ? obj.settings.nickname.trim().slice(0, 24) || 'Jogador'
          : base.settings.nickname,
    },
    unlockedThemes: Array.isArray(obj.unlockedThemes) ? obj.unlockedThemes.slice(0, 15) : base.unlockedThemes,
    unlockedBacks: Array.isArray(obj.unlockedBacks) ? obj.unlockedBacks.slice(0, 20) : base.unlockedBacks,
    unlockedAvatars: Array.isArray(obj.unlockedAvatars) ? obj.unlockedAvatars.slice(0, 50) : base.unlockedAvatars,
    unlockedReactions: Array.isArray(obj.unlockedReactions) ? obj.unlockedReactions.slice(0, 30) : base.unlockedReactions,
    exclusiveRanks: mergeCreatorExclusiveRanks(
      Array.isArray(obj.exclusiveRanks) ? obj.exclusiveRanks.slice(0, 20) : [],
      creatorAuto
    ),
    activeExclusiveRank: typeof obj.activeExclusiveRank === 'string' ? obj.activeExclusiveRank.slice(0, 48) : null,
    tournamentWins: typeof obj.tournamentWins === 'number' ? Math.max(0, obj.tournamentWins) : 0,
    onlineTournamentWins: typeof obj.onlineTournamentWins === 'number' ? Math.max(0, obj.onlineTournamentWins) : 0,
    shareRewardsClaimed:
      typeof obj.shareRewardsClaimed === 'number'
        ? Math.max(0, Math.min(SHARE_REWARD_MAX_COUNT, Math.floor(obj.shareRewardsClaimed)))
        : 0,
    dailyCheckInStreak:
      typeof obj.dailyCheckInStreak === 'number'
        ? Math.max(0, Math.min(7, Math.floor(obj.dailyCheckInStreak)))
        : existingProfile?.dailyCheckInStreak || 0,
    lastCheckInDate:
      typeof obj.lastCheckInDate === 'string'
        ? obj.lastCheckInDate.slice(0, 16)
        : existingProfile?.lastCheckInDate || null,
    seasonPass: (() => {
      const serverVipGranted =
        authoritativeIsPro ||
        Boolean(existingProfile?.seasonPass?.vipActive) ||
        storeGrants.some((g) => g.email === cleanEmail && g.grantSeasonVip);
      return normalizeSeasonPass(
        {
          ...(obj.seasonPass && typeof obj.seasonPass === 'object' ? obj.seasonPass : {}),
          vipActive: serverVipGranted,
        },
        authoritativeIsPro
      );
    })(),
  };
  const unlocks = computeUnlocksForProfile(merged);
  merged.unlockedThemes = unlocks.unlockedThemes;
  merged.unlockedBacks = unlocks.unlockedBacks;
  merged.unlockedAvatars = unlocks.unlockedAvatars;
  merged.unlockedReactions = unlocks.unlockedReactions;
  if (!unlocks.unlockedThemes.includes(merged.settings.tableTheme)) {
    merged.settings.tableTheme = 'verde_classico';
  }
  if (!unlocks.unlockedBacks.includes(merged.settings.cardBack)) {
    merged.settings.cardBack = 'classico';
  }
  if (!unlocks.unlockedAvatars.includes(merged.settings.avatarId)) {
    merged.settings.avatarId = 'zap_clubs';
  }
  return merged;
}

// --- Real-Time Multiplayer Room & Matchmaking State ---
interface RoomRecord {
  lobby: OnlineLobbyState;
  passwordHash?: string;
  match: MatchState | null;
  sockets: Map<string, WebSocket>;
  spectatorSockets?: Map<string, { name: string; ws: WebSocket }>;
  afkCount: Record<number, number>;
  lastChatAt: Record<string, number>;
  lastActivityAt: number;
  botTimer?: NodeJS.Timeout;
  handTimer?: NodeJS.Timeout;
}

interface QueueEntry {
  playerId: string;
  name: string;
  avatarId: string;
  isCreator: boolean;
  isPro: boolean;
  modality: Modality;
  format: GameFormat;
  joinedAt: number;
  ws: WebSocket;
}

const rooms = new Map<string, RoomRecord>();
const matchmakingQueue: QueueEntry[] = [];
const creatorSockets = new Set<WebSocket>();
const userSocketsByEmail = new Map<string, Set<WebSocket>>();

function escapeHtml(input: string): string {
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildCreatorNotificationPayload(reqItem: ProPendingRequestItem): {
  subject: string;
  text: string;
  html: string;
  mailtoHref: string;
} {
  const reg = reqItem.registrationData;
  const dateStr = new Date(reqItem.requestedAt).toLocaleString('pt-BR');
  const subject = `[Truco Mestre PRO] Pix informado por ${reqItem.nickname} (${reqItem.email})`;
  const text = [
    'Novo pagamento Pix informado para o Truco PRO Vitalício (R$ 14,90 - Chave CPF 384.134.308-28).',
    '',
    'DADOS DO CADASTRO NO APLICATIVO:',
    `- E-mail da conta: ${reqItem.email}`,
    `- Apelido: ${reqItem.nickname}`,
    `- ID do usuário (UID): ${reg?.uid || 'N/D'}`,
    `- Patente: ${reg?.rankTitle || 'Calouro do Boteco'} (${reg?.xp ?? 0} XP)`,
    `- Partidas / Vitórias: ${reg?.gamesPlayed ?? 0} / ${reg?.wins ?? 0}`,
    `- Comprovante / Referência Pix: ${reqItem.receiptRef}`,
    `- Data do envio: ${dateStr}`,
    '',
    'Para liberar imediatamente, abra o Truco Mestre logado com colturato.br@gmail.com > Ajustes > Painel Rápido > Liberação PRO (Pix) e clique em "Tornar PRO Vitalício".',
  ].join('\n');

  const html = `
    <div style="font-family:Arial,sans-serif;background:#121417;color:#f5f5f4;padding:20px;border-radius:12px;">
      <h2 style="color:#fbbf24;margin:0 0 12px;">⚡ Pagamento Pix Informado — Truco PRO Vitalício</h2>
      <p style="margin:0 0 12px;color:#d6d3d1;">Um jogador informou o pagamento de <strong>R$ 14,90</strong> (Chave CPF 384.134.308-28).</p>
      <table style="width:100%;border-collapse:collapse;background:#181b20;border-radius:8px;">
        <tr><td style="padding:8px;color:#a8a29e;">E-mail cadastrado</td><td style="padding:8px;font-weight:bold;">${escapeHtml(reqItem.email)}</td></tr>
        <tr><td style="padding:8px;color:#a8a29e;">Apelido</td><td style="padding:8px;font-weight:bold;">${escapeHtml(reqItem.nickname)}</td></tr>
        <tr><td style="padding:8px;color:#a8a29e;">UID da conta</td><td style="padding:8px;font-family:monospace;">${escapeHtml(reg?.uid || 'N/D')}</td></tr>
        <tr><td style="padding:8px;color:#a8a29e;">Patente / XP</td><td style="padding:8px;">${escapeHtml(reg?.rankTitle || 'Calouro do Boteco')} (${Number(reg?.xp || 0)} XP)</td></tr>
        <tr><td style="padding:8px;color:#a8a29e;">Partidas / Vitórias</td><td style="padding:8px;">${Number(reg?.gamesPlayed || 0)} / ${Number(reg?.wins || 0)}</td></tr>
        <tr><td style="padding:8px;color:#a8a29e;">Comprovante Pix</td><td style="padding:8px;color:#34d399;font-weight:bold;">${escapeHtml(reqItem.receiptRef)}</td></tr>
        <tr><td style="padding:8px;color:#a8a29e;">Data/Hora</td><td style="padding:8px;">${escapeHtml(dateStr)}</td></tr>
      </table>
      <p style="margin:14px 0 0;color:#fcd34d;font-size:13px;">
        Entre no app com <strong>${escapeHtml(CREATOR_EMAIL)}</strong> &rarr; <strong>Ajustes</strong> &rarr; <strong>Liberação PRO (Pix)</strong> e clique em <strong>Tornar PRO Vitalício</strong>.
      </p>
    </div>
  `;

  const mailtoHref = `mailto:${CREATOR_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
  return { subject, text, html, mailtoHref };
}

async function dispatchCreatorEmail(reqItem: ProPendingRequestItem): Promise<{
  emailDispatched: boolean;
  mailtoHref: string;
}> {
  const { subject, text, html, mailtoHref } = buildCreatorNotificationPayload(reqItem);
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  const fromEmail = (process.env.RESEND_FROM_EMAIL || '').trim() || 'Truco Mestre <onboarding@resend.dev>';
  if (!apiKey || apiKey.startsWith('MY_')) {
    return { emailDispatched: false, mailtoHref };
  }
  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [CREATOR_EMAIL],
        reply_to: reqItem.email,
        subject,
        text,
        html,
      }),
    });
    return { emailDispatched: resp.ok, mailtoHref };
  } catch (err) {
    console.error('Falha ao enviar e-mail ao criador:', err);
    return { emailDispatched: false, mailtoHref };
  }
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return rooms.has(code) ? generateRoomCode() : code;
}

function createEmptySeat(seatIndex: number, format: GameFormat): PlayerSeat {
  const team: 0 | 1 = format === '1v1' ? (seatIndex === 0 ? 0 : 1) : seatIndex % 2 === 0 ? 0 : 1;
  return {
    seatIndex,
    team,
    playerId: '',
    name: 'Vaga Livre',
    avatarId: 'zap_clubs',
    isBot: false,
    ready: false,
    connected: false,
    hand: [],
    cardsCount: 0,
  };
}

function sanitizeMatchForPlayer(
  match: MatchState,
  viewerPlayerId: string,
  spectatorsCount = 0
): MatchState {
  const viewerSeat = match.seats.find((s) => s.playerId === viewerPlayerId);
  const viewerTeam = viewerSeat?.team ?? null;

  return {
    ...match,
    spectatorsCount,
    pendingTruco: match.pendingTruco
      ? {
          ...match.pendingTruco,
          partnerProposal:
            viewerTeam === match.pendingTruco.respondingTeam
              ? match.pendingTruco.partnerProposal ?? null
              : null,
        }
      : null,
    seats: match.seats.map((s) => {
      const canSeeHand =
        !match.isMaoDeFerro &&
        (s.playerId === viewerPlayerId ||
          (match.phase === 'mao_especial_decision' &&
            match.maoEspecialTeam !== null &&
            viewerTeam === match.maoEspecialTeam &&
            s.team === match.maoEspecialTeam));
      return {
        ...s,
        hand: canSeeHand ? s.hand : [],
        cardsCount: s.hand.length,
      };
    }),
    bubbles: match.bubbles.filter(
      (b) => b.targetTeamOnly === undefined || b.targetTeamOnly === viewerTeam
    ),
  };
}

function launchTournamentMatchRoom(t: OnlineTournamentState, m: OnlineTournamentMatch) {
  if (!m.slotA || !m.slotB) return;
  if (m.slotA.isBot && m.slotB.isBot) {
    m.status = 'in_progress';
    setTimeout(() => {
      const winner = Math.random() < 0.5 ? m.slotA! : m.slotB!;
      advanceOnlineTournamentWinner(t.tournamentId, m.matchId, winner.playerId, launchTournamentMatchRoom);
    }, 2800);
    return;
  }

  const code = generateRoomCode();
  m.roomCode = code;
  m.status = 'in_progress';

  const rules: MatchRulesConfig = {
    modality: t.modality,
    format: t.format,
    noTruco: false,
    autoMaoDeFerro: true,
    difficulty: 'experiente',
  };

  const seats: PlayerSeat[] = [];
  if (t.format === '1v1') {
    seats.push(
      {
        seatIndex: 0,
        team: 0,
        playerId: m.slotA.playerId,
        name: m.slotA.name,
        avatarId: m.slotA.avatarId,
        isBot: m.slotA.isBot,
        difficulty: 'experiente',
        ready: true,
        connected: true,
        hand: [],
        cardsCount: 3,
      },
      {
        seatIndex: 1,
        team: 1,
        playerId: m.slotB.playerId,
        name: m.slotB.name,
        avatarId: m.slotB.avatarId,
        isBot: m.slotB.isBot,
        difficulty: 'experiente',
        ready: true,
        connected: true,
        hand: [],
        cardsCount: 3,
      }
    );
  } else {
    seats.push(
      {
        seatIndex: 0,
        team: 0,
        playerId: m.slotA.playerId,
        name: m.slotA.name,
        avatarId: m.slotA.avatarId,
        isBot: m.slotA.isBot,
        difficulty: 'experiente',
        ready: true,
        connected: true,
        hand: [],
        cardsCount: 3,
      },
      {
        seatIndex: 1,
        team: 1,
        playerId: m.slotB.playerId,
        name: m.slotB.name,
        avatarId: m.slotB.avatarId,
        isBot: m.slotB.isBot,
        difficulty: 'experiente',
        ready: true,
        connected: true,
        hand: [],
        cardsCount: 3,
      },
      {
        seatIndex: 2,
        team: 0,
        playerId: `tpartner_0_${code}`,
        name: 'Parceiro Bot',
        avatarId: 'boteco_chopp',
        isBot: true,
        difficulty: 'experiente',
        ready: true,
        connected: true,
        hand: [],
        cardsCount: 3,
      },
      {
        seatIndex: 3,
        team: 1,
        playerId: `tpartner_1_${code}`,
        name: 'Parceiro Rival',
        avatarId: 'copas_heart',
        isBot: true,
        difficulty: 'experiente',
        ready: true,
        connected: true,
        hand: [],
        cardsCount: 3,
      }
    );
  }

  const sockets = new Map<string, WebSocket>();

  const lobby: OnlineLobbyState = {
    roomCode: code,
    hostPlayerId: m.slotA.playerId,
    rules,
    seats,
    swapRequest: null,
    started: true,
  };

  const match = createInitialMatch({
    matchId: `otm_${t.tournamentId}_${m.matchId}_${Date.now()}`,
    mode: 'online_tournament',
    rules,
    seats,
  });
  match.tournamentId = t.tournamentId;
  match.tournamentMatchId = m.matchId;
  match.turnDeadlineAt = Date.now() + 60000;

  const room: RoomRecord = {
    lobby,
    match,
    sockets,
    afkCount: {},
    lastChatAt: {},
    lastActivityAt: Date.now(),
  };
  rooms.set(code, room);
  scheduleRoomBotIfNeeded(room);
}

function broadcastRoom(room: RoomRecord) {
  room.lastActivityAt = Date.now();
  const seriesDone =
    !room.match?.series ||
    (room.match.winnerTeam !== null &&
      room.match.series.wins[room.match.winnerTeam] >= room.match.series.targetWins);

  if (
    room.match?.phase === 'match_over' &&
    room.match.winnerTeam !== null &&
    seriesDone &&
    room.match.tournamentId &&
    room.match.tournamentMatchId
  ) {
    const winSeat = room.match.seats.find(
      (s) => s.team === room.match!.winnerTeam && !s.playerId.startsWith('tpartner_')
    );
    if (winSeat) {
      advanceOnlineTournamentWinner(
        room.match.tournamentId,
        room.match.tournamentMatchId,
        winSeat.playerId,
        launchTournamentMatchRoom
      );
    }
  }

  const spectatorsMap = room.spectatorSockets || new Map<string, { name: string; ws: WebSocket }>();
  room.lobby.spectators = Array.from(spectatorsMap.entries()).map(([playerId, info]) => ({
    playerId,
    name: info.name,
  }));
  const specCount = spectatorsMap.size;

  for (const [playerId, ws] of room.sockets.entries()) {
    if (ws.readyState !== WebSocket.OPEN) continue;
    ws.send(
      JSON.stringify({
        type: 'room_update',
        lobby: room.lobby,
        match: room.match ? sanitizeMatchForPlayer(room.match, playerId, specCount) : null,
      })
    );
  }

  for (const [specId, info] of spectatorsMap.entries()) {
    if (info.ws.readyState !== WebSocket.OPEN) continue;
    info.ws.send(
      JSON.stringify({
        type: 'room_update',
        lobby: room.lobby,
        match: room.match ? sanitizeMatchForPlayer(room.match, specId, specCount) : null,
      })
    );
  }
}

function scheduleRoomBotIfNeeded(room: RoomRecord) {
  if (room.botTimer) {
    clearTimeout(room.botTimer);
    room.botTimer = undefined;
  }
  const match = room.match;
  if (!match) return;

  if (match.phase === 'hand_over') {
    if (room.handTimer) clearTimeout(room.handTimer);
    room.handTimer = setTimeout(() => {
      if (!room.match || room.match.phase !== 'hand_over') return;
      room.match = dealNewHandState(room.match);
      broadcastRoom(room);
      scheduleRoomBotIfNeeded(room);
    }, 3000);
    return;
  }

  let actingBotSeat: number | null = null;
  let partnerAdviceSeat: number | null = null;
  if (match.phase === 'playing') {
    if (match.seats[match.turnSeat]?.isBot) actingBotSeat = match.turnSeat;
  } else if (match.phase === 'truco_pending' && match.pendingTruco) {
    const respTeam = match.pendingTruco.respondingTeam;
    const teamHasHuman = match.seats.some(
      (s) => s.team === respTeam && !s.isBot && s.connected
    );
    if (!teamHasHuman) {
      const botResp = match.seats.find((s) => s.team === respTeam && s.isBot);
      if (botResp) actingBotSeat = botResp.seatIndex;
    } else if (!match.pendingTruco.partnerProposal) {
      const botPartner = match.seats.find((s) => s.team === respTeam && s.isBot);
      if (botPartner) partnerAdviceSeat = botPartner.seatIndex;
    }
  } else if (match.phase === 'mao_especial_decision' && match.maoEspecialTeam !== null) {
    const maoTeam = match.maoEspecialTeam;
    const teamHasHuman = match.seats.some(
      (s) => s.team === maoTeam && !s.isBot && s.connected
    );
    if (!teamHasHuman) {
      const botMao = match.seats.find(
        (s) =>
          s.team === maoTeam &&
          s.isBot &&
          match.maoEspecialDecisions[s.seatIndex] === null
      );
      if (botMao) actingBotSeat = botMao.seatIndex;
    }
  }

  if (partnerAdviceSeat !== null) {
    const pIdx = partnerAdviceSeat;
    room.botTimer = setTimeout(() => {
      if (
        !room.match ||
        room.match.phase !== 'truco_pending' ||
        !room.match.pendingTruco ||
        room.match.pendingTruco.partnerProposal
      ) {
        return;
      }
      const partner = room.match.seats[pIdx];
      if (!partner) return;
      const evaluation = evaluateBotPartnerTrucoProposal(room.match, pIdx);
      room.match = {
        ...room.match,
        pendingTruco: {
          ...room.match.pendingTruco,
          partnerProposal: {
            seatIndex: pIdx,
            partnerName: partner.name,
            partnerAvatarId: partner.avatarId,
            decision: evaluation.decision,
            message: evaluation.message,
          },
        },
        bubbles: [
          ...room.match.bubbles.slice(-4),
          {
            id: `ptr_truco_${Date.now()}`,
            seatIndex: pIdx,
            senderName: partner.name,
            text: evaluation.message,
            targetTeamOnly: partner.team,
            timestamp: Date.now(),
          },
        ],
      };
      broadcastRoom(room);
    }, 750);
    return;
  }

  if (actingBotSeat === null) return;
  const seatIdx = actingBotSeat;
  const trickJustFinished =
    match.phase === 'playing' &&
    match.trickCards.length === 0 &&
    (match.lastTrickCards?.length || 0) > 0;
  const botDelay = trickJustFinished ? 2350 : 1550;

  room.botTimer = setTimeout(() => {
    if (!room.match) return;
    const action = decideBotAction(room.match, seatIdx);
    if (!action) return;
    if (action.type === 'play_card') {
      room.match = applyPlayCard(room.match, seatIdx, action.cardId, action.faceDown);
    } else if (action.type === 'call_truco') {
      room.match = applyCallTruco(room.match, seatIdx);
    } else if (action.type === 'respond_truco') {
      room.match = applyRespondTruco(room.match, seatIdx, action.decision);
    } else if (action.type === 'mao_especial') {
      room.match = applyMaoEspecialDecision(room.match, seatIdx, action.decision);
    }
    broadcastRoom(room);
    scheduleRoomBotIfNeeded(room);
  }, botDelay);
}

// AFK & Matchmaking cleanup interval (runs every 1s)
setInterval(() => {
  const now = Date.now();

  // Prune stale matchmaking entries (> 60s or closed socket)
  for (let i = matchmakingQueue.length - 1; i >= 0; i--) {
    const entry = matchmakingQueue[i];
    if (entry.ws.readyState !== WebSocket.OPEN || now - entry.joinedAt > 60000) {
      matchmakingQueue.splice(i, 1);
    }
  }

  // Try matching queued players by modality + format
  const buckets = new Map<string, QueueEntry[]>();
  for (const entry of matchmakingQueue) {
    const key = `${entry.modality}_${entry.format}`;
    const list = buckets.get(key) || [];
    list.push(entry);
    buckets.set(key, list);
  }
  for (const [, list] of buckets.entries()) {
    const needed = list[0]?.format === '1v1' ? 2 : 4;
    if (list.length >= needed) {
      const matched = list.slice(0, needed);
      for (const m of matched) {
        const idx = matchmakingQueue.indexOf(m);
        if (idx !== -1) matchmakingQueue.splice(idx, 1);
      }
      const code = generateRoomCode();
      const format = matched[0].format;
      const modality = matched[0].modality;
      const rules: MatchRulesConfig = {
        modality,
        format,
        noTruco: false,
        autoMaoDeFerro: true,
        difficulty: 'experiente',
      };
      const seats: PlayerSeat[] = matched.map((m, idx) => ({
        seatIndex: idx,
        team: format === '1v1' ? (idx === 0 ? 0 : 1) : idx % 2 === 0 ? 0 : 1,
        playerId: m.playerId,
        name: m.name,
        avatarId: m.avatarId,
        isBot: false,
        isCreator: m.isCreator,
        isPro: m.isPro,
        ready: true,
        connected: true,
        hand: [],
        cardsCount: 3,
      }));
      const sockets = new Map<string, WebSocket>();
      matched.forEach((m) => sockets.set(m.playerId, m.ws));
      const lobby: OnlineLobbyState = {
        roomCode: code,
        hostPlayerId: matched[0].playerId,
        rules,
        seats,
        swapRequest: null,
        started: true,
      };
      const match = createInitialMatch({
        matchId: `online_${code}_${Date.now()}`,
        mode: 'online_matchmaking',
        rules,
        seats,
      });
      const room: RoomRecord = {
        lobby,
        match,
        sockets,
        afkCount: {},
        lastChatAt: {},
        lastActivityAt: Date.now(),
      };
      rooms.set(code, room);
      broadcastRoom(room);
      scheduleRoomBotIfNeeded(room);
    }
  }

  // Prune empty inactive non-tournament rooms (> 10 minutes idle with no active sockets)
  for (const [code, room] of rooms.entries()) {
    const activePlayers = Array.from(room.sockets.values()).filter(
      (s) => s.readyState === WebSocket.OPEN
    ).length;
    const activeSpecs = Array.from(room.spectatorSockets?.values() || []).filter(
      (info) => info.ws.readyState === WebSocket.OPEN
    ).length;
    if (
      activePlayers === 0 &&
      activeSpecs === 0 &&
      room.match?.mode !== 'online_tournament' &&
      now - room.lastActivityAt > 600000
    ) {
      if (room.botTimer) clearTimeout(room.botTimer);
      if (room.handTimer) clearTimeout(room.handTimer);
      rooms.delete(code);
    }
  }

  // Check AFK turn deadlines on active rooms
  for (const room of rooms.values()) {
    const m = room.match;
    if (!m || !m.turnDeadlineAt || now < m.turnDeadlineAt) continue;

    if (m.phase === 'playing') {
      const seat = m.seats[m.turnSeat];
      if (seat && !seat.isBot && seat.hand.length > 0) {
        room.afkCount[seat.seatIndex] = (room.afkCount[seat.seatIndex] || 0) + 1;
        let updated = applyPlayCard(m, seat.seatIndex, seat.hand[0].id, false);
        if (room.afkCount[seat.seatIndex] >= 2) {
          updated = {
            ...updated,
            seats: updated.seats.map((s) =>
              s.seatIndex === seat.seatIndex ? { ...s, isBot: true, name: `${s.name} (Bot AFK)` } : s
            ),
          };
        }
        room.match = updated;
        broadcastRoom(room);
        scheduleRoomBotIfNeeded(room);
      }
    } else if (m.phase === 'truco_pending' && m.pendingTruco) {
      const respSeat = m.seats.find(
        (s) => s.team === m.pendingTruco!.respondingTeam && !s.isBot
      );
      if (respSeat) {
        room.match = applyRespondTruco(m, respSeat.seatIndex, 'fold');
        broadcastRoom(room);
        scheduleRoomBotIfNeeded(room);
      }
    } else if (m.phase === 'mao_especial_decision' && m.maoEspecialTeam !== null) {
      const pendingSeat = m.seats.find(
        (s) => s.team === m.maoEspecialTeam && m.maoEspecialDecisions[s.seatIndex] === null
      );
      if (pendingSeat) {
        room.match = applyMaoEspecialDecision(m, pendingSeat.seatIndex, 'play');
        broadcastRoom(room);
        scheduleRoomBotIfNeeded(room);
      }
    }
  }
}, 1000);

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  // --- Auth & Profile REST Endpoints ---
  app.post('/api/auth/register', (req, res) => {
    const { email, password, nickname, guestProfile } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'E-mail e senha são obrigatórios.' });
    }
    const cleanEmail = email.trim().toLowerCase();
    const emailValid = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
    if (!emailValid || cleanEmail.length > 160) {
      return res.status(400).json({ error: 'Digite um endereço de e-mail válido.' });
    }
    if (password.length < 6 || password.length > 128) {
      return res.status(400).json({ error: 'A senha deve ter pelo menos 6 caracteres.' });
    }
    if (typeof nickname === 'string' && nickname.trim().length > 0 && nickname.trim().length < 2) {
      return res.status(400).json({ error: 'O apelido precisa ter pelo menos 2 caracteres.' });
    }
    if (accountsByEmail.has(cleanEmail)) {
      return res.status(409).json({ error: 'Já existe uma conta cadastrada com este e-mail.' });
    }
    const uid = `usr_${crypto.randomBytes(10).toString('hex')}`;
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password, salt);
    const profile = sanitizeProfilePayload(guestProfile, uid, cleanEmail);
    if (typeof nickname === 'string' && nickname.trim().length >= 2) {
      profile.settings.nickname = nickname.trim().slice(0, 24);
    }
    const account: StoredAccount = {
      uid,
      email: cleanEmail,
      passwordHash,
      salt,
      createdAt: Date.now(),
      profile,
    };
    accountsByEmail.set(cleanEmail, account);
    saveAccounts();
    syncAccountToSocial(account);
    const token = signToken(uid, cleanEmail);
    return res.json({ token, profile });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ error: 'Informe e-mail e senha.' });
    }
    const cleanEmail = email.trim().toLowerCase();
    const account = accountsByEmail.get(cleanEmail);
    if (!account || !verifyPassword(password, account.salt, account.passwordHash)) {
      return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
    }
    account.profile = sanitizeProfilePayload(account.profile, account.uid, account.email, account.profile);
    syncAccountToSocial(account);
    const token = signToken(account.uid, account.email);
    return res.json({ token, profile: account.profile });
  });

  app.post('/api/auth/recover', (req, res) => {
    const { email } = req.body || {};
    if (typeof email !== 'string') {
      return res.status(400).json({ error: 'Informe o e-mail cadastrado.' });
    }
    const cleanEmail = email.trim().toLowerCase();
    const account = accountsByEmail.get(cleanEmail);
    if (!account) {
      return res.json({
        message: 'Se o e-mail existir, um código de recuperação foi gerado.',
      });
    }
    const code = String(Math.floor(100000 + Math.random() * 900000));
    account.resetCode = code;
    account.resetExpiresAt = Date.now() + 1000 * 60 * 15;
    saveAccounts();
    return res.json({
      message: 'Código de recuperação gerado para esta sessão.',
      previewResetCode: code,
    });
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const { email, code, newPassword } = req.body || {};
    if (
      typeof email !== 'string' ||
      typeof code !== 'string' ||
      typeof newPassword !== 'string' ||
      newPassword.length < 6
    ) {
      return res.status(400).json({ error: 'Dados inválidos para redefinição.' });
    }
    const cleanEmail = email.trim().toLowerCase();
    const account = accountsByEmail.get(cleanEmail);
    if (
      !account ||
      !account.resetCode ||
      account.resetCode !== code.trim() ||
      (account.resetExpiresAt || 0) < Date.now()
    ) {
      return res.status(400).json({ error: 'Código inválido ou expirado.' });
    }
    const salt = crypto.randomBytes(16).toString('hex');
    account.salt = salt;
    account.passwordHash = hashPassword(newPassword, salt);
    account.resetCode = undefined;
    account.resetExpiresAt = undefined;
    saveAccounts();
    return res.json({ ok: true });
  });

  app.get('/api/profile', async (req, res) => {
    const verified = await verifyCallerIdentity(req.headers.authorization);
    if (!verified) return res.status(401).json({ error: 'Não autenticado.' });
    const cleanEmail = verified.email.trim().toLowerCase();
    const account = accountsByEmail.get(cleanEmail);
    if (!account) return res.status(404).json({ error: 'Conta não encontrada.' });
    account.profile = sanitizeProfilePayload(account.profile, account.uid, account.email, account.profile);
    return res.json({ profile: account.profile });
  });

  app.put('/api/profile', async (req, res) => {
    const verified = await verifyCallerIdentity(req.headers.authorization);
    if (!verified) return res.status(401).json({ error: 'Não autenticado.' });
    const cleanEmail = verified.email.trim().toLowerCase();
    let account = accountsByEmail.get(cleanEmail);
    if (!account) {
      account = {
        uid: verified.uid,
        email: cleanEmail,
        passwordHash: '',
        salt: '',
        createdAt: Date.now(),
        profile: sanitizeProfilePayload(req.body?.profile, verified.uid, cleanEmail),
      };
      accountsByEmail.set(cleanEmail, account);
    } else {
      account.profile = sanitizeProfilePayload(
        req.body?.profile,
        account.uid,
        account.email,
        account.profile
      );
    }
    saveAccounts();
    syncAccountToSocial(account);
    return res.json({ profile: account.profile });
  });

  // --- Social & Friend Code REST Endpoints (reliable fallback alongside WebSocket) ---
  app.get('/api/social/state', (req, res) => {
    const socialId = typeof req.query?.socialId === 'string' ? req.query.socialId.trim().slice(0, 128) : '';
    if (!socialId) return res.status(400).json({ error: 'Identificador ausente.' });
    ensureSocialUser({
      socialId,
      nickname: typeof req.query?.nickname === 'string' ? req.query.nickname : 'Jogador',
      avatarId: typeof req.query?.avatarId === 'string' ? req.query.avatarId : 'zap_clubs',
      rankTitle: typeof req.query?.rankTitle === 'string' ? req.query.rankTitle : 'Calouro do Boteco',
    });
    return res.json(getSocialStateSnapshot(socialId));
  });

  app.post('/api/social/state', (req, res) => {
    const socialId = typeof req.body?.socialId === 'string' ? req.body.socialId.trim().slice(0, 128) : '';
    if (!socialId) return res.status(400).json({ error: 'Identificador ausente.' });
    ensureSocialUser({
      socialId,
      nickname: typeof req.body?.nickname === 'string' ? req.body.nickname : 'Jogador',
      avatarId: typeof req.body?.avatarId === 'string' ? req.body.avatarId : 'zap_clubs',
      rankTitle: typeof req.body?.rankTitle === 'string' ? req.body.rankTitle : 'Calouro do Boteco',
    });
    return res.json(getSocialStateSnapshot(socialId));
  });

  app.post('/api/social/search', (req, res) => {
    const socialId = typeof req.body?.socialId === 'string' ? req.body.socialId.trim().slice(0, 128) : '';
    const query = typeof req.body?.query === 'string' ? req.body.query : '';
    return res.json({ results: searchSocialUsers(socialId, query) });
  });

  app.post('/api/social/add-by-code', (req, res) => {
    const socialId = typeof req.body?.socialId === 'string' ? req.body.socialId.trim().slice(0, 128) : '';
    const code = typeof req.body?.code === 'string' ? req.body.code : '';
    if (!socialId) return res.status(400).json({ error: 'Identificador ausente.' });
    ensureSocialUser({
      socialId,
      nickname: typeof req.body?.nickname === 'string' ? req.body.nickname : 'Jogador',
      avatarId: typeof req.body?.avatarId === 'string' ? req.body.avatarId : 'zap_clubs',
      rankTitle: typeof req.body?.rankTitle === 'string' ? req.body.rankTitle : 'Calouro do Boteco',
    });
    const result = addFriendByCodeCore(socialId, code);
    const state = getSocialStateSnapshot(socialId);
    if (!result.ok) {
      return res.status(400).json({ error: result.error, state });
    }
    return res.json({ ok: true, message: result.message, target: result.target, state });
  });

  app.post('/api/social/request', (req, res) => {
    const socialId = typeof req.body?.socialId === 'string' ? req.body.socialId.trim().slice(0, 128) : '';
    const targetSocialId =
      typeof req.body?.targetSocialId === 'string' ? req.body.targetSocialId.trim().slice(0, 128) : '';
    if (!socialId || !targetSocialId) {
      return res.status(400).json({ error: 'Dados incompletos.' });
    }
    ensureSocialUser({
      socialId,
      nickname: typeof req.body?.nickname === 'string' ? req.body.nickname : 'Jogador',
      avatarId: typeof req.body?.avatarId === 'string' ? req.body.avatarId : 'zap_clubs',
      rankTitle: typeof req.body?.rankTitle === 'string' ? req.body.rankTitle : 'Calouro do Boteco',
    });
    const result = sendFriendRequestCore(socialId, targetSocialId);
    const state = getSocialStateSnapshot(socialId);
    if (!result.ok) {
      return res.status(400).json({ error: result.error, state });
    }
    return res.json({ ok: true, message: result.message, state });
  });

  app.post('/api/social/respond', (req, res) => {
    const socialId = typeof req.body?.socialId === 'string' ? req.body.socialId.trim().slice(0, 128) : '';
    const requestId = typeof req.body?.requestId === 'string' ? req.body.requestId.trim() : '';
    const accept = Boolean(req.body?.accept);
    if (!socialId || !requestId) {
      return res.status(400).json({ error: 'Dados incompletos.' });
    }
    handleRespondFriendRequest(socialId, requestId, accept);
    return res.json({ ok: true, state: getSocialStateSnapshot(socialId) });
  });

  // Public Leaderboard (non-PII fields only)
  app.get('/api/leaderboard', (_req, res) => {
    const entries: LeaderboardEntry[] = [];
    for (const acc of accountsByEmail.values()) {
      const p = acc.profile;
      const rankTitle = p.activeExclusiveRank || getRankForXp(p.xp).current.title;
      entries.push({
        playerId: acc.uid,
        nickname: p.settings?.nickname || 'Jogador',
        avatarId: p.settings?.avatarId || 'zap_clubs',
        xp: p.xp || 0,
        rankTitle,
        wins: p.stats?.geral?.wins || 0,
        gamesPlayed: p.stats?.geral?.gamesPlayed || 0,
        bestStreak: p.stats?.geral?.bestStreak || 0,
        shutouts: p.stats?.geral?.shutouts || 0,
        tournamentWins: (p.tournamentWins || 0) + (p.onlineTournamentWins || 0),
        isPro: Boolean(p.isPro) || isCreatorEmail(acc.email),
        isCreator: isCreatorEmail(acc.email),
      });
    }
    entries.sort((a, b) => b.xp - a.xp || b.wins - a.wins);
    return res.json({ entries: entries.slice(0, 100) });
  });

  // --- Truco PRO Pix Activation, Email Notification & Direct Creator Release ---
  app.get('/api/pro/status', async (req, res) => {
    const caller = await verifyCallerIdentity(req.headers.authorization);
    if (!caller) return res.status(401).json({ error: 'Não autenticado.' });
    const cleanEmail = caller.email.trim().toLowerCase();
    const creatorAuto = isCreatorEmail(cleanEmail);
    const acc = accountsByEmail.get(cleanEmail);
    const grant = proGrantsByEmail.get(cleanEmail);
    const isPro = creatorAuto || Boolean(grant) || Boolean(acc?.profile.isPro);
    const proActivatedAt =
      acc?.profile.proActivatedAt || grant?.proActivatedAt || (creatorAuto ? Date.now() : null);
    return res.json({
      isPro,
      proActivatedAt,
      isCreator: creatorAuto,
    });
  });

  app.post('/api/pro/request-activation', async (req, res) => {
    const caller = await verifyCallerIdentity(req.headers.authorization);
    if (!caller) return res.status(401).json({ error: 'Faça login com e-mail e senha primeiro.' });
    const cleanEmail = caller.email.trim().toLowerCase();
    const receiptRef =
      typeof req.body?.receiptRef === 'string' ? req.body.receiptRef.trim().slice(0, 80) : '';
    const clientSnap = (req.body?.registrationData && typeof req.body.registrationData === 'object'
      ? req.body.registrationData
      : {}) as Partial<ProRegistrationSnapshot>;
    const acc = accountsByEmail.get(cleanEmail);

    const nickname = (
      acc?.profile.settings.nickname ||
      (typeof clientSnap.nickname === 'string' ? clientSnap.nickname.trim().slice(0, 24) : '') ||
      cleanEmail.split('@')[0]
    ).slice(0, 24);
    const xp = acc ? acc.profile.xp : Math.max(0, Math.min(10000000, Number(clientSnap.xp) || 0));
    const rankTitle = acc ? getRankForXp(acc.profile.xp).current.title : getRankForXp(xp).current.title;
    const gamesPlayed = acc
      ? acc.profile.stats.geral.gamesPlayed
      : Math.max(0, Number(clientSnap.gamesPlayed) || 0);
    const wins = acc ? acc.profile.stats.geral.wins : Math.max(0, Number(clientSnap.wins) || 0);

    const registrationData: ProRegistrationSnapshot = {
      uid: acc?.uid || caller.uid,
      email: cleanEmail,
      nickname,
      xp,
      rankTitle,
      gamesPlayed,
      wins,
      registeredAt: acc?.createdAt || Date.now(),
    };

    const existing = proRequests.find(
      (r) => r.email === cleanEmail && r.status === 'pending'
    );
    let activeReq: ProPendingRequestItem;
    if (existing) {
      existing.receiptRef = receiptRef || existing.receiptRef;
      existing.nickname = nickname;
      existing.requestedAt = Date.now();
      existing.registrationData = registrationData;
      activeReq = existing;
    } else {
      activeReq = {
        id: `pro_req_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        email: cleanEmail,
        nickname,
        receiptRef: receiptRef || 'Comprovante enviado por e-mail/WhatsApp',
        requestedAt: Date.now(),
        status: 'pending',
        registrationData,
      };
      proRequests.unshift(activeReq);
    }

    const { emailDispatched, mailtoHref } = await dispatchCreatorEmail(activeReq);
    activeReq.emailDispatched = emailDispatched;

    if (acc) {
      acc.profile.proPendingReceipt = activeReq.receiptRef;
      saveAccounts();
    }
    saveProRequests();

    // Notify live Creator sessions inside the app immediately
    const wsPayload = JSON.stringify({ type: 'creator_pro_request', request: activeReq });
    for (const cws of creatorSockets) {
      if (cws.readyState === WebSocket.OPEN) {
        cws.send(wsPayload);
      }
    }

    return res.json({
      ok: true,
      emailDispatched,
      mailtoHref,
      request: activeReq,
    });
  });

  app.post('/api/pro/redeem-code', async (req, res) => {
    const caller = await verifyCallerIdentity(req.headers.authorization);
    if (!caller) return res.status(401).json({ error: 'Faça login com e-mail e senha primeiro.' });
    const cleanEmail = caller.email.trim().toLowerCase();
    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!code || !verifyProActivationCode(cleanEmail, code)) {
      return res.status(400).json({ error: 'Código inválido para este e-mail.' });
    }
    const now = Date.now();
    proGrantsByEmail.set(cleanEmail, {
      email: cleanEmail,
      uid: caller.uid,
      proActivatedAt: proGrantsByEmail.get(cleanEmail)?.proActivatedAt || now,
      approvedBy: 'code_redeem',
      code: code.toUpperCase(),
    });
    saveProGrants();

    const acc = accountsByEmail.get(cleanEmail);
    if (acc) {
      acc.profile.isPro = true;
      acc.profile.proActivatedAt = acc.profile.proActivatedAt || now;
      acc.profile.proPendingReceipt = null;
      acc.profile = sanitizeProfilePayload(acc.profile, acc.uid, acc.email, acc.profile);
      saveAccounts();
    }
    proRequests.forEach((r) => {
      if (r.email === cleanEmail) {
        r.status = 'approved';
        r.approvedAt = r.approvedAt || now;
        r.code = code.toUpperCase();
      }
    });
    saveProRequests();
    return res.json({
      ok: true,
      proActivatedAt: acc?.profile.proActivatedAt || now,
      profile: acc?.profile,
    });
  });

  app.get('/api/pro/requests', async (req, res) => {
    const caller = await verifyCallerIdentity(req.headers.authorization);
    if (!caller || !isCreatorEmail(caller.email)) {
      return res.status(403).json({ error: 'Acesso restrito ao criador.' });
    }
    return res.json({ requests: proRequests.slice(0, 50) });
  });

  function grantLifetimeProToEmail(
    targetEmail: string,
    approvedBy: string,
    grantDirect = true
  ): { code: string; grantedDirectly: boolean; proActivatedAt: number } {
    const now = Date.now();
    const code = generateProActivationCode(targetEmail);
    const acc = accountsByEmail.get(targetEmail);
    let grantedDirectly = false;

    if (grantDirect) {
      proGrantsByEmail.set(targetEmail, {
        email: targetEmail,
        uid: acc?.uid,
        nickname: acc?.profile.settings.nickname || targetEmail.split('@')[0],
        proActivatedAt: proGrantsByEmail.get(targetEmail)?.proActivatedAt || now,
        approvedBy,
        code,
      });
      saveProGrants();
      grantedDirectly = true;

      if (acc) {
        acc.profile.isPro = true;
        acc.profile.proActivatedAt = acc.profile.proActivatedAt || now;
        acc.profile.proPendingReceipt = null;
        acc.profile = sanitizeProfilePayload(acc.profile, acc.uid, acc.email, acc.profile);
        saveAccounts();
      }
    }

    let matched = false;
    proRequests.forEach((r) => {
      if (r.email === targetEmail) {
        r.status = 'approved';
        r.approvedAt = now;
        r.code = code;
        matched = true;
      }
    });
    if (!matched) {
      proRequests.unshift({
        id: `pro_req_${now}`,
        email: targetEmail,
        nickname: acc?.profile.settings.nickname || targetEmail.split('@')[0],
        receiptRef: 'Liberado diretamente pelo Criador',
        requestedAt: now,
        approvedAt: now,
        status: 'approved',
        code,
      });
    }
    saveProRequests();

    // Push real-time notification to any active session of this player
    if (grantedDirectly) {
      const targetSockets = userSocketsByEmail.get(targetEmail);
      if (targetSockets) {
        const msg = JSON.stringify({
          type: 'pro_status_changed',
          isPro: true,
          proActivatedAt: now,
        });
        for (const uws of targetSockets) {
          if (uws.readyState === WebSocket.OPEN) {
            uws.send(msg);
          }
        }
      }
    }

    return { code, grantedDirectly, proActivatedAt: now };
  }

  app.post('/api/pro/approve-user', async (req, res) => {
    const caller = await verifyCallerIdentity(req.headers.authorization);
    if (!caller || !isCreatorEmail(caller.email)) {
      return res.status(403).json({ error: 'Acesso restrito ao criador.' });
    }
    const targetEmail =
      typeof req.body?.targetEmail === 'string' ? req.body.targetEmail.trim().toLowerCase() : '';
    if (!targetEmail || !targetEmail.includes('@')) {
      return res.status(400).json({ error: 'Informe um e-mail válido.' });
    }
    const result = grantLifetimeProToEmail(targetEmail, caller.email, true);
    return res.json({ ok: true, ...result });
  });

  app.post('/api/pro/issue-code', async (req, res) => {
    const caller = await verifyCallerIdentity(req.headers.authorization);
    if (!caller || !isCreatorEmail(caller.email)) {
      return res.status(403).json({ error: 'Acesso restrito ao criador.' });
    }
    const targetEmail =
      typeof req.body?.targetEmail === 'string' ? req.body.targetEmail.trim().toLowerCase() : '';
    if (!targetEmail || !targetEmail.includes('@')) {
      return res.status(400).json({ error: 'Informe um e-mail válido.' });
    }
    const grantDirect = req.body?.grantDirect !== false;
    const result = grantLifetimeProToEmail(targetEmail, caller.email, grantDirect);
    return res.json({ ok: true, ...result });
  });

  // --- Store Pix Packages & Season VIP Pass Endpoints ---
  async function dispatchStoreCreatorEmail(reqItem: StorePixRequestItem): Promise<{
    emailDispatched: boolean;
    mailtoHref: string;
  }> {
    const dateStr = new Date(reqItem.requestedAt).toLocaleString('pt-BR');
    const subject = `[Truco Mestre Loja] ${reqItem.packageName} — R$ ${reqItem.priceBrl} (${reqItem.nickname})`;
    const text = [
      `Novo pedido via Pix na Loja do Truco Mestre:`,
      `- Produto: ${reqItem.packageName} (R$ ${reqItem.priceBrl})`,
      `- E-mail da conta: ${reqItem.email}`,
      `- Apelido: ${reqItem.nickname}`,
      `- UID: ${reqItem.uid || 'N/D'}`,
      `- Comprovante Pix: ${reqItem.receiptRef}`,
      `- Data/Hora: ${dateStr}`,
      '',
      `Abra o Truco Mestre logado com ${CREATOR_EMAIL} > Ajustes > Painel Rápido para liberar moedas/Passe VIP.`,
    ].join('\n');
    const mailtoHref = `mailto:${CREATOR_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
    const apiKey = (process.env.RESEND_API_KEY || '').trim();
    const fromEmail = (process.env.RESEND_FROM_EMAIL || '').trim() || 'Truco Mestre <onboarding@resend.dev>';
    if (!apiKey || apiKey.startsWith('MY_')) {
      return { emailDispatched: false, mailtoHref };
    }
    try {
      const resp = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [CREATOR_EMAIL],
          reply_to: reqItem.email,
          subject,
          text,
        }),
      });
      return { emailDispatched: resp.ok, mailtoHref };
    } catch {
      return { emailDispatched: false, mailtoHref };
    }
  }

  function generateStoreGrantCode(): string {
    const rand = crypto.randomBytes(5).toString('hex').toUpperCase();
    return `PK-${rand.slice(0, 5)}-${rand.slice(5, 10)}`;
  }

  app.post('/api/store/request-pix', async (req, res) => {
    const caller = await verifyCallerIdentity(req.headers.authorization);
    if (!caller) return res.status(401).json({ error: 'Faça login com e-mail e senha primeiro.' });
    const cleanEmail = caller.email.trim().toLowerCase();
    const packageId = String(req.body?.packageId || '') as StorePackageId;
    const pkg = STORE_PIX_PACKAGES[packageId];
    if (!pkg) return res.status(400).json({ error: 'Pacote inválido.' });

    const receiptRef =
      typeof req.body?.receiptRef === 'string' ? req.body.receiptRef.trim().slice(0, 80) : '';
    const clientNickname =
      typeof req.body?.nickname === 'string' ? req.body.nickname.trim().slice(0, 24) : '';
    const acc = accountsByEmail.get(cleanEmail);
    const nickname = acc?.profile.settings.nickname || clientNickname || cleanEmail.split('@')[0];

    const reqItem: StorePixRequestItem = {
      id: `st_req_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
      packageId: pkg.id,
      packageName: pkg.name,
      priceBrl: pkg.priceBrl,
      coinsAmount: pkg.coinsAmount,
      grantSeasonVip: pkg.kind === 'season_vip',
      email: cleanEmail,
      uid: acc?.uid || caller.uid,
      nickname,
      receiptRef: receiptRef || 'Comprovante enviado via Pix',
      requestedAt: Date.now(),
      status: 'pending',
    };

    const { emailDispatched, mailtoHref } = await dispatchStoreCreatorEmail(reqItem);
    reqItem.emailDispatched = emailDispatched;
    storeRequests.unshift(reqItem);
    saveStoreRequests();

    const wsPayload = JSON.stringify({ type: 'creator_store_request', request: reqItem });
    for (const cws of creatorSockets) {
      if (cws.readyState === WebSocket.OPEN) {
        cws.send(wsPayload);
      }
    }

    return res.json({
      ok: true,
      emailDispatched,
      mailtoHref,
      request: reqItem,
    });
  });

  app.get('/api/store/requests', async (req, res) => {
    const caller = await verifyCallerIdentity(req.headers.authorization);
    if (!caller || !isCreatorEmail(caller.email)) {
      return res.status(403).json({ error: 'Acesso restrito ao criador.' });
    }
    return res.json({ requests: storeRequests.slice(0, 60) });
  });

  app.post('/api/store/approve-request', async (req, res) => {
    const caller = await verifyCallerIdentity(req.headers.authorization);
    if (!caller || !isCreatorEmail(caller.email)) {
      return res.status(403).json({ error: 'Acesso restrito ao criador.' });
    }
    const requestId = typeof req.body?.requestId === 'string' ? req.body.requestId.trim() : '';
    const now = Date.now();
    let reqItem = requestId ? storeRequests.find((r) => r.id === requestId) : undefined;

    if (reqItem && reqItem.status === 'approved') {
      return res.json({
        ok: true,
        alreadyApproved: true,
        code: reqItem.code,
        request: reqItem,
      });
    }

    if (!reqItem) {
      const targetEmail =
        typeof req.body?.targetEmail === 'string' ? req.body.targetEmail.trim().toLowerCase() : '';
      const packageId = String(req.body?.packageId || '') as StorePackageId;
      const pkg = STORE_PIX_PACKAGES[packageId];
      if (!targetEmail || !targetEmail.includes('@') || !pkg) {
        return res.status(400).json({ error: 'Informe e-mail válido e pacote.' });
      }
      const acc = accountsByEmail.get(targetEmail);
      reqItem = {
        id: `st_dir_${now}_${crypto.randomBytes(2).toString('hex')}`,
        packageId: pkg.id,
        packageName: pkg.name,
        priceBrl: pkg.priceBrl,
        coinsAmount: pkg.coinsAmount,
        grantSeasonVip: pkg.kind === 'season_vip',
        email: targetEmail,
        uid: acc?.uid,
        nickname: acc?.profile.settings.nickname || targetEmail.split('@')[0],
        receiptRef: 'Liberado diretamente pelo Criador',
        requestedAt: now,
        status: 'pending',
      };
      storeRequests.unshift(reqItem);
    }

    const code = generateStoreGrantCode();
    reqItem.status = 'approved';
    reqItem.approvedAt = now;
    reqItem.code = code;
    saveStoreRequests();

    const grantRecord: StoreGrantRecord = {
      id: `sg_${reqItem.id}`,
      email: reqItem.email,
      packageId: reqItem.packageId,
      packageName: reqItem.packageName,
      coinsAmount: reqItem.coinsAmount,
      grantSeasonVip: reqItem.grantSeasonVip,
      code,
      approvedAt: now,
    };
    storeGrants.push(grantRecord);
    saveStoreGrants();

    // Notify live buyer session immediately so client calls /api/store/sync
    const targetSockets = userSocketsByEmail.get(reqItem.email);
    if (targetSockets) {
      const msg = JSON.stringify({
        type: 'store_grant_available',
        packageName: reqItem.packageName,
        coinsAmount: reqItem.coinsAmount,
        grantSeasonVip: reqItem.grantSeasonVip,
      });
      for (const uws of targetSockets) {
        if (uws.readyState === WebSocket.OPEN) {
          uws.send(msg);
        }
      }
    }

    return res.json({
      ok: true,
      code,
      request: reqItem,
    });
  });

  app.post('/api/store/sync', async (req, res) => {
    const caller = await verifyCallerIdentity(req.headers.authorization);
    if (!caller) return res.status(401).json({ error: 'Não autenticado.' });
    const cleanEmail = caller.email.trim().toLowerCase();
    const now = Date.now();
    const pending = storeGrants.filter((g) => g.email === cleanEmail && !g.claimedAt);
    let grantedCoins = 0;
    let grantedSeasonVip = false;
    const packageNames: string[] = [];

    for (const g of pending) {
      g.claimedAt = now;
      grantedCoins += g.coinsAmount;
      if (g.grantSeasonVip) grantedSeasonVip = true;
      packageNames.push(g.packageName);
    }

    if (pending.length > 0) {
      saveStoreGrants();
      const acc = accountsByEmail.get(cleanEmail);
      if (acc) {
        acc.profile.coins = Math.min(10000000, (acc.profile.coins || 0) + grantedCoins);
        if (grantedSeasonVip) {
          acc.profile.seasonPass = normalizeSeasonPass(
            { ...(acc.profile.seasonPass || {}), vipActive: true },
            Boolean(acc.profile.isPro) || isCreatorEmail(acc.email)
          );
        }
        saveAccounts();
      }
    }

    const hasAnyVip =
      grantedSeasonVip ||
      isCreatorEmail(cleanEmail) ||
      Boolean(proGrantsByEmail.get(cleanEmail)) ||
      storeGrants.some((g) => g.email === cleanEmail && g.grantSeasonVip);

    return res.json({
      ok: true,
      grantedCoins,
      grantedSeasonVip: hasAnyVip,
      packageNames,
    });
  });

  app.post('/api/store/redeem-code', async (req, res) => {
    const caller = await verifyCallerIdentity(req.headers.authorization);
    if (!caller) return res.status(401).json({ error: 'Faça login com e-mail e senha primeiro.' });
    const cleanEmail = caller.email.trim().toLowerCase();
    const code = typeof req.body?.code === 'string' ? req.body.code.trim().toUpperCase() : '';
    if (!code) return res.status(400).json({ error: 'Informe o código de liberação.' });

    const grant = storeGrants.find((g) => g.email === cleanEmail && g.code === code);
    if (!grant) {
      return res.status(400).json({ error: 'Código inválido ou não vinculado a este e-mail.' });
    }
    if (grant.claimedAt) {
      return res.status(400).json({ error: 'Este código já foi resgatado na sua conta.' });
    }

    grant.claimedAt = Date.now();
    saveStoreGrants();

    const acc = accountsByEmail.get(cleanEmail);
    if (acc) {
      acc.profile.coins = Math.min(10000000, (acc.profile.coins || 0) + grant.coinsAmount);
      if (grant.grantSeasonVip) {
        acc.profile.seasonPass = normalizeSeasonPass(
          { ...(acc.profile.seasonPass || {}), vipActive: true },
          Boolean(acc.profile.isPro) || isCreatorEmail(acc.email)
        );
      }
      saveAccounts();
    }

    return res.json({
      ok: true,
      grantedCoins: grant.coinsAmount,
      grantedSeasonVip: grant.grantSeasonVip,
      packageName: grant.packageName,
    });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });
  server.on('upgrade', (request, socket, head) => {
    const pathname = new URL(
      request.url || '/',
      `http://${request.headers.host || 'localhost'}`
    ).pathname;
    if (pathname === '/ws') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  wss.on('connection', (ws) => {
    let attachedPlayerId = '';
    let attachedRoomCode = '';
    let attachedSocialId = '';
    let verifiedEmail = '';

    ws.on('message', async (rawMsg) => {
      try {
        const msg = JSON.parse(String(rawMsg));
        if (!msg || typeof msg.type !== 'string') return;

        // --- Social & Chat Events ---
        if (msg.type === 'register_social') {
          const nextSocialId = String(msg.socialId || '').trim().slice(0, 128);
          if (attachedSocialId && attachedSocialId !== nextSocialId) {
            markSocialOffline(attachedSocialId);
          }
          attachedSocialId = nextSocialId;
          registerSocialPresence(ws, {
            socialId: attachedSocialId,
            nickname: String(msg.nickname || 'Jogador'),
            avatarId: String(msg.avatarId || 'zap_clubs'),
            rankTitle: String(msg.rankTitle || 'Calouro do Boteco'),
          });
          if (typeof msg.authToken === 'string' && msg.authToken.trim()) {
            const identity = await verifyCallerIdentity(`Bearer ${msg.authToken.trim()}`);
            if (identity) {
              verifiedEmail = identity.email.trim().toLowerCase();
              let set = userSocketsByEmail.get(verifiedEmail);
              if (!set) {
                set = new Set();
                userSocketsByEmail.set(verifiedEmail, set);
              }
              set.add(ws);
              if (isCreatorEmail(verifiedEmail)) {
                creatorSockets.add(ws);
              }
            }
          }
          broadcastTournamentsList(ws);
          return;
        }
        const getActorSocialId = (): string => {
          if (attachedSocialId) return attachedSocialId;
          const fallbackId = String(msg.socialId || '').trim().slice(0, 128);
          if (fallbackId) {
            attachedSocialId = fallbackId;
            onlineSocketsBySocialId.set(fallbackId, ws);
            ensureSocialUser({
              socialId: fallbackId,
              nickname: String(msg.nickname || 'Jogador'),
              avatarId: String(msg.avatarId || 'zap_clubs'),
              rankTitle: String(msg.rankTitle || 'Calouro do Boteco'),
              online: true,
            });
          }
          return attachedSocialId;
        };
        if (msg.type === 'search_users') {
          handleSearchUsers(ws, getActorSocialId(), String(msg.query || ''));
          return;
        }
        if (msg.type === 'send_friend_request') {
          handleSendFriendRequest(ws, getActorSocialId(), String(msg.targetSocialId || ''));
          return;
        }
        if (msg.type === 'add_friend_by_code') {
          handleAddFriendByCode(ws, getActorSocialId(), String(msg.code || ''));
          return;
        }
        if (msg.type === 'respond_friend_request') {
          handleRespondFriendRequest(getActorSocialId(), String(msg.requestId || ''), Boolean(msg.accept));
          return;
        }
        if (msg.type === 'dismiss_notification') {
          handleDismissNotification(getActorSocialId(), String(msg.notificationId || ''));
          return;
        }
        if (msg.type === 'block_user') {
          handleBlockUser(getActorSocialId(), String(msg.targetId || ''));
          return;
        }
        if (msg.type === 'unblock_user') {
          handleUnblockUser(getActorSocialId(), String(msg.targetId || ''));
          return;
        }
        if (msg.type === 'invite_friend_to_room') {
          handleInviteFriendToRoom(getActorSocialId(), String(msg.friendId || ''), String(msg.roomCode || ''));
          return;
        }
        if (msg.type === 'get_chat_history') {
          handleGetChatHistory(ws, getActorSocialId(), String(msg.friendId || ''));
          return;
        }
        if (msg.type === 'send_chat_message') {
          handleSendChatMessage(ws, getActorSocialId(), {
            recipientId: String(msg.recipientId || ''),
            kind: msg.kind,
            text: msg.text,
            mediaDataUrl: msg.mediaDataUrl,
            audioDurationSec: msg.audioDurationSec,
          });
          return;
        }
        if (msg.type === 'edit_chat_message') {
          handleEditChatMessage(
            getActorSocialId(),
            String(msg.recipientId || ''),
            String(msg.messageId || ''),
            String(msg.text || '')
          );
          return;
        }
        if (msg.type === 'delete_chat_message') {
          handleDeleteChatMessage(
            getActorSocialId(),
            String(msg.recipientId || ''),
            String(msg.messageId || '')
          );
          return;
        }

        // --- Online Tournament Events ---
        if (msg.type === 'list_online_tournaments') {
          broadcastTournamentsList(ws);
          return;
        }
        if (msg.type === 'create_online_tournament') {
          const pId = String(msg.playerId || attachedSocialId || '');
          if (!pId) return;
          createOnlineTournament({
            hostPlayerId: pId,
            hostName: String(msg.name || 'Anfitrião'),
            hostAvatar: String(msg.avatarId || 'zap_clubs'),
            title: String(msg.title || ''),
            modality: msg.modality === 'mineiro' ? 'mineiro' : 'paulista',
            format: msg.format === '2v2' ? '2v2' : '1v1',
          });
          return;
        }
        if (msg.type === 'join_online_tournament') {
          const pId = String(msg.playerId || attachedSocialId || '');
          if (!pId) return;
          joinOnlineTournament(String(msg.tournamentId || ''), {
            playerId: pId,
            name: String(msg.name || 'Jogador').slice(0, 24),
            avatarId: String(msg.avatarId || 'zap_clubs'),
            isBot: false,
            eliminated: false,
          });
          return;
        }
        if (msg.type === 'start_online_tournament') {
          const pId = String(msg.playerId || attachedSocialId || '');
          populateAndStartOnlineTournament(
            String(msg.tournamentId || ''),
            pId,
            launchTournamentMatchRoom
          );
          return;
        }

        if (msg.type === 'join_queue') {
          const { playerId, name, avatarId, isCreator, isPro, modality, format } = msg;
          if (typeof playerId !== 'string' || !playerId) return;
          attachedPlayerId = playerId;
          // Remove previous queue entries for this player
          for (let i = matchmakingQueue.length - 1; i >= 0; i--) {
            if (matchmakingQueue[i].playerId === playerId) matchmakingQueue.splice(i, 1);
          }
          matchmakingQueue.push({
            playerId,
            name: typeof name === 'string' ? name.slice(0, 24) : 'Jogador',
            avatarId: typeof avatarId === 'string' ? avatarId : 'zap_clubs',
            isCreator: Boolean(isCreator),
            isPro: Boolean(isPro),
            modality: modality === 'mineiro' ? 'mineiro' : 'paulista',
            format: format === '2v2' ? '2v2' : '1v1',
            joinedAt: Date.now(),
            ws,
          });
          ws.send(JSON.stringify({ type: 'queue_status', status: 'waiting' }));
          return;
        }

        if (msg.type === 'leave_queue') {
          for (let i = matchmakingQueue.length - 1; i >= 0; i--) {
            if (matchmakingQueue[i].playerId === msg.playerId) matchmakingQueue.splice(i, 1);
          }
          ws.send(JSON.stringify({ type: 'queue_status', status: 'cancelled' }));
          return;
        }

        if (msg.type === 'create_room') {
          const { playerId, name, avatarId, isCreator, isPro, rules, roomName, password } = msg;
          if (typeof playerId !== 'string' || !playerId) return;
          attachedPlayerId = playerId;
          const code = generateRoomCode();
          attachedRoomCode = code;
          const safeRules: MatchRulesConfig = {
            modality: rules?.modality === 'mineiro' ? 'mineiro' : 'paulista',
            format: rules?.format === '2v2' ? '2v2' : '1v1',
            noTruco: Boolean(rules?.noTruco),
            autoMaoDeFerro: rules?.autoMaoDeFerro !== false,
            difficulty: rules?.difficulty || 'experiente',
            seriesMode: rules?.seriesMode === 'best_of_3' ? 'best_of_3' : 'single',
          };
          const total = getTotalSeats(safeRules.format);
          const seats: PlayerSeat[] = [];
          for (let i = 0; i < total; i++) {
            seats.push(createEmptySeat(i, safeRules.format));
          }
          seats[0] = {
            ...seats[0],
            playerId,
            name: typeof name === 'string' ? name.slice(0, 24) : 'Anfitrião',
            avatarId: typeof avatarId === 'string' ? avatarId : 'zap_clubs',
            isCreator: Boolean(isCreator),
            isPro: Boolean(isPro),
            ready: false,
            connected: true,
          };
          const cleanRoomName =
            typeof roomName === 'string' && roomName.trim()
              ? roomName.trim().slice(0, 32)
              : undefined;
          const cleanPassword =
            typeof password === 'string' && password.trim() ? password.trim().slice(0, 24) : '';
          const room: RoomRecord = {
            lobby: {
              roomCode: code,
              roomName: cleanRoomName,
              hasPassword: Boolean(cleanPassword),
              hostPlayerId: playerId,
              rules: safeRules,
              seats,
              swapRequest: null,
              started: false,
              lobbyBubbles: [],
            },
            passwordHash: cleanPassword ? hashRoomPassword(cleanPassword) : undefined,
            match: null,
            sockets: new Map([[playerId, ws]]),
            afkCount: {},
            lastChatAt: {},
            lastActivityAt: Date.now(),
          };
          rooms.set(code, room);
          broadcastRoom(room);
          return;
        }

        if (msg.type === 'join_room') {
          const { roomCode, playerId, name, avatarId, isCreator, isPro, password, spectator } = msg;
          const cleanCode = String(roomCode || '').trim().toUpperCase();
          const room = rooms.get(cleanCode);
          if (!room) {
            const friendMatch = findUserByFriendCode(cleanCode);
            ws.send(
              JSON.stringify({
                type: 'error',
                message: friendMatch
                  ? `Esse código (${friendMatch.friendCode}) é um Código de Amizade! Vá na aba Amigos para adicionar ${friendMatch.nickname}.`
                  : 'Sala não encontrada ou encerrada.',
              })
            );
            return;
          }
          const incomingId = String(playerId || '');
          const existingSeat = room.lobby.seats.find((s) => s.playerId === incomingId);

          if (!existingSeat && room.passwordHash) {
            const supplied = typeof password === 'string' ? password.trim() : '';
            if (!supplied) {
              ws.send(
                JSON.stringify({
                  type: 'room_password_required',
                  roomCode: cleanCode,
                  roomName: room.lobby.roomName || `Sala ${cleanCode}`,
                })
              );
              return;
            }
            if (hashRoomPassword(supplied) !== room.passwordHash) {
              ws.send(JSON.stringify({ type: 'error', message: 'Senha da sala incorreta.' }));
              return;
            }
          }

          attachedPlayerId = incomingId;
          attachedRoomCode = cleanCode;

          // Reconnect existing seat by playerId
          if (existingSeat) {
            room.sockets.set(attachedPlayerId, ws);
            room.spectatorSockets?.delete(attachedPlayerId);
            existingSeat.connected = true;
            if (isCreator) existingSeat.isCreator = true;
            if (isPro) existingSeat.isPro = true;
            if (room.match) {
              const ms = room.match.seats.find((s) => s.playerId === attachedPlayerId);
              if (ms) {
                ms.connected = true;
                ms.isBot = false;
                ms.name = existingSeat.name;
                room.afkCount[ms.seatIndex] = 0;
                if (isCreator) ms.isCreator = true;
                if (isPro) ms.isPro = true;
              }
              if (room.match.mode === 'online_tournament' && room.match.phase !== 'match_over') {
                room.match.turnDeadlineAt = Date.now() + 30000;
              }
              scheduleRoomBotIfNeeded(room);
            }
            broadcastRoom(room);
            return;
          }

          // Join as spectator if requested or if match already started
          if (room.lobby.started || Boolean(spectator)) {
            if (!room.spectatorSockets) room.spectatorSockets = new Map();
            const safeName = typeof name === 'string' && name.trim() ? name.trim().slice(0, 24) : 'Espectador';
            room.spectatorSockets.set(attachedPlayerId, { name: safeName, ws });
            broadcastRoom(room);
            return;
          }

          const openSeat = room.lobby.seats.find((s) => !s.playerId && !s.isBot);
          if (!openSeat) {
            // Room full in lobby -> allow spectating
            if (!room.spectatorSockets) room.spectatorSockets = new Map();
            const safeName = typeof name === 'string' && name.trim() ? name.trim().slice(0, 24) : 'Espectador';
            room.spectatorSockets.set(attachedPlayerId, { name: safeName, ws });
            broadcastRoom(room);
            return;
          }
          room.sockets.set(attachedPlayerId, ws);
          openSeat.playerId = attachedPlayerId;
          openSeat.name = typeof name === 'string' ? name.slice(0, 24) : 'Convidado';
          openSeat.avatarId = typeof avatarId === 'string' ? avatarId : 'zap_clubs';
          openSeat.isCreator = Boolean(isCreator);
          openSeat.isPro = Boolean(isPro);
          openSeat.connected = true;
          openSeat.ready = false;
          broadcastRoom(room);
          return;
        }

        if (msg.type === 'leave_room') {
          const code = attachedRoomCode || String(msg.roomCode || '').toUpperCase();
          const leavingRoom = rooms.get(code);
          if (leavingRoom && attachedPlayerId) {
            leavingRoom.sockets.delete(attachedPlayerId);
            leavingRoom.spectatorSockets?.delete(attachedPlayerId);
            const seat = leavingRoom.lobby.seats.find((s) => s.playerId === attachedPlayerId);
            if (!leavingRoom.lobby.started && seat) {
              leavingRoom.lobby.seats[seat.seatIndex] = createEmptySeat(
                seat.seatIndex,
                leavingRoom.lobby.rules.format
              );
              if (
                leavingRoom.lobby.swapRequest &&
                (leavingRoom.lobby.swapRequest.fromSeat === seat.seatIndex ||
                  leavingRoom.lobby.swapRequest.toSeat === seat.seatIndex)
              ) {
                leavingRoom.lobby.swapRequest = null;
              }
              if (leavingRoom.lobby.hostPlayerId === attachedPlayerId) {
                const nextHost = leavingRoom.lobby.seats.find((s) => s.playerId && !s.isBot);
                if (nextHost) {
                  leavingRoom.lobby.hostPlayerId = nextHost.playerId;
                } else {
                  if (leavingRoom.botTimer) clearTimeout(leavingRoom.botTimer);
                  if (leavingRoom.handTimer) clearTimeout(leavingRoom.handTimer);
                  rooms.delete(code);
                  attachedRoomCode = '';
                  return;
                }
              }
            } else {
              if (seat) seat.connected = false;
              if (leavingRoom.match) {
                const ms = leavingRoom.match.seats.find((s) => s.playerId === attachedPlayerId);
                if (ms) ms.connected = false;
              }
            }
            broadcastRoom(leavingRoom);
          }
          attachedRoomCode = '';
          return;
        }

        const room = rooms.get(attachedRoomCode || String(msg.roomCode || '').toUpperCase());
        if (!room) return;

        if (msg.type === 'toggle_ready') {
          const seat = room.lobby.seats.find((s) => s.playerId === attachedPlayerId);
          if (seat) {
            seat.ready = !seat.ready;
            broadcastRoom(room);
          }
          return;
        }

        if (msg.type === 'add_bot' && room.lobby.hostPlayerId === attachedPlayerId) {
          const openSeat = room.lobby.seats.find((s) => !s.playerId && !s.isBot);
          if (openSeat) {
            const botNames = ['Zé da Vila', 'Chico Zap', 'Dona Lúcia', 'Tonho Mineiro'];
            openSeat.playerId = `bot_${openSeat.seatIndex}_${Date.now()}`;
            openSeat.name = botNames[openSeat.seatIndex % botNames.length];
            openSeat.avatarId = 'boteco_chopp';
            openSeat.isBot = true;
            openSeat.difficulty = room.lobby.rules.difficulty;
            openSeat.ready = true;
            openSeat.connected = true;
            broadcastRoom(room);
          }
          return;
        }

        if (msg.type === 'sit_empty_seat' && !room.lobby.started) {
          const targetIdx = Number(msg.targetSeat);
          const targetSeat = room.lobby.seats[targetIdx];
          const currentSeat = room.lobby.seats.find((s) => s.playerId === attachedPlayerId);
          if (currentSeat && targetSeat && !targetSeat.playerId && !targetSeat.isBot) {
            room.lobby.seats[targetIdx] = {
              ...currentSeat,
              seatIndex: targetIdx,
              team: targetSeat.team,
            };
            room.lobby.seats[currentSeat.seatIndex] = createEmptySeat(
              currentSeat.seatIndex,
              room.lobby.rules.format
            );
            broadcastRoom(room);
          }
          return;
        }

        if (msg.type === 'request_swap' && !room.lobby.started) {
          const targetIdx = Number(msg.targetSeat);
          const currentSeat = room.lobby.seats.find((s) => s.playerId === attachedPlayerId);
          const targetSeat = room.lobby.seats[targetIdx];
          if (currentSeat && targetSeat && targetSeat.playerId) {
            if (targetSeat.isBot) {
              // Bots accept seat swaps immediately
              room.lobby.seats[targetIdx] = { ...currentSeat, seatIndex: targetIdx, team: targetSeat.team };
              room.lobby.seats[currentSeat.seatIndex] = {
                ...targetSeat,
                seatIndex: currentSeat.seatIndex,
                team: currentSeat.team,
              };
            } else {
              room.lobby.swapRequest = {
                fromSeat: currentSeat.seatIndex,
                toSeat: targetIdx,
                fromName: currentSeat.name,
              };
            }
            broadcastRoom(room);
          }
          return;
        }

        if (msg.type === 'respond_swap' && room.lobby.swapRequest) {
          const reqSwap = room.lobby.swapRequest;
          const targetSeat = room.lobby.seats[reqSwap.toSeat];
          if (targetSeat?.playerId === attachedPlayerId) {
            if (msg.accept) {
              const fromSeat = room.lobby.seats[reqSwap.fromSeat];
              room.lobby.seats[reqSwap.toSeat] = {
                ...fromSeat,
                seatIndex: reqSwap.toSeat,
                team: targetSeat.team,
              };
              room.lobby.seats[reqSwap.fromSeat] = {
                ...targetSeat,
                seatIndex: reqSwap.fromSeat,
                team: fromSeat.team,
              };
            }
            room.lobby.swapRequest = null;
            broadcastRoom(room);
          }
          return;
        }

        if (msg.type === 'start_room_match' && room.lobby.hostPlayerId === attachedPlayerId) {
          // Fill any remaining open seats with bots automatically so match can start cleanly
          const botNames = ['Zé da Vila', 'Chico Zap', 'Dona Lúcia', 'Tonho Mineiro'];
          room.lobby.seats = room.lobby.seats.map((s) =>
            s.playerId
              ? s
              : {
                  ...s,
                  playerId: `bot_${s.seatIndex}_${Date.now()}`,
                  name: botNames[s.seatIndex % botNames.length],
                  avatarId: 'boteco_chopp',
                  isBot: true,
                  difficulty: room.lobby.rules.difficulty,
                  ready: true,
                  connected: true,
                }
          );
          room.lobby.started = true;
          room.match = createInitialMatch({
            matchId: `room_${room.lobby.roomCode}_${Date.now()}`,
            mode: 'online_room',
            rules: room.lobby.rules,
            seats: room.lobby.seats,
          });
          broadcastRoom(room);
          scheduleRoomBotIfNeeded(room);
          return;
        }

        if (
          msg.type === 'rematch' &&
          room.match?.phase === 'match_over' &&
          room.match.mode !== 'online_tournament'
        ) {
          const actorSeat = room.match.seats.find((s) => s.playerId === attachedPlayerId);
          if (!actorSeat) return;
          room.match = createInitialMatch({
            matchId: `room_${room.lobby.roomCode}_${Date.now()}`,
            mode: room.match.mode,
            rules: room.lobby.rules,
            seats: room.lobby.seats,
          });
          broadcastRoom(room);
          scheduleRoomBotIfNeeded(room);
          return;
        }

        if (msg.type === 'next_series_game' && room.match?.phase === 'match_over' && room.match.series) {
          const actorSeat = room.match.seats.find((s) => s.playerId === attachedPlayerId);
          if (!actorSeat) return;
          const seriesOver =
            room.match.winnerTeam !== null &&
            room.match.series.wins[room.match.winnerTeam] >= room.match.series.targetWins;
          if (!seriesOver) {
            room.match = advanceSeriesNextGame(room.match);
            broadcastRoom(room);
            scheduleRoomBotIfNeeded(room);
          }
          return;
        }

        if (msg.type === 'lobby_phrase') {
          const seat = room.lobby.seats.find((s) => s.playerId === attachedPlayerId);
          if (!seat) return;
          const lastAt = room.lastChatAt[`lobby_${attachedPlayerId}`] || 0;
          if (Date.now() - lastAt < 2000) return;
          room.lastChatAt[`lobby_${attachedPlayerId}`] = Date.now();
          const text = String(msg.text || '').trim().slice(0, 60);
          if (!text) return;
          room.lobby.lobbyBubbles = [
            ...(room.lobby.lobbyBubbles || []).slice(-5),
            {
              id: `lb_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              senderName: seat.name,
              text,
              isPro: Boolean(seat.isPro || seat.isCreator),
              timestamp: Date.now(),
            },
          ];
          broadcastRoom(room);
          return;
        }

        // In-match actions
        if (!room.match) return;
        const actorSeat = room.match.seats.find((s) => s.playerId === attachedPlayerId);
        if (!actorSeat) return;

        if (msg.type === 'play_card') {
          room.afkCount[actorSeat.seatIndex] = 0;
          room.match = applyPlayCard(
            room.match,
            actorSeat.seatIndex,
            String(msg.cardId),
            Boolean(msg.faceDown)
          );
          broadcastRoom(room);
          scheduleRoomBotIfNeeded(room);
          return;
        }

        if (msg.type === 'call_truco') {
          room.afkCount[actorSeat.seatIndex] = 0;
          room.match = applyCallTruco(room.match, actorSeat.seatIndex);
          if (room.match.lastImpact && (actorSeat.isPro || actorSeat.isCreator)) {
            room.match.lastImpact.isProEffect = true;
          }
          broadcastRoom(room);
          scheduleRoomBotIfNeeded(room);
          return;
        }

        if (msg.type === 'respond_truco') {
          room.afkCount[actorSeat.seatIndex] = 0;
          const d = msg.decision;
          if (d === 'accept' || d === 'fold' || d === 'raise') {
            room.match = applyRespondTruco(room.match, actorSeat.seatIndex, d);
            if (d === 'raise' && room.match.lastImpact && (actorSeat.isPro || actorSeat.isCreator)) {
              room.match.lastImpact.isProEffect = true;
            }
            broadcastRoom(room);
            scheduleRoomBotIfNeeded(room);
          }
          return;
        }

        if (msg.type === 'mao_especial') {
          const d = msg.decision;
          if (d === 'play' || d === 'fold') {
            room.match = applyMaoEspecialDecision(room.match, actorSeat.seatIndex, d);
            if (d === 'play' && room.match.phase === 'mao_especial_decision') {
              const botPartner = room.match.seats.find(
                (s) =>
                  s.team === actorSeat.team &&
                  s.isBot &&
                  room.match!.maoEspecialDecisions[s.seatIndex] === null
              );
              if (botPartner) {
                room.match = applyMaoEspecialDecision(room.match, botPartner.seatIndex, 'play');
              }
            }
            broadcastRoom(room);
            scheduleRoomBotIfNeeded(room);
          }
          return;
        }

        if (msg.type === 'quick_phrase') {
          const lastAt = room.lastChatAt[attachedPlayerId] || 0;
          if (Date.now() - lastAt < 3000) return;
          room.lastChatAt[attachedPlayerId] = Date.now();
          const text = String(msg.text || '').slice(0, 60);
          if (!text) return;
          room.match = {
            ...room.match,
            bubbles: [
              ...room.match.bubbles.slice(-5),
              {
                id: `bub_${Date.now()}`,
                seatIndex: actorSeat.seatIndex,
                senderName: actorSeat.name,
                text,
                timestamp: Date.now(),
              },
            ],
          };
          broadcastRoom(room);
          return;
        }

        if (msg.type === 'secret_signal' && room.match.rules.format === '2v2') {
          const sig = msg.signal as SecretSignalType;
          const used = (room.match.signalsUsedInHand[actorSeat.seatIndex] || 0) + 1;
          const detected = used >= 2 && Math.random() < (used === 2 ? 0.35 : 0.7);
          const partnerIdx = getPartnerSeat(actorSeat.seatIndex, '2v2');
          const partnerSeat = partnerIdx !== null ? room.match.seats[partnerIdx] : null;
          const labels: Record<SecretSignalType, string> = {
            zap: 'Sinal: Tenho ZAP (♣)',
            copas: 'Sinal: Tenho 7 de Copas (♥)',
            espadilha: 'Sinal: Tenho Espadilha (♠)',
            ouros: 'Sinal: Tenho 7 de Ouros (♦)',
            alta: 'Sinal: Tenho Carta Alta (3/2)',
            fraca: 'Sinal: Mão Fraca',
          };
          const newBubbles = [
            ...room.match.bubbles.slice(-4),
            {
              id: `sig_${Date.now()}`,
              seatIndex: actorSeat.seatIndex,
              senderName: actorSeat.name,
              text: labels[sig] || 'Sinal enviado',
              isSignal: true,
              signalType: sig,
              targetTeamOnly: actorSeat.team,
              timestamp: Date.now(),
            },
          ];
          if (partnerSeat?.isBot) {
            newBubbles.push({
              id: `sig_bot_${Date.now() + 1}`,
              seatIndex: partnerSeat.seatIndex,
              senderName: partnerSeat.name,
              text: getPartnerSignalReaction(sig),
              isSignal: true,
              targetTeamOnly: actorSeat.team,
              timestamp: Date.now() + 1,
            });
          }
          room.match = {
            ...room.match,
            signalsUsedInHand: { ...room.match.signalsUsedInHand, [actorSeat.seatIndex]: used },
            bubbles: newBubbles,
            lastBanner: detected
              ? {
                  id: `det_${Date.now()}`,
                  type: 'sinal_descoberto',
                  title: 'OLHO VIVO!',
                  subtitle: `Adversário percebeu o sinal repetido de ${actorSeat.name}!`,
                }
              : room.match.lastBanner,
          };
          broadcastRoom(room);
          return;
        }

        if (msg.type === 'send_reaction') {
          const rxKey = `rx_${attachedPlayerId}`;
          const lastRxAt = room.lastChatAt[rxKey] || 0;
          if (Date.now() - lastRxAt < 1500) return;
          room.lastChatAt[rxKey] = Date.now();
          room.match = {
            ...room.match,
            reactions: [
              ...(room.match.reactions || []).slice(-5),
              {
                id: `rx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                seatIndex: actorSeat.seatIndex,
                senderName: actorSeat.name,
                reactionId: String(msg.reactionId || 'react_boa'),
                emoji: String(msg.emoji || '👏').slice(0, 8),
                label: String(msg.label || 'Boa!').slice(0, 24),
                timestamp: Date.now(),
              },
            ],
          };
          broadcastRoom(room);
          return;
        }

        if (msg.type === 'send_table_gift') {
          const giftKey = `gift_${attachedPlayerId}`;
          const lastGiftAt = room.lastChatAt[giftKey] || 0;
          if (Date.now() - lastGiftAt < 1200) return;
          const giftDef = TABLE_GIFTS.find((g) => g.id === String(msg.giftId || ''));
          if (!giftDef) return;
          const targetIdx = Number(msg.targetSeat);
          const targetSeat = room.match.seats[targetIdx] || actorSeat;
          room.lastChatAt[giftKey] = Date.now();
          room.match = {
            ...room.match,
            gifts: [
              ...(room.match.gifts || []).slice(-5),
              {
                id: `gf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                fromSeat: actorSeat.seatIndex,
                fromName: actorSeat.name,
                targetSeat: targetSeat.seatIndex,
                targetName: targetSeat.name,
                giftId: giftDef.id,
                emoji: giftDef.emoji,
                name: giftDef.name,
                message: giftDef.message,
                timestamp: Date.now(),
              },
            ],
          };
          broadcastRoom(room);
          return;
        }
      } catch (err) {
        console.error('WS error:', err);
      }
    });

    ws.on('close', () => {
      creatorSockets.delete(ws);
      if (verifiedEmail) {
        const set = userSocketsByEmail.get(verifiedEmail);
        if (set) {
          set.delete(ws);
          if (set.size === 0) userSocketsByEmail.delete(verifiedEmail);
        }
      }
      if (attachedSocialId) {
        markSocialOffline(attachedSocialId);
      }
      for (let i = matchmakingQueue.length - 1; i >= 0; i--) {
        if (matchmakingQueue[i].ws === ws) matchmakingQueue.splice(i, 1);
      }
      if (attachedRoomCode && attachedPlayerId) {
        const room = rooms.get(attachedRoomCode);
        if (room) {
          room.spectatorSockets?.delete(attachedPlayerId);
          const seat = room.lobby.seats.find((s) => s.playerId === attachedPlayerId);
          if (seat) seat.connected = false;
          if (room.match) {
            const ms = room.match.seats.find((s) => s.playerId === attachedPlayerId);
            if (ms) ms.connected = false;
          }
          broadcastRoom(room);
        }
      }
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: { server },
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Truco Mestre server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
