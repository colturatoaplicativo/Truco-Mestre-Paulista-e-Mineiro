import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { WebSocket } from 'ws';
import {
  ChatMessage,
  FriendNotification,
  FriendRequestItem,
  GameFormat,
  Modality,
  OnlineTournamentMatch,
  OnlineTournamentParticipant,
  OnlineTournamentState,
  SocialUserDirectoryItem,
} from '../src/types/truco.ts';
import { EXCLUSIVE_TOURNAMENT_RANKS } from '../src/engine/progression.ts';

const DATA_DIR = path.resolve(process.cwd(), '.data');
const SOCIAL_FILE = path.resolve(DATA_DIR, 'social.json');

interface PersistedSocialData {
  users: Record<string, SocialUserDirectoryItem>;
  friends: Record<string, string[]>;
  blocked: Record<string, string[]>;
  requests: FriendRequestItem[];
  notifications: Record<string, FriendNotification[]>;
  conversations: Record<string, ChatMessage[]>;
}

const socialStore: PersistedSocialData = {
  users: {},
  friends: {},
  blocked: {},
  requests: [],
  notifications: {},
  conversations: {},
};

function loadSocialStore() {
  try {
    if (!SOCIAL_FILE.startsWith(DATA_DIR + path.sep)) return;
    if (fs.existsSync(SOCIAL_FILE)) {
      const raw = JSON.parse(fs.readFileSync(SOCIAL_FILE, 'utf-8')) as Partial<PersistedSocialData>;
      if (raw.users) socialStore.users = raw.users;
      if (raw.friends) socialStore.friends = raw.friends;
      if (raw.blocked) socialStore.blocked = raw.blocked;
      if (Array.isArray(raw.requests)) socialStore.requests = raw.requests;
      if (raw.notifications) socialStore.notifications = raw.notifications;
      if (raw.conversations) socialStore.conversations = raw.conversations;
    }
  } catch (err) {
    console.error('Erro ao carregar dados sociais:', err);
  }
}

function saveSocialStore() {
  try {
    if (!SOCIAL_FILE.startsWith(DATA_DIR + path.sep)) return;
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(SOCIAL_FILE, JSON.stringify(socialStore, null, 2));
  } catch (err) {
    console.error('Erro ao salvar dados sociais:', err);
  }
}

loadSocialStore();

export const onlineSocketsBySocialId = new Map<string, WebSocket>();
export const onlineTournaments = new Map<string, OnlineTournamentState>();

export function normalizeFriendCodeInput(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[\s#\-_]+/g, '');
}

function isFriendCodeTaken(code: string, excludeSocialId?: string): boolean {
  return Object.values(socialStore.users).some(
    (u) => u.socialId !== excludeSocialId && normalizeFriendCodeInput(u.friendCode) === code
  );
}

function makeFriendCode(socialId: string): string {
  const hash = crypto.createHash('sha1').update(socialId).digest('hex').toUpperCase();
  const primary = `TR${hash.slice(0, 4)}`;
  if (!isFriendCodeTaken(primary, socialId)) return primary;

  for (let offset = 1; offset <= hash.length - 4; offset++) {
    const candidate = `TR${hash.slice(offset, offset + 4)}`;
    if (!isFriendCodeTaken(candidate, socialId)) return candidate;
  }

  for (let i = 0; i < 20; i++) {
    const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
    const candidate = `TR${rand}`;
    if (!isFriendCodeTaken(candidate, socialId)) return candidate;
  }
  return `TR${hash.slice(0, 6)}`;
}

export function findUserByFriendCode(rawCode: string): SocialUserDirectoryItem | null {
  const clean = normalizeFriendCodeInput(rawCode);
  if (!clean) return null;
  const users = Object.values(socialStore.users);

  // Exact normalized match (e.g. TR4766)
  const exact = users.find((u) => normalizeFriendCodeInput(u.friendCode) === clean);
  if (exact) return exact;

  // If user omitted the "TR" prefix and typed 4 hex/alphanumeric chars (e.g. 4766)
  if (!clean.startsWith('TR') && clean.length === 4) {
    const prefixed = `TR${clean}`;
    const byPrefixed = users.find((u) => normalizeFriendCodeInput(u.friendCode) === prefixed);
    if (byPrefixed) return byPrefixed;
  }
  return null;
}

function getConversationId(idA: string, idB: string): string {
  return [idA, idB].sort().join('__');
}

function isBlockedBetween(a: string, b: string): boolean {
  const blockA = socialStore.blocked[a] || [];
  const blockB = socialStore.blocked[b] || [];
  return blockA.includes(b) || blockB.includes(a);
}

function areFriends(a: string, b: string): boolean {
  return (socialStore.friends[a] || []).includes(b);
}

function sendWs(ws: WebSocket | undefined, payload: object) {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

export function ensureSocialUser(data: {
  socialId: string;
  nickname: string;
  avatarId: string;
  rankTitle: string;
  online?: boolean;
}): SocialUserDirectoryItem | null {
  const socialId = String(data.socialId || '').trim().slice(0, 128);
  if (!socialId) return null;

  const existing = socialStore.users[socialId];
  const assignedCode =
    existing?.friendCode && !isFriendCodeTaken(normalizeFriendCodeInput(existing.friendCode), socialId)
      ? normalizeFriendCodeInput(existing.friendCode)
      : makeFriendCode(socialId);

  const updated: SocialUserDirectoryItem = {
    socialId,
    friendCode: assignedCode,
    nickname: String(data.nickname || existing?.nickname || 'Jogador').slice(0, 24),
    avatarId: String(data.avatarId || existing?.avatarId || 'zap_clubs').slice(0, 32),
    rankTitle: String(data.rankTitle || existing?.rankTitle || 'Calouro do Boteco').slice(0, 48),
    online: typeof data.online === 'boolean' ? data.online : onlineSocketsBySocialId.has(socialId),
  };

  socialStore.users[socialId] = updated;
  saveSocialStore();
  return updated;
}

export function registerSocialPresence(
  ws: WebSocket,
  data: { socialId: string; nickname: string; avatarId: string; rankTitle: string }
) {
  const socialId = String(data.socialId || '').trim().slice(0, 128);
  if (!socialId) return;
  onlineSocketsBySocialId.set(socialId, ws);
  ensureSocialUser({ ...data, socialId, online: true });
  emitSocialState(socialId);
}

export function markSocialOffline(socialId: string) {
  if (!socialId) return;
  onlineSocketsBySocialId.delete(socialId);
  if (socialStore.users[socialId]) {
    socialStore.users[socialId].online = false;
  }
}

export function getSocialStateSnapshot(socialId: string) {
  const me = socialStore.users[socialId]
    ? { ...socialStore.users[socialId], online: onlineSocketsBySocialId.has(socialId) }
    : null;

  const friendIds = socialStore.friends[socialId] || [];
  const friends: SocialUserDirectoryItem[] = friendIds
    .map((id) => {
      const u = socialStore.users[id];
      if (!u) return null;
      return { ...u, online: onlineSocketsBySocialId.has(id) };
    })
    .filter((u): u is SocialUserDirectoryItem => u !== null);

  const blockedIds = socialStore.blocked[socialId] || [];
  const blockedUsers: SocialUserDirectoryItem[] = blockedIds
    .map((id) => socialStore.users[id])
    .filter((u): u is SocialUserDirectoryItem => Boolean(u));

  const incomingRequests = socialStore.requests.filter((r) => r.toId === socialId);
  const outgoingRequests = socialStore.requests.filter((r) => r.fromId === socialId);
  const notifications = socialStore.notifications[socialId] || [];

  return {
    me,
    friends,
    blockedUsers,
    incomingRequests,
    outgoingRequests,
    notifications,
  };
}

export function emitSocialState(socialId: string) {
  const ws = onlineSocketsBySocialId.get(socialId);
  if (!ws) return;
  const snap = getSocialStateSnapshot(socialId);
  if (!snap.me) return;

  sendWs(ws, {
    type: 'social_state',
    ...snap,
  });
}

export function searchSocialUsers(mySocialId: string, query: string): SocialUserDirectoryItem[] {
  const raw = String(query || '').trim();
  const qLower = raw.toLowerCase();
  const qCode = normalizeFriendCodeInput(raw);

  const list = Object.values(socialStore.users)
    .filter((u) => {
      if (u.socialId === mySocialId) return false;
      if (isBlockedBetween(mySocialId, u.socialId)) return false;
      if (!raw) return true;
      const uCode = normalizeFriendCodeInput(u.friendCode);
      return (
        u.nickname.toLowerCase().includes(qLower) ||
        (qCode.length >= 2 && uCode.includes(qCode))
      );
    })
    .map((u) => ({ ...u, online: onlineSocketsBySocialId.has(u.socialId) }))
    .sort((a, b) => {
      if (a.online !== b.online) return a.online ? -1 : 1;
      return a.nickname.localeCompare(b.nickname);
    });

  return list.slice(0, 20);
}

export function handleSearchUsers(ws: WebSocket, mySocialId: string, query: string) {
  const results = searchSocialUsers(mySocialId, query);
  sendWs(ws, { type: 'social_search_results', results });
}

export function sendFriendRequestCore(
  fromId: string,
  targetSocialId: string
): { ok: boolean; error?: string; message?: string; target?: SocialUserDirectoryItem } {
  const sender = socialStore.users[fromId];
  const target = socialStore.users[targetSocialId];
  if (!sender) {
    return { ok: false, error: 'Sessão ainda conectando. Tente novamente em 1 segundo.' };
  }
  if (!target) {
    return { ok: false, error: 'Jogador não encontrado.' };
  }
  if (fromId === targetSocialId) {
    return { ok: false, error: 'Esse é o seu próprio código de amizade!' };
  }
  if (isBlockedBetween(fromId, targetSocialId)) {
    return { ok: false, error: 'Não é possível enviar convite para este jogador.' };
  }
  if (areFriends(fromId, targetSocialId)) {
    return { ok: false, error: `Você e ${target.nickname} já são amigos!` };
  }
  const existingReq = socialStore.requests.find(
    (r) =>
      (r.fromId === fromId && r.toId === targetSocialId) ||
      (r.fromId === targetSocialId && r.toId === fromId)
  );
  if (existingReq) {
    // If the other player ALREADY sent us a request, auto-accept it!
    if (existingReq.fromId === targetSocialId && existingReq.toId === fromId) {
      handleRespondFriendRequest(fromId, existingReq.requestId, true);
      return {
        ok: true,
        message: `${target.nickname} já tinha enviado um pedido — amizade confirmada!`,
        target,
      };
    }
    return { ok: false, error: `Você já enviou um pedido para ${target.nickname}.` };
  }

  const reqItem: FriendRequestItem = {
    requestId: `fr_${crypto.randomBytes(6).toString('hex')}`,
    fromId,
    fromName: sender.nickname,
    fromAvatar: sender.avatarId,
    fromCode: sender.friendCode,
    toId: targetSocialId,
    toName: target.nickname,
    createdAt: Date.now(),
  };
  socialStore.requests.push(reqItem);

  const notif: FriendNotification = {
    id: `notif_${crypto.randomBytes(6).toString('hex')}`,
    kind: 'request_received',
    fromId,
    fromName: sender.nickname,
    fromAvatar: sender.avatarId,
    requestId: reqItem.requestId,
    message: `${sender.nickname} quer adicionar você como amigo.`,
    createdAt: Date.now(),
  };
  socialStore.notifications[targetSocialId] = [
    notif,
    ...(socialStore.notifications[targetSocialId] || []),
  ].slice(0, 20);

  saveSocialStore();
  emitSocialState(fromId);
  emitSocialState(targetSocialId);
  sendWs(onlineSocketsBySocialId.get(targetSocialId), {
    type: 'friend_notification',
    notification: notif,
  });

  return {
    ok: true,
    message: `Pedido de amizade enviado para ${target.nickname} (${target.friendCode})!`,
    target,
  };
}

export function addFriendByCodeCore(
  fromId: string,
  rawCode: string
): { ok: boolean; error?: string; message?: string; target?: SocialUserDirectoryItem } {
  const cleanCode = normalizeFriendCodeInput(rawCode);
  if (!cleanCode) {
    return { ok: false, error: 'Digite o código de amizade do seu amigo (ex: TR4766).' };
  }
  const sender = socialStore.users[fromId];
  if (!sender) {
    return { ok: false, error: 'Sessão ainda conectando. Tente novamente em 1 segundo.' };
  }
  const senderCode = normalizeFriendCodeInput(sender.friendCode);
  if (
    cleanCode === senderCode ||
    (!cleanCode.startsWith('TR') && cleanCode.length === 4 && `TR${cleanCode}` === senderCode)
  ) {
    return {
      ok: false,
      error: 'Esse é o seu próprio código! Envie para seu amigo usar ou peça o código dele.',
    };
  }

  const target = findUserByFriendCode(cleanCode);
  if (!target) {
    return {
      ok: false,
      error: `Nenhum jogador encontrado com o código "${cleanCode}". Confira se seu amigo já abriu o aplicativo.`,
    };
  }

  return sendFriendRequestCore(fromId, target.socialId);
}

export function handleSendFriendRequest(
  ws: WebSocket,
  fromId: string,
  targetSocialId: string
) {
  const result = sendFriendRequestCore(fromId, targetSocialId);
  if (!result.ok) {
    sendWs(ws, { type: 'social_error', message: result.error || 'Não foi possível enviar o pedido.' });
    return;
  }
  if (result.message) {
    sendWs(ws, { type: 'social_feedback', message: result.message });
  }
}

export function handleAddFriendByCode(
  ws: WebSocket,
  fromId: string,
  rawCode: string
) {
  const result = addFriendByCodeCore(fromId, rawCode);
  if (!result.ok) {
    sendWs(ws, { type: 'social_error', message: result.error || 'Código inválido.' });
    return;
  }
  if (result.message) {
    sendWs(ws, { type: 'social_feedback', message: result.message });
  }
}

export function handleRespondFriendRequest(
  mySocialId: string,
  requestId: string,
  accept: boolean
) {
  const idx = socialStore.requests.findIndex(
    (r) => r.requestId === requestId && r.toId === mySocialId
  );
  if (idx === -1) return;
  const reqItem = socialStore.requests[idx];
  socialStore.requests.splice(idx, 1);

  // Remove matching request_received notification for recipient
  socialStore.notifications[mySocialId] = (socialStore.notifications[mySocialId] || []).filter(
    (n) => n.requestId !== requestId
  );

  if (accept && !isBlockedBetween(reqItem.fromId, reqItem.toId)) {
    const fFrom = new Set(socialStore.friends[reqItem.fromId] || []);
    fFrom.add(reqItem.toId);
    socialStore.friends[reqItem.fromId] = Array.from(fFrom);

    const fTo = new Set(socialStore.friends[reqItem.toId] || []);
    fTo.add(reqItem.fromId);
    socialStore.friends[reqItem.toId] = Array.from(fTo);

    const responder = socialStore.users[mySocialId];
    const responderName = responder?.nickname || reqItem.toName;
    const acceptedNotif: FriendNotification = {
      id: `notif_${crypto.randomBytes(6).toString('hex')}`,
      kind: 'request_accepted',
      fromId: mySocialId,
      fromName: responderName,
      fromAvatar: responder?.avatarId || 'zap_clubs',
      message: `${responderName} aceitou seu pedido de amizade!`,
      createdAt: Date.now(),
    };
    socialStore.notifications[reqItem.fromId] = [
      acceptedNotif,
      ...(socialStore.notifications[reqItem.fromId] || []),
    ].slice(0, 20);

    sendWs(onlineSocketsBySocialId.get(reqItem.fromId), {
      type: 'friend_notification',
      notification: acceptedNotif,
    });
  }

  saveSocialStore();
  emitSocialState(mySocialId);
  emitSocialState(reqItem.fromId);
}

export function handleDismissNotification(mySocialId: string, notificationId: string) {
  socialStore.notifications[mySocialId] = (socialStore.notifications[mySocialId] || []).filter(
    (n) => n.id !== notificationId
  );
  saveSocialStore();
  emitSocialState(mySocialId);
}

export function handleBlockUser(mySocialId: string, targetId: string) {
  if (!mySocialId || !targetId || mySocialId === targetId) return;
  const set = new Set(socialStore.blocked[mySocialId] || []);
  set.add(targetId);
  socialStore.blocked[mySocialId] = Array.from(set);

  // Remove friendship and pending requests
  socialStore.friends[mySocialId] = (socialStore.friends[mySocialId] || []).filter(
    (id) => id !== targetId
  );
  socialStore.friends[targetId] = (socialStore.friends[targetId] || []).filter(
    (id) => id !== mySocialId
  );
  socialStore.requests = socialStore.requests.filter(
    (r) =>
      !(
        (r.fromId === mySocialId && r.toId === targetId) ||
        (r.fromId === targetId && r.toId === mySocialId)
      )
  );
  saveSocialStore();
  emitSocialState(mySocialId);
  emitSocialState(targetId);
}

export function handleUnblockUser(mySocialId: string, targetId: string) {
  socialStore.blocked[mySocialId] = (socialStore.blocked[mySocialId] || []).filter(
    (id) => id !== targetId
  );
  saveSocialStore();
  emitSocialState(mySocialId);
}

export function handleInviteFriendToRoom(mySocialId: string, friendId: string, roomCode: string) {
  if (!areFriends(mySocialId, friendId) || isBlockedBetween(mySocialId, friendId)) return;
  const sender = socialStore.users[mySocialId];
  if (!sender) return;
  const notif: FriendNotification = {
    id: `inv_${crypto.randomBytes(6).toString('hex')}`,
    kind: 'room_invite',
    fromId: mySocialId,
    fromName: sender.nickname,
    fromAvatar: sender.avatarId,
    roomCode,
    message: `${sender.nickname} convidou você para jogar na sala ${roomCode}.`,
    createdAt: Date.now(),
  };
  socialStore.notifications[friendId] = [
    notif,
    ...(socialStore.notifications[friendId] || []),
  ].slice(0, 20);
  saveSocialStore();
  emitSocialState(friendId);
  sendWs(onlineSocketsBySocialId.get(friendId), {
    type: 'friend_notification',
    notification: notif,
  });
}

// --- Full Chat Handlers ---
export function handleGetChatHistory(ws: WebSocket, mySocialId: string, friendId: string) {
  if (isBlockedBetween(mySocialId, friendId)) {
    sendWs(ws, { type: 'chat_history', friendId, messages: [] });
    return;
  }
  const convId = getConversationId(mySocialId, friendId);
  const messages = (socialStore.conversations[convId] || []).slice(-100);
  sendWs(ws, { type: 'chat_history', friendId, messages });
}

export function handleSendChatMessage(
  ws: WebSocket,
  mySocialId: string,
  payload: {
    recipientId: string;
    kind: 'text' | 'audio' | 'image';
    text?: string;
    mediaDataUrl?: string;
    audioDurationSec?: number;
  }
) {
  const { recipientId, kind, text, mediaDataUrl, audioDurationSec } = payload;
  if (!areFriends(mySocialId, recipientId) || isBlockedBetween(mySocialId, recipientId)) {
    sendWs(ws, { type: 'social_error', message: 'Chat disponível apenas entre amigos não bloqueados.' });
    return;
  }

  const sender = socialStore.users[mySocialId];
  if (!sender) return;

  let cleanText: string | undefined;
  let cleanMedia: string | undefined;

  if (kind === 'text') {
    cleanText = String(text || '').trim().slice(0, 500);
    if (!cleanText) return;
  } else if (kind === 'audio') {
    if (
      typeof mediaDataUrl !== 'string' ||
      !mediaDataUrl.startsWith('data:audio/') ||
      mediaDataUrl.length > 600000
    ) {
      sendWs(ws, { type: 'social_error', message: 'Áudio inválido ou grande demais.' });
      return;
    }
    cleanMedia = mediaDataUrl;
  } else if (kind === 'image') {
    if (
      typeof mediaDataUrl !== 'string' ||
      !/^data:image\/(jpeg|jpg|png|webp);base64,/.test(mediaDataUrl) ||
      mediaDataUrl.length > 500000
    ) {
      sendWs(ws, { type: 'social_error', message: 'Imagem inválida ou grande demais.' });
      return;
    }
    cleanMedia = mediaDataUrl;
  } else {
    return;
  }

  const convId = getConversationId(mySocialId, recipientId);
  const msg: ChatMessage = {
    id: `msg_${crypto.randomBytes(6).toString('hex')}`,
    conversationId: convId,
    senderId: mySocialId,
    senderName: sender.nickname,
    recipientId,
    kind,
    text: cleanText,
    mediaDataUrl: cleanMedia,
    audioDurationSec:
      typeof audioDurationSec === 'number' && Number.isFinite(audioDurationSec)
        ? Math.min(120, Math.max(1, Math.round(audioDurationSec)))
        : undefined,
    createdAt: Date.now(),
  };

  socialStore.conversations[convId] = [...(socialStore.conversations[convId] || []), msg].slice(-120);
  saveSocialStore();

  sendWs(ws, { type: 'chat_message_new', message: msg });
  sendWs(onlineSocketsBySocialId.get(recipientId), { type: 'chat_message_new', message: msg });
}

export function handleEditChatMessage(
  mySocialId: string,
  recipientId: string,
  messageId: string,
  newText: string
) {
  const convId = getConversationId(mySocialId, recipientId);
  const list = socialStore.conversations[convId] || [];
  const msg = list.find((m) => m.id === messageId && m.senderId === mySocialId && !m.deleted);
  if (!msg || msg.kind !== 'text') return;
  const clean = String(newText || '').trim().slice(0, 500);
  if (!clean) return;
  msg.text = clean;
  msg.editedAt = Date.now();
  saveSocialStore();

  sendWs(onlineSocketsBySocialId.get(mySocialId), { type: 'chat_message_updated', message: msg });
  sendWs(onlineSocketsBySocialId.get(recipientId), { type: 'chat_message_updated', message: msg });
}

export function handleDeleteChatMessage(
  mySocialId: string,
  recipientId: string,
  messageId: string
) {
  const convId = getConversationId(mySocialId, recipientId);
  const list = socialStore.conversations[convId] || [];
  const msg = list.find((m) => m.id === messageId && m.senderId === mySocialId);
  if (!msg) return;
  msg.deleted = true;
  msg.text = 'Mensagem apagada';
  msg.mediaDataUrl = undefined;
  saveSocialStore();

  sendWs(onlineSocketsBySocialId.get(mySocialId), { type: 'chat_message_updated', message: msg });
  sendWs(onlineSocketsBySocialId.get(recipientId), { type: 'chat_message_updated', message: msg });
}

// --- Online Tournaments (8-slot elimination: Quartas -> Semifinal -> Final) ---
const BOT_POOL = [
  { name: 'Zé da Vila', avatarId: 'raposa_blefe' },
  { name: 'Dona Lúcia', avatarId: 'copas_heart' },
  { name: 'Chico Zap', avatarId: 'zap_clubs' },
  { name: 'Tonho Mineiro', avatarId: 'boteco_chopp' },
  { name: 'Rei da Praça', avatarId: 'rei_coroa' },
  { name: 'Barão do Seis', avatarId: 'espada_spade' },
  { name: 'Dama de Ouros', avatarId: 'ouros_diamond' },
];

export function broadcastTournamentsList(targetWs?: WebSocket) {
  const list = Array.from(onlineTournaments.values()).slice(-10);
  const payload = { type: 'online_tournaments_list', tournaments: list };
  if (targetWs) {
    sendWs(targetWs, payload);
  } else {
    for (const ws of onlineSocketsBySocialId.values()) {
      sendWs(ws, payload);
    }
  }
}

export function createOnlineTournament(params: {
  hostPlayerId: string;
  hostName: string;
  hostAvatar: string;
  title: string;
  modality: Modality;
  format: GameFormat;
}): OnlineTournamentState {
  const id = `ot_${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
  const rewardExclusiveRank =
    EXCLUSIVE_TOURNAMENT_RANKS[Math.floor(Math.random() * EXCLUSIVE_TOURNAMENT_RANKS.length)];

  const host: OnlineTournamentParticipant = {
    playerId: params.hostPlayerId,
    name: params.hostName.slice(0, 24),
    avatarId: params.hostAvatar,
    isBot: false,
    eliminated: false,
  };

  const matches: OnlineTournamentMatch[] = [
    { matchId: 'qf_0', roundIndex: 0, roundName: 'Quartas de Final', slotA: null, slotB: null, winnerId: null, roomCode: null, status: 'waiting' },
    { matchId: 'qf_1', roundIndex: 0, roundName: 'Quartas de Final', slotA: null, slotB: null, winnerId: null, roomCode: null, status: 'waiting' },
    { matchId: 'qf_2', roundIndex: 0, roundName: 'Quartas de Final', slotA: null, slotB: null, winnerId: null, roomCode: null, status: 'waiting' },
    { matchId: 'qf_3', roundIndex: 0, roundName: 'Quartas de Final', slotA: null, slotB: null, winnerId: null, roomCode: null, status: 'waiting' },
    { matchId: 'sf_0', roundIndex: 1, roundName: 'Semifinal', slotA: null, slotB: null, winnerId: null, roomCode: null, status: 'waiting' },
    { matchId: 'sf_1', roundIndex: 1, roundName: 'Semifinal', slotA: null, slotB: null, winnerId: null, roomCode: null, status: 'waiting' },
    { matchId: 'fn_0', roundIndex: 2, roundName: 'Grande Final', slotA: null, slotB: null, winnerId: null, roomCode: null, status: 'waiting' },
  ];

  const t: OnlineTournamentState = {
    tournamentId: id,
    title: params.title.trim().slice(0, 32) || `Copa Online #${id.slice(-3)}`,
    hostPlayerId: params.hostPlayerId,
    modality: params.modality,
    format: params.format,
    status: 'registration',
    participants: [host],
    matches,
    championId: null,
    championName: null,
    rewardXp: 350,
    rewardCoins: 250,
    rewardExclusiveRank,
  };
  onlineTournaments.set(id, t);
  broadcastTournamentsList();
  return t;
}

export function joinOnlineTournament(
  tournamentId: string,
  participant: OnlineTournamentParticipant
): OnlineTournamentState | null {
  const t = onlineTournaments.get(tournamentId);
  if (!t || t.status !== 'registration') return null;
  if (t.participants.some((p) => p.playerId === participant.playerId)) return t;
  if (t.participants.length >= 8) return t;
  t.participants.push(participant);
  broadcastTournamentsList();
  return t;
}

export function populateAndStartOnlineTournament(
  tournamentId: string,
  requesterId: string,
  launchMatchRoom: (t: OnlineTournamentState, m: OnlineTournamentMatch) => void
): OnlineTournamentState | null {
  const t = onlineTournaments.get(tournamentId);
  if (!t || t.hostPlayerId !== requesterId || t.status !== 'registration') return null;

  let botCounter = 0;
  while (t.participants.length < 8) {
    const botTpl = BOT_POOL[botCounter % BOT_POOL.length];
    t.participants.push({
      playerId: `tbot_${tournamentId}_${botCounter}`,
      name: botTpl.name,
      avatarId: botTpl.avatarId,
      isBot: true,
      eliminated: false,
    });
    botCounter++;
  }

  t.status = 'running';
  for (let i = 0; i < 4; i++) {
    t.matches[i].slotA = t.participants[i * 2];
    t.matches[i].slotB = t.participants[i * 2 + 1];
    launchMatchRoom(t, t.matches[i]);
  }
  broadcastTournamentsList();
  return t;
}

export function advanceOnlineTournamentWinner(
  tournamentId: string,
  matchId: string,
  winnerPlayerId: string,
  launchMatchRoom: (t: OnlineTournamentState, m: OnlineTournamentMatch) => void
) {
  const t = onlineTournaments.get(tournamentId);
  if (!t) return;
  const match = t.matches.find((m) => m.matchId === matchId);
  if (!match || match.status === 'finished') return;

  match.winnerId = winnerPlayerId;
  match.status = 'finished';

  const winnerParticipant =
    match.slotA?.playerId === winnerPlayerId ? match.slotA : match.slotB;
  const loserParticipant =
    match.slotA?.playerId === winnerPlayerId ? match.slotB : match.slotA;
  if (loserParticipant) {
    const p = t.participants.find((x) => x.playerId === loserParticipant.playerId);
    if (p) p.eliminated = true;
  }

  if (!winnerParticipant) return;

  if (match.roundIndex === 0) {
    const qfIdx = Number(matchId.split('_')[1]);
    const sfIdx = Math.floor(qfIdx / 2);
    const sfMatch = t.matches[4 + sfIdx];
    if (qfIdx % 2 === 0) sfMatch.slotA = winnerParticipant;
    else sfMatch.slotB = winnerParticipant;

    if (sfMatch.slotA && sfMatch.slotB && sfMatch.status === 'waiting') {
      launchMatchRoom(t, sfMatch);
    }
  } else if (match.roundIndex === 1) {
    const sfIdx = Number(matchId.split('_')[1]);
    const finalMatch = t.matches[6];
    if (sfIdx === 0) finalMatch.slotA = winnerParticipant;
    else finalMatch.slotB = winnerParticipant;

    if (finalMatch.slotA && finalMatch.slotB && finalMatch.status === 'waiting') {
      launchMatchRoom(t, finalMatch);
    }
  } else if (match.roundIndex === 2) {
    t.status = 'completed';
    t.championId = winnerParticipant.playerId;
    t.championName = winnerParticipant.name;

    if (!winnerParticipant.isBot) {
      const champWs = onlineSocketsBySocialId.get(winnerParticipant.playerId);
      sendWs(champWs, {
        type: 'online_tournament_reward',
        tournamentId: t.tournamentId,
        xp: t.rewardXp,
        coins: t.rewardCoins,
        exclusiveRank: t.rewardExclusiveRank,
      });
    }
  }

  broadcastTournamentsList();
}
