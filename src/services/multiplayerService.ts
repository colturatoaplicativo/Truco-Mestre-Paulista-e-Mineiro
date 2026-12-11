import {
  ChatMessage,
  FriendNotification,
  FriendRequestItem,
  GameFormat,
  MatchRulesConfig,
  MatchState,
  Modality,
  OnlineLobbyState,
  OnlineTournamentState,
  ProPendingRequestItem,
  SecretSignalType,
  SocialUserDirectoryItem,
  StorePixRequestItem,
} from '../types/truco.ts';

export type MultiplayerEvent =
  | { type: 'room_update'; lobby: OnlineLobbyState; match: MatchState | null }
  | { type: 'room_password_required'; roomCode: string; roomName: string }
  | { type: 'queue_status'; status: 'waiting' | 'cancelled' }
  | { type: 'error'; message: string }
  | { type: 'connection'; connected: boolean }
  | {
      type: 'social_state';
      me: SocialUserDirectoryItem;
      friends: SocialUserDirectoryItem[];
      blockedUsers: SocialUserDirectoryItem[];
      incomingRequests: FriendRequestItem[];
      outgoingRequests: FriendRequestItem[];
      notifications: FriendNotification[];
    }
  | { type: 'social_search_results'; results: SocialUserDirectoryItem[] }
  | { type: 'social_error'; message: string }
  | { type: 'social_feedback'; message: string }
  | { type: 'friend_notification'; notification: FriendNotification }
  | { type: 'chat_history'; friendId: string; messages: ChatMessage[] }
  | { type: 'chat_message_new'; message: ChatMessage }
  | { type: 'chat_message_updated'; message: ChatMessage }
  | { type: 'online_tournaments_list'; tournaments: OnlineTournamentState[] }
  | {
      type: 'online_tournament_reward';
      tournamentId: string;
      xp: number;
      coins: number;
      exclusiveRank: string;
    }
  | { type: 'creator_pro_request'; request: ProPendingRequestItem }
  | { type: 'pro_status_changed'; isPro: boolean; proActivatedAt: number | null }
  | { type: 'creator_store_request'; request: StorePixRequestItem }
  | {
      type: 'store_grant_available';
      packageName: string;
      coinsAmount: number;
      grantSeasonVip: boolean;
    };

class MultiplayerClient {
  private ws: WebSocket | null = null;
  private listeners = new Set<(ev: MultiplayerEvent) => void>();
  private pendingQueue: object[] = [];
  private reconnectTimer: number | null = null;
  private shouldStayConnected = false;

  public subscribe(fn: (ev: MultiplayerEvent) => void): () => void {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private emit(ev: MultiplayerEvent) {
    for (const fn of this.listeners) fn(ev);
  }

  public connect() {
    this.shouldStayConnected = true;
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws`;
    const socket = new WebSocket(url);
    this.ws = socket;

    socket.onopen = () => {
      this.emit({ type: 'connection', connected: true });
      while (this.pendingQueue.length > 0) {
        const msg = this.pendingQueue.shift();
        if (msg) socket.send(JSON.stringify(msg));
      }
    };

    socket.onmessage = (event) => {
      try {
        const data = JSON.parse(String(event.data));
        if (data && typeof data.type === 'string') {
          this.emit(data as MultiplayerEvent);
        }
      } catch {
        // Ignore malformed payloads
      }
    };

    socket.onclose = () => {
      this.emit({ type: 'connection', connected: false });
      this.ws = null;
      if (this.shouldStayConnected && this.reconnectTimer === null) {
        this.reconnectTimer = window.setTimeout(() => {
          this.reconnectTimer = null;
          this.connect();
        }, 2000);
      }
    };
  }

  public disconnect() {
    this.shouldStayConnected = false;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }

  private send(payload: object) {
    this.connect();
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload));
    } else {
      this.pendingQueue.push(payload);
    }
  }

  // --- Matchmaking & Rooms ---
  public joinQueue(params: {
    playerId: string;
    name: string;
    avatarId: string;
    isCreator?: boolean;
    isPro?: boolean;
    modality: Modality;
    format: GameFormat;
  }) {
    this.send({ type: 'join_queue', ...params });
  }

  public leaveQueue(playerId: string) {
    this.send({ type: 'leave_queue', playerId });
  }

  public createRoom(params: {
    playerId: string;
    name: string;
    avatarId: string;
    isCreator?: boolean;
    isPro?: boolean;
    roomName?: string;
    password?: string;
    rules: MatchRulesConfig;
  }) {
    this.send({ type: 'create_room', ...params });
  }

  public joinRoom(params: {
    roomCode: string;
    playerId: string;
    name: string;
    avatarId: string;
    isCreator?: boolean;
    isPro?: boolean;
    password?: string;
    spectator?: boolean;
  }) {
    this.send({ type: 'join_room', ...params });
  }

  public sendLobbyPhrase(roomCode: string, text: string) {
    this.send({ type: 'lobby_phrase', roomCode, text });
  }

  public leaveRoom(roomCode: string) {
    this.send({ type: 'leave_room', roomCode });
  }

  public toggleReady(roomCode: string) {
    this.send({ type: 'toggle_ready', roomCode });
  }

  public addBot(roomCode: string) {
    this.send({ type: 'add_bot', roomCode });
  }

  public sitEmptySeat(roomCode: string, targetSeat: number) {
    this.send({ type: 'sit_empty_seat', roomCode, targetSeat });
  }

  public requestSwap(roomCode: string, targetSeat: number) {
    this.send({ type: 'request_swap', roomCode, targetSeat });
  }

  public respondSwap(roomCode: string, accept: boolean) {
    this.send({ type: 'respond_swap', roomCode, accept });
  }

  public startRoomMatch(roomCode: string) {
    this.send({ type: 'start_room_match', roomCode });
  }

  public playCard(roomCode: string, cardId: string, faceDown: boolean) {
    this.send({ type: 'play_card', roomCode, cardId, faceDown });
  }

  public callTruco(roomCode: string) {
    this.send({ type: 'call_truco', roomCode });
  }

  public respondTruco(roomCode: string, decision: 'accept' | 'fold' | 'raise') {
    this.send({ type: 'respond_truco', roomCode, decision });
  }

  public decideMaoEspecial(roomCode: string, decision: 'play' | 'fold') {
    this.send({ type: 'mao_especial', roomCode, decision });
  }

  public sendQuickPhrase(roomCode: string, text: string) {
    this.send({ type: 'quick_phrase', roomCode, text });
  }

  public sendSecretSignal(roomCode: string, signal: SecretSignalType) {
    this.send({ type: 'secret_signal', roomCode, signal });
  }

  public sendReaction(roomCode: string, reactionId: string, emoji: string, label: string) {
    this.send({ type: 'send_reaction', roomCode, reactionId, emoji, label });
  }

  public sendTableGift(roomCode: string, giftId: string, targetSeat: number) {
    this.send({ type: 'send_table_gift', roomCode, giftId, targetSeat });
  }

  public requestRematch(roomCode: string) {
    this.send({ type: 'rematch', roomCode });
  }

  public nextSeriesGame(roomCode: string) {
    this.send({ type: 'next_series_game', roomCode });
  }

  // --- Social & Chat ---
  public registerSocial(params: {
    socialId: string;
    nickname: string;
    avatarId: string;
    rankTitle: string;
    authToken?: string | null;
  }) {
    this.send({ type: 'register_social', ...params });
  }

  public searchUsers(socialId: string, query: string) {
    this.send({ type: 'search_users', socialId, query });
  }

  public sendFriendRequest(targetSocialId: string, socialId?: string) {
    this.send({ type: 'send_friend_request', targetSocialId, socialId });
  }

  public addFriendByCode(code: string, socialId?: string) {
    this.send({ type: 'add_friend_by_code', code, socialId });
  }

  public respondFriendRequest(requestId: string, accept: boolean, socialId?: string) {
    this.send({ type: 'respond_friend_request', requestId, accept, socialId });
  }

  public dismissNotification(notificationId: string, socialId?: string) {
    this.send({ type: 'dismiss_notification', notificationId, socialId });
  }

  public blockUser(targetId: string, socialId?: string) {
    this.send({ type: 'block_user', targetId, socialId });
  }

  public unblockUser(targetId: string, socialId?: string) {
    this.send({ type: 'unblock_user', targetId, socialId });
  }

  public inviteFriendToRoom(friendId: string, roomCode: string, socialId?: string) {
    this.send({ type: 'invite_friend_to_room', friendId, roomCode, socialId });
  }

  public getChatHistory(friendId: string, socialId?: string) {
    this.send({ type: 'get_chat_history', friendId, socialId });
  }

  public sendChatMessage(params: {
    recipientId: string;
    kind: 'text' | 'audio' | 'image';
    text?: string;
    mediaDataUrl?: string;
    audioDurationSec?: number;
    socialId?: string;
  }) {
    this.send({ type: 'send_chat_message', ...params });
  }

  public editChatMessage(recipientId: string, messageId: string, text: string, socialId?: string) {
    this.send({ type: 'edit_chat_message', recipientId, messageId, text, socialId });
  }

  public deleteChatMessage(recipientId: string, messageId: string, socialId?: string) {
    this.send({ type: 'delete_chat_message', recipientId, messageId, socialId });
  }

  // --- Online Tournaments ---
  public listOnlineTournaments() {
    this.send({ type: 'list_online_tournaments' });
  }

  public createOnlineTournament(params: {
    playerId: string;
    name: string;
    avatarId: string;
    title: string;
    modality: Modality;
    format: GameFormat;
  }) {
    this.send({ type: 'create_online_tournament', ...params });
  }

  public joinOnlineTournament(params: {
    tournamentId: string;
    playerId: string;
    name: string;
    avatarId: string;
  }) {
    this.send({ type: 'join_online_tournament', ...params });
  }

  public startOnlineTournament(tournamentId: string, playerId: string) {
    this.send({ type: 'start_online_tournament', tournamentId, playerId });
  }
}

export const multiplayerClient = new MultiplayerClient();
