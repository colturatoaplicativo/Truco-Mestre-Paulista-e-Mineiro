import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Lock, X } from 'lucide-react';
import {
  BotDifficulty,
  CardBackId,
  ChatMessage,
  FriendNotification,
  FriendRequestItem,
  GameMode,
  MatchHistorySummary,
  MatchRulesConfig,
  MatchState,
  OnlineLobbyState,
  OnlineTournamentState,
  PlayerSeat,
  PlayerSettings,
  SecretSignalType,
  ShopItem,
  SocialUserDirectoryItem,
  StorePackageId,
  TableThemeId,
  TournamentState,
  TrucoImpactEvent,
  UserProfileState,
} from './types/truco.ts';
import {
  advanceSeriesNextGame,
  applyCallTruco,
  applyMaoEspecialDecision,
  applyPlayCard,
  applyRespondTruco,
  createInitialMatch,
  dealNewHandState,
  getPartnerSeat,
} from './engine/trucoRules.ts';
import {
  decideBotAction,
  evaluateBotPartnerTrucoProposal,
  getPartnerSignalReaction,
} from './engine/trucoAI.ts';
import {
  computeFriendCode,
  computeUnlocksForProfile,
  createEmptyProStats,
  createEmptyStats,
  createGuestProfile,
  generateDailyMissions,
  getDailyCheckInStatus,
  getRankForXp,
  getTodayDateKey,
  isCreatorAccount,
  isCreatorEmail,
  isProAccount,
  mergeCreatorExclusiveRanks,
  normalizeSeasonPass,
  SEASON_PASS_TIERS,
  SHARE_REWARD_COINS,
  SHARE_REWARD_MAX_COUNT,
  TABLE_GIFTS,
} from './engine/progression.ts';
import {
  completeServerResetPassword,
  creatorListProRequests,
  creatorListStoreRequests,
  getCurrentAuthToken,
  loginWithEmail,
  loginWithGoogle,
  logoutAccount,
  persistProfile,
  recoverPassword,
  redeemProCode,
  redeemStoreCode,
  registerWithEmail,
  requestProActivation,
  requestStorePixActivation,
  subscribeFirebaseAuth,
  syncServerProStatus,
} from './services/accountService.ts';
import { multiplayerClient } from './services/multiplayerService.ts';
import { soundEngine } from './services/soundService.ts';
import { useOnlineStatus } from './hooks/usePWAInstall.ts';
import { HomeHub, HubTabId } from './components/HomeHub.tsx';
import { TrucoTable } from './components/TrucoTable.tsx';
import { LobbyView } from './components/LobbyView.tsx';
import { AuthModal, RulesModal } from './components/ModalsAndTabs.tsx';
import { ProUpgradeModal } from './components/ProUpgradeModal.tsx';
import { StorePixModal } from './components/StorePixModal.tsx';
import { TrucoImpactOverlay } from './components/TrucoImpactOverlay.tsx';
import { InteractiveTutorialModal } from './components/InteractiveTutorialModal.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';

function getSpeedDelayMs(speed: PlayerSettings['animSpeed']): number {
  if (speed === 'turbo') return 600;
  if (speed === 'rapida') return 1100;
  return 1650;
}

function getOrCreateDevicePlayerId(): string {
  try {
    const key = 'truco_mestre_device_id';
    const existing = localStorage.getItem(key);
    if (existing) return existing;
    const generated = `p_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
    localStorage.setItem(key, generated);
    return generated;
  } catch {
    return `p_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
  }
}

function readCachedFriendCode(socialId: string): string | null {
  try {
    const val = localStorage.getItem(`truco_friend_code_${socialId}`);
    return val && /^TR[0-9A-Z]{4,8}$/.test(val) ? val : null;
  } catch {
    return null;
  }
}

function writeCachedFriendCode(socialId: string, code: string) {
  try {
    if (socialId && code) {
      localStorage.setItem(`truco_friend_code_${socialId}`, code);
    }
  } catch {
    // Ignore storage restriction
  }
}

export default function App() {
  const isOnline = useOnlineStatus();
  const [devicePlayerId] = useState<string>(() => getOrCreateDevicePlayerId());
  const [profile, setProfile] = useState<UserProfileState>(() => createGuestProfile());
  const effectivePlayerId = profile.uid || devicePlayerId;

  const [activeTab, setActiveTab] = useState<HubTabId>('jogar');
  const [rules, setRules] = useState<MatchRulesConfig>({
    modality: 'paulista',
    format: '1v1',
    noTruco: false,
    autoMaoDeFerro: true,
    difficulty: 'experiente',
    seriesMode: 'single',
  });

  const [localMatch, setLocalMatch] = useState<MatchState | null>(null);
  const [onlineLobby, setOnlineLobby] = useState<OnlineLobbyState | null>(null);
  const [onlineMatch, setOnlineMatch] = useState<MatchState | null>(null);
  const [tournament, setTournament] = useState<TournamentState | null>(null);

  const [queueWaiting, setQueueWaiting] = useState(false);
  const [queueSeconds, setQueueSeconds] = useState(0);
  const [roomError, setRoomError] = useState('');
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showRulesModal, setShowRulesModal] = useState(false);
  const [showTutorialModal, setShowTutorialModal] = useState(false);
  const [showProModal, setShowProModal] = useState(false);
  const [storePixPkg, setStorePixPkg] = useState<StorePackageId | null>(null);
  const [roomPasswordPrompt, setRoomPasswordPrompt] = useState<{
    roomCode: string;
    roomName: string;
  } | null>(null);
  const [roomPasswordInput, setRoomPasswordInput] = useState('');

  // Online Tournaments & Social/Chat state
  const [onlineTournaments, setOnlineTournaments] = useState<OnlineTournamentState[]>([]);
  const [socialMe, setSocialMe] = useState<SocialUserDirectoryItem | null>(null);
  const [friends, setFriends] = useState<SocialUserDirectoryItem[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<SocialUserDirectoryItem[]>([]);
  const [incomingRequests, setIncomingRequests] = useState<FriendRequestItem[]>([]);
  const [outgoingRequests, setOutgoingRequests] = useState<FriendRequestItem[]>([]);
  const [notifications, setNotifications] = useState<FriendNotification[]>([]);
  const [searchResults, setSearchResults] = useState<SocialUserDirectoryItem[]>([]);
  const [socialError, setSocialError] = useState('');
  const [socialFeedback, setSocialFeedback] = useState('');
  const [initialFriendCode, setInitialFriendCode] = useState('');
  const [activeChatFriendId, setActiveChatFriendId] = useState<string | null>(null);
  const [chatByFriend, setChatByFriend] = useState<Record<string, ChatMessage[]>>({});
  const [liveToast, setLiveToast] = useState<{
    id: string;
    title: string;
    subtitle: string;
    notification?: FriendNotification;
    isCreatorProRequest?: boolean;
    isCreatorStoreRequest?: boolean;
  } | null>(null);
  const [pendingProCount, setPendingProCount] = useState(0);
  const [pendingStoreCount, setPendingStoreCount] = useState(0);
  const [proRequestsRefreshKey, setProRequestsRefreshKey] = useState(0);
  const [storeRequestsRefreshKey, setStoreRequestsRefreshKey] = useState(0);
  const [openCreatorPanelTrigger, setOpenCreatorPanelTrigger] = useState(0);
  const [testImpact, setTestImpact] = useState<TrucoImpactEvent | null>(null);
  const [testShake, setTestShake] = useState(false);

  const isCreator = !profile.isGuest && isCreatorEmail(profile.email);
  const isPro = isProAccount(profile);
  const profileRef = useRef(profile);
  profileRef.current = profile;
  const recordedMatchIdsRef = useRef<Set<string>>(new Set());
  const claimedBonusMatchIdsRef = useRef<Set<string>>(new Set());
  const [, setMatchBonusTick] = useState(0);
  const localChatAtRef = useRef<number>(0);
  const socialErrorTimerRef = useRef<number | null>(null);
  const socialFeedbackTimerRef = useRef<number | null>(null);

  const showSocialError = useCallback((msg: string) => {
    setSocialFeedback('');
    setSocialError(msg);
    if (socialErrorTimerRef.current) clearTimeout(socialErrorTimerRef.current);
    socialErrorTimerRef.current = window.setTimeout(() => setSocialError(''), 4500);
  }, []);

  const showSocialFeedback = useCallback((msg: string) => {
    setSocialError('');
    setSocialFeedback(msg);
    if (socialFeedbackTimerRef.current) clearTimeout(socialFeedbackTimerRef.current);
    socialFeedbackTimerRef.current = window.setTimeout(() => setSocialFeedback(''), 4500);
  }, []);

  const applySocialStateSnapshot = useCallback(
    (snap: {
      me?: SocialUserDirectoryItem | null;
      friends?: SocialUserDirectoryItem[];
      blockedUsers?: SocialUserDirectoryItem[];
      incomingRequests?: FriendRequestItem[];
      outgoingRequests?: FriendRequestItem[];
      notifications?: FriendNotification[];
    } | null) => {
      if (!snap) return;
      if (snap.me) {
        setSocialMe(snap.me);
        if (snap.me.friendCode) {
          writeCachedFriendCode(snap.me.socialId, snap.me.friendCode);
        }
      }
      if (Array.isArray(snap.friends)) setFriends(snap.friends);
      if (Array.isArray(snap.blockedUsers)) setBlockedUsers(snap.blockedUsers);
      if (Array.isArray(snap.incomingRequests)) setIncomingRequests(snap.incomingRequests);
      if (Array.isArray(snap.outgoingRequests)) setOutgoingRequests(snap.outgoingRequests);
      if (Array.isArray(snap.notifications)) setNotifications(snap.notifications);
    },
    []
  );

  const effectiveSocialMe: SocialUserDirectoryItem = useMemo(() => {
    if (socialMe && socialMe.socialId === effectivePlayerId && socialMe.friendCode) {
      return socialMe;
    }
    const rankTitle = profile.activeExclusiveRank || getRankForXp(profile.xp).current.title;
    return {
      socialId: effectivePlayerId,
      friendCode: readCachedFriendCode(effectivePlayerId) || computeFriendCode(effectivePlayerId),
      nickname: profile.settings.nickname || 'Jogador',
      avatarId: profile.settings.avatarId || 'zap_clubs',
      rankTitle,
      online: isOnline,
    };
  }, [
    effectivePlayerId,
    isOnline,
    profile.activeExclusiveRank,
    profile.settings.avatarId,
    profile.settings.nickname,
    profile.xp,
    socialMe,
  ]);

  const fetchSocialState = useCallback(
    async (overrideId?: string) => {
      const cur = profileRef.current;
      const targetId = overrideId || cur.uid || effectivePlayerId;
      const rankTitle = cur.activeExclusiveRank || getRankForXp(cur.xp).current.title;
      try {
        const res = await fetch('/api/social/state', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            socialId: targetId,
            nickname: cur.settings.nickname,
            avatarId: cur.settings.avatarId,
            rankTitle,
          }),
        });
        if (res.ok) {
          const snap = await res.json();
          applySocialStateSnapshot(snap);
          return true;
        }
      } catch {
        // WS or retry effect will sync state once server is reachable
      }
      return false;
    },
    [applySocialStateSnapshot, effectivePlayerId]
  );

  const updateProfileAndSave = useCallback((updater: (prev: UserProfileState) => UserProfileState) => {
    setProfile((prev) => {
      const today = getTodayDateKey();
      const basePrev =
        prev.missionsDate !== today
          ? { ...prev, missionsDate: today, missions: generateDailyMissions(today) }
          : prev;
      const next = updater(basePrev);
      if (next.missionsDate !== today) {
        next.missionsDate = today;
        next.missions = generateDailyMissions(today);
      }
      if (isCreatorAccount(next)) {
        next.isPro = true;
        next.proActivatedAt = next.proActivatedAt || Date.now();
        next.proPendingReceipt = null;
        next.exclusiveRanks = mergeCreatorExclusiveRanks(next.exclusiveRanks, true);
        next.seasonPass = normalizeSeasonPass(next.seasonPass, true);
      }
      const unlocks = computeUnlocksForProfile(next);
      next.unlockedThemes = unlocks.unlockedThemes;
      next.unlockedBacks = unlocks.unlockedBacks;
      next.unlockedAvatars = unlocks.unlockedAvatars;
      next.unlockedReactions = unlocks.unlockedReactions;
      if (!unlocks.unlockedThemes.includes(next.settings.tableTheme)) {
        next.settings = { ...next.settings, tableTheme: 'verde_classico' };
      }
      if (!unlocks.unlockedBacks.includes(next.settings.cardBack)) {
        next.settings = { ...next.settings, cardBack: 'classico' };
      }
      if (!unlocks.unlockedAvatars.includes(next.settings.avatarId)) {
        next.settings = { ...next.settings, avatarId: 'zap_clubs' };
      }
      persistProfile(next);
      return next;
    });
  }, []);

  // Roll over daily missions when date changes while app is open
  useEffect(() => {
    const checkRollover = () => {
      const today = getTodayDateKey();
      if (profileRef.current.missionsDate !== today) {
        updateProfileAndSave((p) => p);
      }
    };
    window.addEventListener('focus', checkRollover);
    const interval = window.setInterval(checkRollover, 60000);
    return () => {
      window.removeEventListener('focus', checkRollover);
      clearInterval(interval);
    };
  }, [updateProfileAndSave]);

  // Unlock audio on first gesture
  useEffect(() => {
    const unlock = () => soundEngine.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    return () => window.removeEventListener('pointerdown', unlock);
  }, []);

  // Sync sound settings
  useEffect(() => {
    soundEngine.configure(profile.settings.muted, profile.settings.soundPack);
  }, [profile.settings.muted, profile.settings.soundPack]);

  // Subscribe Firebase Auth
  useEffect(() => {
    return subscribeFirebaseAuth((loaded) => {
      if (loaded) {
        setProfile(loaded);
      }
    });
  }, []);

  // Sync Creator pending Pix requests automatically when logged in as Creator
  useEffect(() => {
    if (!isCreator) {
      setPendingProCount(0);
      setPendingStoreCount(0);
      return;
    }
    let cancelled = false;
    creatorListProRequests()
      .then((list) => {
        if (!cancelled) {
          setPendingProCount(list.filter((r) => r.status === 'pending').length);
        }
      })
      .catch(() => {});
    creatorListStoreRequests()
      .then((list) => {
        if (!cancelled) {
          setPendingStoreCount(list.filter((r) => r.status === 'pending').length);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isCreator, profile.email, proRequestsRefreshKey, storeRequestsRefreshKey]);

  // Reset stale social lists when switching logins and keep presence & friend code synced
  useEffect(() => {
    setSocialMe((prev) => (prev && prev.socialId === effectivePlayerId ? prev : null));
    setFriends([]);
    setBlockedUsers([]);
    setIncomingRequests([]);
    setOutgoingRequests([]);
    setNotifications([]);
    setActiveChatFriendId(null);
  }, [effectivePlayerId]);

  useEffect(() => {
    let active = true;
    const rankTitle = profile.activeExclusiveRank || getRankForXp(profile.xp).current.title;
    multiplayerClient.connect();
    // Register immediately so WS social actions never wait on token lookup
    multiplayerClient.registerSocial({
      socialId: effectivePlayerId,
      nickname: profile.settings.nickname,
      avatarId: profile.settings.avatarId,
      rankTitle,
    });
    void fetchSocialState(effectivePlayerId);
    getCurrentAuthToken()
      .then((authToken) => {
        if (!active || !authToken) return;
        multiplayerClient.registerSocial({
          socialId: effectivePlayerId,
          nickname: profile.settings.nickname,
          avatarId: profile.settings.avatarId,
          rankTitle,
          authToken,
        });
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [
    effectivePlayerId,
    fetchSocialState,
    isOnline,
    profile.email,
    profile.isGuest,
    profile.settings.nickname,
    profile.settings.avatarId,
    profile.xp,
    profile.activeExclusiveRank,
  ]);

  // Retry server sync automatically if server was cold-starting/restarting until socialMe matches current login
  useEffect(() => {
    if (socialMe && socialMe.socialId === effectivePlayerId && socialMe.friendCode) return;
    const timers = [1200, 3000, 6000].map((ms) =>
      window.setTimeout(() => {
        void fetchSocialState(effectivePlayerId);
      }, ms)
    );
    const onFocus = () => {
      void fetchSocialState(effectivePlayerId);
    };
    window.addEventListener('focus', onFocus);
    return () => {
      timers.forEach((t) => clearTimeout(t));
      window.removeEventListener('focus', onFocus);
    };
  }, [effectivePlayerId, fetchSocialState, socialMe]);

  // Subscribe Multiplayer WebSocket (Rooms, Matchmaking, Online Tournaments, Social & Chat)
  useEffect(() => {
    const unsub = multiplayerClient.subscribe((ev) => {
      if (ev.type === 'connection' && ev.connected) {
        const cur = profileRef.current;
        const rankTitle = cur.activeExclusiveRank || getRankForXp(cur.xp).current.title;
        const curPlayerId = cur.uid || effectivePlayerId;
        multiplayerClient.registerSocial({
          socialId: curPlayerId,
          nickname: cur.settings.nickname,
          avatarId: cur.settings.avatarId,
          rankTitle,
        });
        getCurrentAuthToken()
          .then((authToken) => {
            if (!authToken) return;
            multiplayerClient.registerSocial({
              socialId: curPlayerId,
              nickname: cur.settings.nickname,
              avatarId: cur.settings.avatarId,
              rankTitle,
              authToken,
            });
          })
          .catch(() => {});
        multiplayerClient.listOnlineTournaments();
        if (!profileRef.current.isGuest) {
          void syncServerProStatus(profileRef.current).then((synced) => {
            if (
              synced.isPro !== profileRef.current.isPro ||
              synced.coins !== profileRef.current.coins ||
              synced.seasonPass?.vipActive !== profileRef.current.seasonPass?.vipActive
            ) {
              setProfile(synced);
            }
          });
        }
      } else if (ev.type === 'room_update') {
        setQueueWaiting(false);
        setRoomError('');
        setRoomPasswordPrompt(null);
        setRoomPasswordInput('');
        setOnlineLobby(ev.lobby);
        setOnlineMatch(ev.match);
      } else if (ev.type === 'room_password_required') {
        setRoomPasswordPrompt({ roomCode: ev.roomCode, roomName: ev.roomName });
        setRoomError('');
      } else if (ev.type === 'queue_status') {
        if (ev.status === 'cancelled') setQueueWaiting(false);
      } else if (ev.type === 'error') {
        setRoomError(ev.message);
      } else if (ev.type === 'social_state') {
        applySocialStateSnapshot(ev);
      } else if (ev.type === 'social_search_results') {
        setSearchResults(ev.results);
      } else if (ev.type === 'social_error') {
        showSocialError(ev.message);
      } else if (ev.type === 'social_feedback') {
        showSocialFeedback(ev.message);
      } else if (ev.type === 'friend_notification') {
        soundEngine.playNotificationPop();
        const n = ev.notification;
        const title =
          n.kind === 'request_accepted'
            ? 'Amizade Aceita!'
            : n.kind === 'room_invite'
            ? 'Convite de Sala'
            : 'Novo Pedido de Amizade';
        setLiveToast({
          id: n.id,
          title,
          subtitle: n.message,
          notification: n,
        });
      } else if (ev.type === 'chat_history') {
        setChatByFriend((prev) => ({ ...prev, [ev.friendId]: ev.messages }));
      } else if (ev.type === 'chat_message_new') {
        const m = ev.message;
        const otherId = m.senderId === effectivePlayerId ? m.recipientId : m.senderId;
        if (m.senderId !== effectivePlayerId) {
          soundEngine.playNotificationPop();
        }
        setChatByFriend((prev) => {
          const existing = prev[otherId] || [];
          if (existing.some((x) => x.id === m.id)) return prev;
          return { ...prev, [otherId]: [...existing, m] };
        });
      } else if (ev.type === 'chat_message_updated') {
        const m = ev.message;
        const otherId = m.senderId === effectivePlayerId ? m.recipientId : m.senderId;
        setChatByFriend((prev) => {
          const existing = prev[otherId] || [];
          return {
            ...prev,
            [otherId]: existing.map((x) => (x.id === m.id ? m : x)),
          };
        });
      } else if (ev.type === 'online_tournaments_list') {
        setOnlineTournaments(ev.tournaments);
      } else if (ev.type === 'online_tournament_reward') {
        soundEngine.playVictory();
        updateProfileAndSave((prev) => ({
          ...prev,
          xp: prev.xp + ev.xp,
          coins: prev.coins + ev.coins,
          onlineTournamentWins: prev.onlineTournamentWins + 1,
          exclusiveRanks: Array.from(new Set([...prev.exclusiveRanks, ev.exclusiveRank])),
          activeExclusiveRank: prev.activeExclusiveRank || ev.exclusiveRank,
          achievements: Array.from(new Set([...prev.achievements, 'online_champ'])),
        }));
        setLiveToast({
          id: `ot_rew_${Date.now()}`,
          title: '🏆 Campeão do Torneio Online!',
          subtitle: `Você ganhou +${ev.xp} XP, +${ev.coins} moedas e a patente "${ev.exclusiveRank}"!`,
        });
      } else if (ev.type === 'creator_pro_request') {
        soundEngine.playNotificationPop();
        setProRequestsRefreshKey((k) => k + 1);
        setLiveToast({
          id: `cpr_${ev.request.id}_${Date.now()}`,
          title: '⚡ Novo Pix PRO Recebido!',
          subtitle: `${ev.request.nickname} (${ev.request.email}) enviou os dados do cadastro (${ev.request.receiptRef}).`,
          isCreatorProRequest: true,
        });
      } else if (ev.type === 'creator_store_request') {
        soundEngine.playNotificationPop();
        setStoreRequestsRefreshKey((k) => k + 1);
        setLiveToast({
          id: `csr_${ev.request.id}_${Date.now()}`,
          title: '🪙 Novo Pix da Loja Recebido!',
          subtitle: `${ev.request.nickname} pediu "${ev.request.packageName}" (R$ ${ev.request.priceBrl}).`,
          isCreatorStoreRequest: true,
        });
      } else if (ev.type === 'store_grant_available') {
        void syncServerProStatus(profileRef.current).then((synced) => {
          soundEngine.playVictory();
          setProfile(synced);
          setLiveToast({
            id: `store_ok_${Date.now()}`,
            title: '🎁 Pedido da Loja Liberado!',
            subtitle: `${ev.packageName} creditado automaticamente na sua conta!`,
          });
        });
      } else if (ev.type === 'pro_status_changed' && ev.isPro) {
        void syncServerProStatus(profileRef.current).then((synced) => {
          if (synced.isPro) {
            soundEngine.playVictory();
            setProfile(synced);
            setLiveToast({
              id: `pro_on_${Date.now()}`,
              title: '⚡ Truco PRO Vitalício Liberado!',
              subtitle:
                'O Criador confirmou seu acesso vitalício. Todos os benefícios atuais e futuros já estão ativos!',
            });
          }
        });
      }
    });

    // Check URL ?room=CODE or ?amigo=TRCODE
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam) {
      const cur = profileRef.current;
      multiplayerClient.joinRoom({
        roomCode: roomParam,
        playerId: cur.uid || effectivePlayerId,
        name: cur.settings.nickname,
        avatarId: cur.settings.avatarId,
        isCreator: !cur.isGuest && isCreatorEmail(cur.email),
        isPro: isProAccount(cur),
      });
    }
    const friendParam = params.get('amigo') || params.get('friend');
    if (friendParam && friendParam.trim()) {
      setInitialFriendCode(friendParam.trim().toUpperCase());
      setActiveTab('social');
      window.history.replaceState({}, '', window.location.pathname);
    }

    return unsub;
  }, [applySocialStateSnapshot, effectivePlayerId, showSocialError, showSocialFeedback, updateProfileAndSave]);

  // Auto-hide non-actionable live toasts after 8s
  useEffect(() => {
    if (!liveToast) return;
    const t = window.setTimeout(() => setLiveToast(null), 9000);
    return () => clearTimeout(t);
  }, [liveToast?.id]);

  // Queue timer
  useEffect(() => {
    if (!queueWaiting) {
      setQueueSeconds(0);
      return;
    }
    const id = window.setInterval(() => setQueueSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [queueWaiting]);

  // Local Bot / Hand-Over Loop
  useEffect(() => {
    if (!localMatch) return;
    if (localMatch.mode === 'pass_and_play') {
      if (localMatch.phase === 'hand_over') {
        const delay = getSpeedDelayMs(profile.settings.animSpeed) + 800;
        const t = window.setTimeout(() => {
          setLocalMatch((prev) => (prev && prev.phase === 'hand_over' ? dealNewHandState(prev) : prev));
        }, delay);
        return () => clearTimeout(t);
      }
      return;
    }

    if (localMatch.phase === 'hand_over') {
      const delay = getSpeedDelayMs(profile.settings.animSpeed) + 1600;
      const t = window.setTimeout(() => {
        setLocalMatch((prev) => (prev && prev.phase === 'hand_over' ? dealNewHandState(prev) : prev));
      }, delay);
      return () => clearTimeout(t);
    }

    let botSeat: number | null = null;
    let partnerAdviceSeat: number | null = null;
    if (localMatch.phase === 'playing') {
      if (localMatch.seats[localMatch.turnSeat]?.isBot) botSeat = localMatch.turnSeat;
    } else if (localMatch.phase === 'truco_pending' && localMatch.pendingTruco) {
      const respTeam = localMatch.pendingTruco.respondingTeam;
      const teamHasHuman = localMatch.seats.some((s) => s.team === respTeam && !s.isBot);
      if (!teamHasHuman) {
        const resp = localMatch.seats.find((s) => s.team === respTeam && s.isBot);
        if (resp) botSeat = resp.seatIndex;
      } else if (!localMatch.pendingTruco.partnerProposal) {
        const botPartner = localMatch.seats.find((s) => s.team === respTeam && s.isBot);
        if (botPartner) partnerAdviceSeat = botPartner.seatIndex;
      }
    } else if (localMatch.phase === 'mao_especial_decision' && localMatch.maoEspecialTeam !== null) {
      const maoTeam = localMatch.maoEspecialTeam;
      const teamHasHuman = localMatch.seats.some((s) => s.team === maoTeam && !s.isBot);
      if (!teamHasHuman) {
        const pending = localMatch.seats.find(
          (s) =>
            s.team === maoTeam &&
            s.isBot &&
            localMatch.maoEspecialDecisions[s.seatIndex] === null
        );
        if (pending) botSeat = pending.seatIndex;
      }
    }

    if (partnerAdviceSeat !== null) {
      const pIdx = partnerAdviceSeat;
      const timer = window.setTimeout(() => {
        setLocalMatch((prev) => {
          if (
            !prev ||
            prev.phase !== 'truco_pending' ||
            !prev.pendingTruco ||
            prev.pendingTruco.partnerProposal
          ) {
            return prev;
          }
          const partner = prev.seats[pIdx];
          if (!partner) return prev;
          const evaluation = evaluateBotPartnerTrucoProposal(prev, pIdx);
          soundEngine.playSignalChime();
          return {
            ...prev,
            pendingTruco: {
              ...prev.pendingTruco,
              partnerProposal: {
                seatIndex: pIdx,
                partnerName: partner.name,
                partnerAvatarId: partner.avatarId,
                decision: evaluation.decision,
                message: evaluation.message,
              },
            },
            bubbles: [
              ...prev.bubbles.slice(-4),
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
        });
      }, 750);
      return () => clearTimeout(timer);
    }

    if (botSeat === null) return;
    const seatIdx = botSeat;
    const trickJustFinished =
      localMatch.phase === 'playing' &&
      localMatch.trickCards.length === 0 &&
      (localMatch.lastTrickCards?.length || 0) > 0;
    const extraTrickPause = trickJustFinished
      ? profile.settings.animSpeed === 'turbo'
        ? 300
        : profile.settings.animSpeed === 'rapida'
        ? 600
        : 950
      : 0;
    const delay = getSpeedDelayMs(profile.settings.animSpeed) + extraTrickPause;

    const timer = window.setTimeout(() => {
      setLocalMatch((prev) => {
        if (!prev) return prev;
        const action = decideBotAction(prev, seatIdx);
        if (!action) return prev;
        if (action.type === 'play_card') {
          soundEngine.playCardSnap();
          return applyPlayCard(prev, seatIdx, action.cardId, action.faceDown);
        }
        if (action.type === 'call_truco') {
          return applyCallTruco(prev, seatIdx);
        }
        if (action.type === 'respond_truco') {
          if (action.decision === 'accept') soundEngine.playAccept();
          if (action.decision === 'fold') soundEngine.playFold();
          return applyRespondTruco(prev, seatIdx, action.decision);
        }
        if (action.type === 'mao_especial') {
          return applyMaoEspecialDecision(prev, seatIdx, action.decision);
        }
        return prev;
      });
    }, delay);

    return () => clearTimeout(timer);
  }, [localMatch, profile.settings.animSpeed]);

  const activeMatch = onlineMatch || localMatch;

  // Record stats, XP, coins, achievements & missions when match finishes
  useEffect(() => {
    if (!activeMatch || activeMatch.phase !== 'match_over') return;
    if (activeMatch.mode === 'pass_and_play') return;
    // Spectators do not record match stats/coins
    if (!activeMatch.seats.some((s) => s.playerId === effectivePlayerId)) return;
    const recordKey = `${activeMatch.matchId}_g${activeMatch.series?.gameNumber || 1}`;
    if (recordedMatchIdsRef.current.has(recordKey)) return;
    recordedMatchIdsRef.current.add(recordKey);

    const mySeat =
      activeMatch.seats.find((s) => s.playerId === effectivePlayerId) || activeMatch.seats[0];
    const myTeam = mySeat.team;
    const won = activeMatch.winnerTeam === myTeam;
    const mod = activeMatch.rules.modality;

    const trucosWonInMatch = activeMatch.history.filter(
      (h) => h.winningTeam === myTeam && h.trucoLevel > 1
    ).length;
    const bluffsInMatch = activeMatch.history.filter(
      (h) => h.winningTeam === myTeam && h.blefeAprovado
    ).length;
    const zapsInMatch = activeMatch.history.filter(
      (h) => h.winningTeam === myTeam && h.zapNaCara
    ).length;

    const trucoCallsLostInMatch = activeMatch.history.filter(
      (h) => h.winningTeam !== myTeam && h.trucoLevel > 1
    ).length;
    const partnerIdx = getPartnerSeat(mySeat.seatIndex, activeMatch.rules.format);
    const partnerSeat = partnerIdx !== null ? activeMatch.seats[partnerIdx] : null;

    updateProfileAndSave((prev) => {
      const updateMode = (ms: typeof prev.stats.geral) => {
        const currentStreak = won ? ms.currentStreak + 1 : 0;
        return {
          gamesPlayed: ms.gamesPlayed + 1,
          wins: ms.wins + (won ? 1 : 0),
          losses: ms.losses + (won ? 0 : 1),
          currentStreak,
          bestStreak: Math.max(ms.bestStreak, currentStreak),
          shutouts: ms.shutouts + (won && activeMatch.isShutout ? 1 : 0),
          trucosWon: ms.trucosWon + trucosWonInMatch,
          bluffsWon: ms.bluffsWon + bluffsInMatch,
          zapsNaCara: ms.zapsNaCara + zapsInMatch,
        };
      };

      const nextStats = {
        geral: updateMode(prev.stats.geral),
        paulista: mod === 'paulista' ? updateMode(prev.stats.paulista) : prev.stats.paulista,
        mineiro: mod === 'mineiro' ? updateMode(prev.stats.mineiro) : prev.stats.mineiro,
      };

      let earnedXp = won ? 55 : 20;
      let earnedCoins = won ? 45 : 15;
      if (won && activeMatch.isShutout) {
        earnedXp += 35;
        earnedCoins += 25;
      }
      if (isProAccount(prev)) {
        earnedCoins += Math.round(earnedCoins * 0.25);
      }

      const seasonXpEarned = won ? 45 : 20;
      const curSeason = normalizeSeasonPass(prev.seasonPass, isProAccount(prev));
      const nextSeasonPass = {
        ...curSeason,
        xp: curSeason.xp + seasonXpEarned,
      };

      const achSet = new Set(prev.achievements);
      if (nextStats.geral.wins >= 1) achSet.add('first_win');
      if (nextStats.geral.shutouts >= 1) achSet.add('shutout_12_0');
      if (nextStats.geral.zapsNaCara >= 1) achSet.add('zap_na_cara');
      if (nextStats.geral.bluffsWon >= 1) achSet.add('blefe_mestre');
      if (nextStats.paulista.wins >= 5) achSet.add('paulista_5');
      if (nextStats.mineiro.wins >= 5) achSet.add('mineiro_5');
      if (nextStats.geral.bestStreak >= 3) achSet.add('streak_3');
      if (nextStats.geral.trucosWon >= 10) achSet.add('truco_10');
      if (won && activeMatch.rules.format === '2v2') achSet.add('dupla_sinais');

      const nextMissions = prev.missions.map((m) => {
        let delta = 0;
        if (m.kind === 'play_matches') delta = 1;
        if (m.kind === 'win_any' && won) delta = 1;
        if (m.kind === 'win_truco') delta = trucosWonInMatch;
        if (m.kind === 'zap_cara') delta = zapsInMatch;
        if (m.kind === 'blefe') delta = bluffsInMatch;
        return { ...m, progress: Math.min(m.target, m.progress + delta) };
      });

      const historyLimit = isProAccount(prev) ? 50 : 10;
      const newSummary: MatchHistorySummary = {
        id: recordKey,
        endedAt: Date.now(),
        modality: mod,
        format: activeMatch.rules.format,
        mode: activeMatch.mode,
        won,
        scores: [activeMatch.scores[myTeam], activeMatch.scores[myTeam === 0 ? 1 : 0]],
        isShutout: activeMatch.isShutout,
        trucosWon: trucosWonInMatch,
        bluffsWon: bluffsInMatch,
        zapsNaCara: zapsInMatch,
        partnerName: partnerSeat?.name,
      };
      const nextHistory = [newSummary, ...(prev.matchHistory || [])]
        .filter((item, idx, arr) => arr.findIndex((x) => x.id === item.id) === idx)
        .slice(0, historyLimit);

      const prevProStats = prev.proStats || createEmptyProStats();
      const nextPartnerCounts = { ...(prevProStats.partnerCounts || {}) };
      if (activeMatch.rules.format === '2v2' && partnerSeat) {
        const key = partnerSeat.playerId || partnerSeat.name;
        const cur = nextPartnerCounts[key] || { name: partnerSeat.name, games: 0, wins: 0 };
        nextPartnerCounts[key] = {
          name: partnerSeat.name,
          games: cur.games + 1,
          wins: cur.wins + (won ? 1 : 0),
        };
      }

      const nextProStats = {
        matches2v2: prevProStats.matches2v2 + (activeMatch.rules.format === '2v2' ? 1 : 0),
        wins2v2: prevProStats.wins2v2 + (activeMatch.rules.format === '2v2' && won ? 1 : 0),
        bluffsAttempted: prevProStats.bluffsAttempted + bluffsInMatch + trucoCallsLostInMatch,
        bluffsWon: prevProStats.bluffsWon + bluffsInMatch,
        partnerCounts: nextPartnerCounts,
      };

      return {
        ...prev,
        xp: prev.xp + earnedXp,
        coins: prev.coins + earnedCoins,
        stats: nextStats,
        matchHistory: nextHistory,
        proStats: nextProStats,
        seasonPass: nextSeasonPass,
        achievements: Array.from(achSet),
        missions: nextMissions,
      };
    });
  }, [activeMatch?.matchId, activeMatch?.phase, activeMatch?.series?.gameNumber, effectivePlayerId, updateProfileAndSave]);

  const buildBotSeats = (
    modeRules: MatchRulesConfig,
    oppNameOverride?: string,
    diffOverride?: BotDifficulty
  ): Omit<PlayerSeat, 'hand' | 'cardsCount'>[] => {
    const diff = diffOverride || modeRules.difficulty;
    if (modeRules.format === '1v1') {
      return [
        {
          seatIndex: 0,
          team: 0,
          playerId: effectivePlayerId,
          name: profile.settings.nickname,
          avatarId: profile.settings.avatarId,
          isBot: false,
          isCreator,
          isPro,
          ready: true,
          connected: true,
        },
        {
          seatIndex: 1,
          team: 1,
          playerId: 'bot_1',
          name: oppNameOverride || 'Zé da Vila',
          avatarId: 'raposa_blefe',
          isBot: true,
          difficulty: diff,
          ready: true,
          connected: true,
        },
      ];
    }
    return [
      {
        seatIndex: 0,
        team: 0,
        playerId: effectivePlayerId,
        name: profile.settings.nickname,
        avatarId: profile.settings.avatarId,
        isBot: false,
        isCreator,
        isPro,
        ready: true,
        connected: true,
      },
      {
        seatIndex: 1,
        team: 1,
        playerId: 'bot_1',
        name: oppNameOverride || 'Zé da Vila',
        avatarId: 'raposa_blefe',
        isBot: true,
        difficulty: diff,
        ready: true,
        connected: true,
      },
      {
        seatIndex: 2,
        team: 0,
        playerId: 'bot_2',
        name: 'Parceiro Chico',
        avatarId: 'boteco_chopp',
        isBot: true,
        difficulty: diff,
        ready: true,
        connected: true,
      },
      {
        seatIndex: 3,
        team: 1,
        playerId: 'bot_3',
        name: 'Dona Lúcia',
        avatarId: 'copas_heart',
        isBot: true,
        difficulty: diff,
        ready: true,
        connected: true,
      },
    ];
  };

  const startBotsMatch = (
    mode: GameMode = 'bots',
    oppName?: string,
    diffOverride?: BotDifficulty,
    rulesOverride?: MatchRulesConfig
  ) => {
    soundEngine.unlock();
    const effectiveRules = rulesOverride || rules;
    const match = createInitialMatch({
      matchId: `${mode}_${Date.now()}`,
      mode,
      rules: effectiveRules,
      seats: buildBotSeats(effectiveRules, oppName, diffOverride),
    });
    setLocalMatch(match);
  };

  const startPassAndPlayMatch = () => {
    soundEngine.unlock();
    const seats: Omit<PlayerSeat, 'hand' | 'cardsCount'>[] =
      rules.format === '1v1'
        ? [
            {
              seatIndex: 0,
              team: 0,
              playerId: 'local_0',
              name: profile.settings.nickname || 'Jogador 1',
              avatarId: profile.settings.avatarId,
              isBot: false,
              ready: true,
              connected: true,
            },
            {
              seatIndex: 1,
              team: 1,
              playerId: 'local_1',
              name: 'Jogador 2',
              avatarId: 'fogo_truco',
              isBot: false,
              ready: true,
              connected: true,
            },
          ]
        : [
            {
              seatIndex: 0,
              team: 0,
              playerId: 'local_0',
              name: profile.settings.nickname || 'Jogador 1',
              avatarId: profile.settings.avatarId,
              isBot: false,
              ready: true,
              connected: true,
            },
            {
              seatIndex: 1,
              team: 1,
              playerId: 'local_1',
              name: 'Jogador 2',
              avatarId: 'raposa_blefe',
              isBot: false,
              ready: true,
              connected: true,
            },
            {
              seatIndex: 2,
              team: 0,
              playerId: 'local_2',
              name: 'Jogador 3',
              avatarId: 'boteco_chopp',
              isBot: false,
              ready: true,
              connected: true,
            },
            {
              seatIndex: 3,
              team: 1,
              playerId: 'local_3',
              name: 'Jogador 4',
              avatarId: 'copas_heart',
              isBot: false,
              ready: true,
              connected: true,
            },
          ];

    const match = createInitialMatch({
      matchId: `pnp_${Date.now()}`,
      mode: 'pass_and_play',
      rules,
      seats,
    });
    setLocalMatch(match);
  };

  const startTournament = (tier: 'copa_boteco' | 'copa_campeoes' = 'copa_boteco') => {
    if (tier === 'copa_campeoes' && !isPro) {
      setShowProModal(true);
      return;
    }
    const stages: TournamentState['stages'] =
      tier === 'copa_campeoes'
        ? [
            {
              id: 'oct',
              roundName: 'Oitavas de Final',
              opponentName: 'Esquina do Porto',
              opponentStyle: 'Bot Iniciante · Ritmo solto',
              difficulty: 'iniciante',
              completed: false,
            },
            {
              id: 'qf',
              roundName: 'Quartas de Final',
              opponentName: 'Bar do Tonho',
              opponentStyle: 'Bot Experiente · Jogo seguro',
              difficulty: 'experiente',
              completed: false,
            },
            {
              id: 'sf',
              roundName: 'Semifinal',
              opponentName: 'Clube do Zap',
              opponentStyle: 'Bot Blefeiro · Pressão constante',
              difficulty: 'blefeiro',
              completed: false,
            },
            {
              id: 'cf',
              roundName: 'Final de Conferência',
              opponentName: 'Dupla da Serrinha',
              opponentStyle: 'Bot Experiente · Cálculo fino',
              difficulty: 'experiente',
              completed: false,
            },
            {
              id: 'fn',
              roundName: 'Grande Final',
              opponentName: 'Lenda Invicta PRO',
              opponentStyle: 'Bot Blefeiro · Mestre da virada',
              difficulty: 'blefeiro',
              completed: false,
            },
          ]
        : [
            {
              id: 'qf',
              roundName: 'Quartas de Final',
              opponentName: 'Bar do Tonho',
              opponentStyle: 'Bot Iniciante · Jogo aberto',
              difficulty: 'iniciante',
              completed: false,
            },
            {
              id: 'sf',
              roundName: 'Semifinal',
              opponentName: 'Clube do Zap',
              opponentStyle: 'Bot Experiente · Marcação firme',
              difficulty: 'experiente',
              completed: false,
            },
            {
              id: 'fn',
              roundName: 'Grande Final',
              opponentName: 'Rei da Madrugada',
              opponentStyle: 'Bot Malicioso · Mestre do blefe',
              difficulty: 'blefeiro',
              completed: false,
            },
          ];

    const newT: TournamentState = {
      active: true,
      tier,
      modality: rules.modality,
      format: rules.format,
      currentStage: 0,
      champion: false,
      stages,
    };
    setTournament(newT);
    startBotsMatch('tournament', newT.stages[0].opponentName, newT.stages[0].difficulty, {
      ...rules,
      modality: newT.modality,
      format: newT.format,
      seriesMode: 'single',
    });
  };

  const handleAdvanceTournament = () => {
    if (!tournament) return;
    const idx = tournament.currentStage;
    const updatedStages = tournament.stages.map((s, i) =>
      i === idx ? { ...s, completed: true, won: true } : s
    );
    const isFinalStage = idx >= tournament.stages.length - 1;
    if (isFinalStage) {
      const isChampionsTier = tournament.tier === 'copa_campeoes';
      setTournament({
        ...tournament,
        stages: updatedStages,
        champion: true,
        active: false,
      });
      setLocalMatch(null);
      updateProfileAndSave((prev) => ({
        ...prev,
        xp: prev.xp + (isChampionsTier ? 220 : 120),
        coins: prev.coins + (isChampionsTier ? 180 : 100),
        tournamentWins: prev.tournamentWins + 1,
        achievements: Array.from(new Set([...prev.achievements, 'copa_boteco'])),
      }));
      return;
    }
    const nextIdx = idx + 1;
    setTournament({
      ...tournament,
      stages: updatedStages,
      currentStage: nextIdx,
    });
    const nextStage = updatedStages[nextIdx];
    startBotsMatch('tournament', nextStage.opponentName, nextStage.difficulty, {
      ...rules,
      modality: tournament.modality,
      format: tournament.format,
      seriesMode: 'single',
    });
  };

  const tournamentLabel = useMemo(() => {
    if (localMatch?.mode !== 'tournament' || !tournament) return undefined;
    const prefix = tournament.tier === 'copa_campeoes' ? 'Copa dos Campeões' : 'Copa do Boteco';
    return `${prefix} · ${tournament.stages[tournament.currentStage]?.roundName}`;
  }, [localMatch?.mode, tournament]);

  // Action Dispatchers (Local vs Online)
  const handlePlayCard = (seatIndex: number, cardId: string, faceDown: boolean) => {
    if (onlineMatch && onlineLobby) {
      multiplayerClient.playCard(onlineLobby.roomCode, cardId, faceDown);
    } else {
      setLocalMatch((prev) => (prev ? applyPlayCard(prev, seatIndex, cardId, faceDown) : prev));
    }
  };

  const handleCallTruco = (seatIndex: number) => {
    if (onlineMatch && onlineLobby) {
      multiplayerClient.callTruco(onlineLobby.roomCode);
    } else {
      setLocalMatch((prev) => (prev ? applyCallTruco(prev, seatIndex) : prev));
    }
  };

  const handleRespondTruco = (seatIndex: number, decision: 'accept' | 'fold' | 'raise') => {
    if (onlineMatch && onlineLobby) {
      multiplayerClient.respondTruco(onlineLobby.roomCode, decision);
    } else {
      setLocalMatch((prev) => (prev ? applyRespondTruco(prev, seatIndex, decision) : prev));
    }
  };

  const handleMaoEspecial = (seatIndex: number, decision: 'play' | 'fold') => {
    if (onlineMatch && onlineLobby) {
      multiplayerClient.decideMaoEspecial(onlineLobby.roomCode, decision);
    } else {
      setLocalMatch((prev) => {
        if (!prev) return prev;
        let next = applyMaoEspecialDecision(prev, seatIndex, decision);
        const actor = prev.seats[seatIndex];
        if (decision === 'play' && actor && next.phase === 'mao_especial_decision') {
          const botPartner = next.seats.find(
            (s) =>
              s.team === actor.team &&
              s.isBot &&
              next.maoEspecialDecisions[s.seatIndex] === null
          );
          if (botPartner) {
            next = applyMaoEspecialDecision(next, botPartner.seatIndex, 'play');
          }
        }
        return next;
      });
    }
  };

  const handleSendPhrase = (seatIndex: number, text: string) => {
    if (onlineMatch && onlineLobby) {
      multiplayerClient.sendQuickPhrase(onlineLobby.roomCode, text);
      return;
    }
    if (Date.now() - localChatAtRef.current < 3000) return;
    localChatAtRef.current = Date.now();
    setLocalMatch((prev) => {
      if (!prev) return prev;
      const sender = prev.seats[seatIndex];
      return {
        ...prev,
        bubbles: [
          ...prev.bubbles.slice(-5),
          {
            id: `b_${Date.now()}`,
            seatIndex,
            senderName: sender.name,
            text,
            timestamp: Date.now(),
          },
        ],
      };
    });
  };

  const handleSendReaction = (
    seatIndex: number,
    reaction: { id: string; emoji: string; label: string }
  ) => {
    if (onlineMatch && onlineLobby) {
      multiplayerClient.sendReaction(
        onlineLobby.roomCode,
        reaction.id,
        reaction.emoji,
        reaction.label
      );
      return;
    }
    setLocalMatch((prev) => {
      if (!prev) return prev;
      const sender = prev.seats[seatIndex];
      return {
        ...prev,
        reactions: [
          ...(prev.reactions || []).slice(-5),
          {
            id: `rx_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            seatIndex,
            senderName: sender.name,
            reactionId: reaction.id,
            emoji: reaction.emoji,
            label: reaction.label,
            timestamp: Date.now(),
          },
        ],
      };
    });
  };

  const handleSendSignal = (seatIndex: number, sig: SecretSignalType) => {
    if (onlineMatch && onlineLobby) {
      multiplayerClient.sendSecretSignal(onlineLobby.roomCode, sig);
      return;
    }
    setLocalMatch((prev) => {
      if (!prev || prev.rules.format !== '2v2') return prev;
      const sender = prev.seats[seatIndex];
      const partnerIdx = getPartnerSeat(seatIndex, '2v2');
      const partner = partnerIdx !== null ? prev.seats[partnerIdx] : null;
      const used = (prev.signalsUsedInHand[seatIndex] || 0) + 1;
      const detected = used >= 2 && Math.random() < (used === 2 ? 0.35 : 0.7);

      const labels: Record<SecretSignalType, string> = {
        zap: 'Sinal: Tenho ZAP (♣)',
        copas: 'Sinal: Tenho 7 de Copas (♥)',
        espadilha: 'Sinal: Tenho Espadilha (♠)',
        ouros: 'Sinal: Tenho 7 de Ouros (♦)',
        alta: 'Sinal: Tenho Carta Alta (3/2)',
        fraca: 'Sinal: Mão Fraca',
      };
      const newBubbles = [
        ...prev.bubbles.slice(-4),
        {
          id: `sig_${Date.now()}`,
          seatIndex,
          senderName: sender.name,
          text: labels[sig] || 'Sinal enviado',
          isSignal: true,
          signalType: sig,
          targetTeamOnly: sender.team,
          timestamp: Date.now(),
        },
      ];
      if (partner?.isBot) {
        newBubbles.push({
          id: `sig_bot_${Date.now() + 1}`,
          seatIndex: partner.seatIndex,
          senderName: partner.name,
          text: getPartnerSignalReaction(sig),
          isSignal: true,
          targetTeamOnly: sender.team,
          timestamp: Date.now() + 1,
        });
      }

      return {
        ...prev,
        signalsUsedInHand: { ...prev.signalsUsedInHand, [seatIndex]: used },
        bubbles: newBubbles,
        lastBanner: detected
          ? {
              id: `det_${Date.now()}`,
              type: 'sinal_descoberto',
              title: 'OLHO VIVO!',
              subtitle: 'Adversário percebeu seu sinal repetido na rodada!',
            }
          : prev.lastBanner,
      };
    });
  };

  const handlePurchaseShopItem = (item: ShopItem) => {
    updateProfileAndSave((prev) => {
      const creator = isCreatorAccount(prev);
      if (!creator && prev.coins < item.priceCoins) return prev;
      const nextCoins = creator ? prev.coins : prev.coins - item.priceCoins;
      if (item.category === 'avatar') {
        if (!creator && prev.unlockedAvatars.includes(item.id)) return prev;
        soundEngine.playCoinPurchase();
        return {
          ...prev,
          coins: nextCoins,
          unlockedAvatars: Array.from(new Set([...prev.unlockedAvatars, item.id])),
          settings: { ...prev.settings, avatarId: item.id },
        };
      }
      if (item.category === 'card_back') {
        const backId = item.id as CardBackId;
        if (!creator && prev.unlockedBacks.includes(backId)) return prev;
        soundEngine.playCoinPurchase();
        return {
          ...prev,
          coins: nextCoins,
          unlockedBacks: Array.from(new Set([...prev.unlockedBacks, backId])),
          settings: { ...prev.settings, cardBack: backId },
        };
      }
      if (prev.unlockedReactions.includes(item.id)) return prev;
      soundEngine.playCoinPurchase();
      return {
        ...prev,
        coins: nextCoins,
        unlockedReactions: [...prev.unlockedReactions, item.id],
      };
    });
  };

  const handleClaimShareReward = (): boolean => {
    if ((profile.shareRewardsClaimed || 0) >= SHARE_REWARD_MAX_COUNT) {
      return false;
    }
    soundEngine.playCoinPurchase();
    updateProfileAndSave((prev) => {
      const currentCount = prev.shareRewardsClaimed || 0;
      if (currentCount >= SHARE_REWARD_MAX_COUNT) return prev;
      return {
        ...prev,
        coins: prev.coins + SHARE_REWARD_COINS,
        shareRewardsClaimed: currentCount + 1,
      };
    });
    return true;
  };

  const handleClaimCheckIn = (): { coins: number; xp: number; day: number } | null => {
    const status = getDailyCheckInStatus(profileRef.current);
    if (status.claimedToday) return null;
    const reward = status.nextReward;
    const todayKey = getTodayDateKey();
    soundEngine.playCoinPurchase();
    updateProfileAndSave((prev) => {
      const cur = getDailyCheckInStatus(prev);
      if (cur.claimedToday) return prev;
      const curSeason = normalizeSeasonPass(prev.seasonPass, isProAccount(prev));
      return {
        ...prev,
        coins: prev.coins + cur.nextReward.coins,
        xp: prev.xp + cur.nextReward.xp,
        dailyCheckInStreak: cur.nextDayIndex,
        lastCheckInDate: todayKey,
        seasonPass: {
          ...curSeason,
          xp: curSeason.xp + 20,
        },
      };
    });
    return { coins: reward.coins, xp: reward.xp, day: status.nextDayIndex };
  };

  const handleClaimSeasonTier = (tierNum: number, track: 'free' | 'vip') => {
    const tierDef = SEASON_PASS_TIERS.find((t) => t.tier === tierNum);
    if (!tierDef) return;
    soundEngine.playCoinPurchase();
    updateProfileAndSave((prev) => {
      const creator = isCreatorAccount(prev);
      const isProUser = isProAccount(prev);
      const season = normalizeSeasonPass(prev.seasonPass, isProUser);
      if (!creator && season.xp < tierDef.xpRequired) return prev;
      if (track === 'vip' && !season.vipActive && !creator) return prev;
      const claimedList = track === 'free' ? season.claimedFreeTiers : season.claimedVipTiers;
      if (claimedList.includes(tierNum)) return prev;

      const reward = track === 'free' ? tierDef.freeReward : tierDef.vipReward;
      let nextCoins = prev.coins + (reward.coins || 0);
      let nextAvatars = prev.unlockedAvatars;
      let nextReactions = prev.unlockedReactions;
      let nextRanks = prev.exclusiveRanks;
      let nextActiveRank = prev.activeExclusiveRank;

      if (reward.kind === 'avatar' && reward.itemId && !nextAvatars.includes(reward.itemId)) {
        nextAvatars = [...nextAvatars, reward.itemId];
      } else if (
        reward.kind === 'reaction' &&
        reward.itemId &&
        !nextReactions.includes(reward.itemId)
      ) {
        nextReactions = [...nextReactions, reward.itemId];
      } else if (reward.kind === 'rank' && reward.itemId) {
        if (!nextRanks.includes(reward.itemId)) {
          nextRanks = [...nextRanks, reward.itemId];
        }
        nextActiveRank = nextActiveRank || reward.itemId;
      }

      return {
        ...prev,
        coins: nextCoins,
        unlockedAvatars: nextAvatars,
        unlockedReactions: nextReactions,
        exclusiveRanks: nextRanks,
        activeExclusiveRank: nextActiveRank,
        seasonPass: {
          ...season,
          claimedFreeTiers:
            track === 'free' ? [...season.claimedFreeTiers, tierNum] : season.claimedFreeTiers,
          claimedVipTiers:
            track === 'vip' ? [...season.claimedVipTiers, tierNum] : season.claimedVipTiers,
        },
      };
    });
  };

  const handleSendTableGift = (fromSeat: number, targetSeat: number, giftId: string): boolean => {
    const gift = TABLE_GIFTS.find((g) => g.id === giftId);
    if (!gift) return false;
    const creator = isCreatorAccount(profileRef.current);
    if (!creator && profileRef.current.coins < gift.priceCoins) return false;

    soundEngine.playCoinPurchase();
    if (!creator) {
      updateProfileAndSave((prev) => {
        if (isCreatorAccount(prev)) return prev;
        if (prev.coins < gift.priceCoins) return prev;
        return { ...prev, coins: prev.coins - gift.priceCoins };
      });
    }

    if (onlineMatch && onlineLobby) {
      multiplayerClient.sendTableGift(onlineLobby.roomCode, gift.id, targetSeat);
      return true;
    }

    setLocalMatch((prev) => {
      if (!prev) return prev;
      const sender = prev.seats[fromSeat];
      const target = prev.seats[targetSeat];
      if (!sender || !target) return prev;
      const nextBubbles = [...prev.bubbles.slice(-4)];
      if (target.isBot) {
        nextBubbles.push({
          id: `gift_bot_${Date.now()}`,
          seatIndex: target.seatIndex,
          senderName: target.name,
          text:
            target.team === sender.team
              ? `Valeu pelo ${gift.name}, parceiro! Agora o Zap desce!`
              : `Opa! Obrigado pelo ${gift.name}, mas vou trucar mesmo assim!`,
          timestamp: Date.now(),
        });
      }
      return {
        ...prev,
        gifts: [
          ...(prev.gifts || []).slice(-4),
          {
            id: `gift_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            fromSeat,
            fromName: sender.name,
            targetSeat,
            targetName: target.name,
            giftId: gift.id,
            emoji: gift.emoji,
            name: gift.name,
            message: gift.message,
            timestamp: Date.now(),
          },
        ],
        bubbles: nextBubbles,
      };
    });
    return true;
  };

  const handleClaimMatchBonus = () => {
    if (!activeMatch || activeMatch.phase !== 'match_over') return;
    if (isProAccount(profileRef.current)) return;
    const bonusKey = `${activeMatch.matchId}_g${activeMatch.series?.gameNumber || 1}`;
    if (claimedBonusMatchIdsRef.current.has(bonusKey)) return;
    claimedBonusMatchIdsRef.current.add(bonusKey);
    setMatchBonusTick((n) => n + 1);
    soundEngine.playCoinPurchase();
    updateProfileAndSave((prev) => ({
      ...prev,
      coins: prev.coins + 25,
    }));
  };

  const handleNextSeriesGame = () => {
    if (onlineMatch && onlineLobby) {
      multiplayerClient.nextSeriesGame(onlineLobby.roomCode);
    } else if (localMatch) {
      setLocalMatch((prev) => (prev ? advanceSeriesNextGame(prev) : prev));
    }
  };

  const handleSpectateOnlineRoom = (code: string) => {
    setRoomError('');
    multiplayerClient.joinRoom({
      roomCode: code,
      playerId: effectivePlayerId,
      name: profile.settings.nickname,
      avatarId: profile.settings.avatarId,
      isCreator,
      isPro,
      spectator: true,
    });
  };

  const handleCreatorTriggerImpact = () => {
    if (!isCreator) return;
    soundEngine.unlock();
    const imp: TrucoImpactEvent = {
      id: `creator_test_${Date.now()}`,
      callerSeat: 0,
      callerName: profile.settings.nickname,
      targetValue: 3,
      label: 'TRUCO!',
      isProEffect: true,
    };
    setTestImpact(imp);
    if (!profile.settings.batterySaver) setTestShake(true);
    soundEngine.playTrucoSlam(imp.label, true);
    window.setTimeout(() => setTestShake(false), 550);
    window.setTimeout(() => setTestImpact(null), 2500);
  };

  const handleCreatorToggleModality = () => {
    if (!isCreator) return;
    const nextModality = rules.modality === 'paulista' ? 'mineiro' : 'paulista';
    setRules((r) => ({ ...r, modality: nextModality }));
    if (localMatch) {
      setLocalMatch((prev) =>
        prev
          ? dealNewHandState({
              ...prev,
              rules: { ...prev.rules, modality: nextModality },
            })
          : prev
      );
    }
  };

  const handleCreatorTestScorePreset = (
    preset: 'mao_especial' | 'mao_ferro' | 'custom',
    customScores?: [number, number]
  ) => {
    if (!isCreator) return;
    soundEngine.unlock();
    const threshold = 11;
    const targetScores: [number, number] =
      preset === 'mao_ferro'
        ? [threshold, threshold]
        : preset === 'mao_especial'
        ? [threshold, Math.max(0, threshold - 6)]
        : customScores || [threshold, 0];

    const testRules: MatchRulesConfig = {
      ...rules,
      autoMaoDeFerro: preset === 'mao_ferro' ? true : rules.autoMaoDeFerro,
    };

    const baseMatch = createInitialMatch({
      matchId: `creator_test_${Date.now()}`,
      mode: 'bots',
      rules: testRules,
      seats: buildBotSeats(testRules),
    });

    const configured = dealNewHandState({
      ...baseMatch,
      scores: targetScores,
      handNumber: 0,
    });
    setLocalMatch(configured);
  };

  const handleExitMatch = () => {
    const wasOnlineTournament = onlineMatch?.mode === 'online_tournament';
    if (onlineMatch || onlineLobby) {
      if (onlineLobby) {
        multiplayerClient.leaveRoom(onlineLobby.roomCode);
      }
      setOnlineLobby(null);
      setOnlineMatch(null);
      if (window.location.search.includes('room=')) {
        window.history.replaceState({}, '', window.location.pathname);
      }
    }
    if (wasOnlineTournament) {
      setActiveTab('torneios');
      multiplayerClient.listOnlineTournaments();
    }
    if (localMatch?.mode === 'tournament' && localMatch.phase === 'match_over' && localMatch.winnerTeam !== 0) {
      setTournament((prevT) =>
        prevT
          ? {
              ...prevT,
              active: false,
              stages: prevT.stages.map((s, i) =>
                i === prevT.currentStage ? { ...s, completed: true, won: false } : s
              ),
            }
          : null
      );
    }
    setLocalMatch(null);
  };

  return (
    <ErrorBoundary>
      <div
        className={`${profile.settings.batterySaver ? 'battery-saver' : ''} ${
          testShake ? 'animate-truco-shake' : ''
        }`}
      >
        {!isOnline && (
          <div className="fixed top-2 left-1/2 -translate-x-1/2 z-50 px-3 py-1 rounded-xl bg-amber-500 text-stone-950 text-xs font-bold shadow-lg">
            Modo Offline — Partidas locais disponíveis
          </div>
        )}

        {/* Live Friend & Tournament Notification Banner */}
        {liveToast && (
          <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-md p-3.5 rounded-2xl bg-[#181b20]/95 backdrop-blur-md border border-amber-400/60 shadow-2xl flex flex-col gap-2">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <Bell className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-amber-300">{liveToast.title}</div>
                  <div className="text-xs text-stone-200 leading-snug">{liveToast.subtitle}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLiveToast(null)}
                className="min-h-[32px] min-w-[32px] flex items-center justify-center text-stone-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {liveToast.notification?.kind === 'request_received' &&
              liveToast.notification.requestId && (
                <div className="flex items-center gap-2 pl-6">
                  <button
                    type="button"
                    onClick={() => {
                      multiplayerClient.respondFriendRequest(
                        liveToast.notification!.requestId!,
                        true,
                        effectivePlayerId
                      );
                      setLiveToast(null);
                    }}
                    className="min-h-[36px] px-3 rounded-xl bg-emerald-500 text-stone-950 text-xs font-bold"
                  >
                    Aceitar Amizade
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      multiplayerClient.respondFriendRequest(
                        liveToast.notification!.requestId!,
                        false,
                        effectivePlayerId
                      );
                      setLiveToast(null);
                    }}
                    className="min-h-[36px] px-3 rounded-xl bg-rose-900/70 text-rose-100 text-xs font-bold"
                  >
                    Recusar
                  </button>
                </div>
              )}

            {liveToast.notification?.kind === 'request_accepted' && (
              <div className="flex items-center gap-2 pl-6">
                <button
                  type="button"
                  onClick={() => {
                    const fId = liveToast.notification!.fromId;
                    multiplayerClient.dismissNotification(liveToast.notification!.id);
                    setLiveToast(null);
                    setActiveTab('social');
                    setActiveChatFriendId(fId);
                    multiplayerClient.getChatHistory(fId);
                  }}
                  className="min-h-[36px] px-3 rounded-xl bg-emerald-500 text-stone-950 text-xs font-bold"
                >
                  Conversar Agora
                </button>
              </div>
            )}

            {liveToast.notification?.kind === 'room_invite' &&
              liveToast.notification.roomCode && (
                <div className="flex items-center gap-2 pl-6">
                  <button
                    type="button"
                    onClick={() => {
                      const code = liveToast.notification!.roomCode!;
                      multiplayerClient.dismissNotification(liveToast.notification!.id);
                      setLiveToast(null);
                      multiplayerClient.joinRoom({
                        roomCode: code,
                        playerId: effectivePlayerId,
                        name: profile.settings.nickname,
                        avatarId: profile.settings.avatarId,
                      });
                    }}
                    className="min-h-[36px] px-3 rounded-xl bg-amber-500 text-stone-950 text-xs font-bold"
                  >
                    Entrar na Sala
                  </button>
                </div>
              )}

            {(liveToast.isCreatorProRequest || liveToast.isCreatorStoreRequest) && (
              <div className="flex items-center gap-2 pl-6">
                <button
                  type="button"
                  onClick={() => {
                    setLiveToast(null);
                    setActiveTab('perfil');
                    setOpenCreatorPanelTrigger((n) => n + 1);
                  }}
                  className="min-h-[36px] px-3 rounded-xl bg-amber-400 text-stone-950 text-xs font-extrabold"
                >
                  {liveToast.isCreatorStoreRequest
                    ? 'Abrir Liberação Loja'
                    : 'Abrir Liberação PRO'}
                </button>
              </div>
            )}
          </div>
        )}

        {activeMatch ? (
          <TrucoTable
            match={activeMatch}
            viewerPlayerId={effectivePlayerId}
            settings={profile.settings}
            unlockedReactions={profile.unlockedReactions}
            viewerCoins={profile.coins}
            isProViewer={isPro}
            isCreatorViewer={isCreator}
            onOpenProModal={() => setShowProModal(true)}
            onToggleMute={() =>
              updateProfileAndSave((p) => ({
                ...p,
                settings: { ...p.settings, muted: !p.settings.muted },
              }))
            }
            onOpenRules={() => setShowRulesModal(true)}
            onPlayCard={handlePlayCard}
            onCallTruco={handleCallTruco}
            onRespondTruco={handleRespondTruco}
            onDecideMaoEspecial={handleMaoEspecial}
            onRevealPassAndPlay={() =>
              setLocalMatch((prev) => (prev ? { ...prev, passAndPlayRevealSeat: null } : prev))
            }
            onSendQuickPhrase={handleSendPhrase}
            onSendSecretSignal={handleSendSignal}
            onSendReaction={handleSendReaction}
            onSendTableGift={handleSendTableGift}
            matchBonusClaimed={claimedBonusMatchIdsRef.current.has(
              `${activeMatch.matchId}_g${activeMatch.series?.gameNumber || 1}`
            )}
            onClaimMatchBonus={handleClaimMatchBonus}
            onRematch={() => {
              if (onlineMatch && onlineLobby) {
                multiplayerClient.requestRematch(onlineLobby.roomCode);
              } else if (localMatch) {
                if (localMatch.mode === 'pass_and_play') startPassAndPlayMatch();
                else startBotsMatch(localMatch.mode);
              }
            }}
            onNextSeriesGame={handleNextSeriesGame}
            onExitMatch={handleExitMatch}
            tournamentStageLabel={tournamentLabel}
            onAdvanceTournament={
              localMatch?.mode === 'tournament' ? handleAdvanceTournament : undefined
            }
          />
        ) : onlineLobby ? (
          <LobbyView
            lobby={onlineLobby}
            playerId={effectivePlayerId}
            isCreator={isCreator}
            isPro={isPro}
            friends={friends}
            onInviteFriend={(fId, code) => multiplayerClient.inviteFriendToRoom(fId, code)}
            onToggleReady={() => multiplayerClient.toggleReady(onlineLobby.roomCode)}
            onAddBot={() => multiplayerClient.addBot(onlineLobby.roomCode)}
            onSitEmptySeat={(seatIdx) => multiplayerClient.sitEmptySeat(onlineLobby.roomCode, seatIdx)}
            onRequestSwap={(seatIdx) => multiplayerClient.requestSwap(onlineLobby.roomCode, seatIdx)}
            onRespondSwap={(accept) => multiplayerClient.respondSwap(onlineLobby.roomCode, accept)}
            onSendLobbyPhrase={(text) => multiplayerClient.sendLobbyPhrase(onlineLobby.roomCode, text)}
            onOpenProModal={() => setShowProModal(true)}
            onStartMatch={() => multiplayerClient.startRoomMatch(onlineLobby.roomCode)}
            onLeaveLobby={handleExitMatch}
          />
        ) : (
          <HomeHub
            profile={profile}
            playerId={effectivePlayerId}
            activeTab={activeTab}
            onChangeTab={(tab) => {
              setActiveTab(tab);
              if (tab === 'torneios') multiplayerClient.listOnlineTournaments();
              if (tab === 'social') {
                void fetchSocialState(effectivePlayerId);
              }
            }}
            rules={rules}
            onChangeRules={(patch) => setRules((r) => ({ ...r, ...patch }))}
            onStartBots={() => startBotsMatch('bots')}
            onStartPassAndPlay={startPassAndPlayMatch}
            onStartTournament={startTournament}
            tournament={tournament}
            onContinueTournamentMatch={() => {
              if (!tournament || !tournament.active) return;
              const st = tournament.stages[tournament.currentStage];
              startBotsMatch('tournament', st.opponentName, st.difficulty, {
                ...rules,
                modality: tournament.modality,
                format: tournament.format,
                seriesMode: 'single',
              });
            }}
            onResetTournament={() => setTournament(null)}
            queueWaiting={queueWaiting}
            queueSeconds={queueSeconds}
            onJoinQueue={() => {
              setRoomError('');
              setQueueWaiting(true);
              multiplayerClient.joinQueue({
                playerId: effectivePlayerId,
                name: profile.settings.nickname,
                avatarId: profile.settings.avatarId,
                isCreator,
                isPro,
                modality: rules.modality,
                format: rules.format,
              });
            }}
            onLeaveQueue={() => {
              setQueueWaiting(false);
              multiplayerClient.leaveQueue(effectivePlayerId);
            }}
            onCreateOnlineRoom={(custom) => {
              setRoomError('');
              multiplayerClient.createRoom({
                playerId: effectivePlayerId,
                name: profile.settings.nickname,
                avatarId: profile.settings.avatarId,
                isCreator,
                isPro,
                roomName: custom?.roomName,
                password: custom?.password,
                rules,
              });
            }}
            onJoinOnlineRoom={(code) => {
              setRoomError('');
              multiplayerClient.joinRoom({
                roomCode: code,
                playerId: effectivePlayerId,
                name: profile.settings.nickname,
                avatarId: profile.settings.avatarId,
                isCreator,
                isPro,
              });
            }}
            onSpectateOnlineRoom={handleSpectateOnlineRoom}
            onOpenAuth={() => setShowAuthModal(true)}
            onOpenRules={() => setShowRulesModal(true)}
            onOpenTutorial={() => setShowTutorialModal(true)}
            onOpenProModal={() => setShowProModal(true)}
            onClaimCheckIn={handleClaimCheckIn}
            onUpdateSettings={(patch) =>
              updateProfileAndSave((p) => ({
                ...p,
                settings: { ...p.settings, ...patch },
              }))
            }
            onClaimMission={(missionId) =>
              updateProfileAndSave((p) => {
                const target = p.missions.find((m) => m.id === missionId);
                if (!target || target.claimed || target.progress < target.target) return p;
                soundEngine.playAccept();
                return {
                  ...p,
                  xp: p.xp + target.xpReward,
                  coins: p.coins + 30,
                  missions: p.missions.map((m) =>
                    m.id === missionId ? { ...m, claimed: true } : m
                  ),
                };
              })
            }
            onSelectTheme={(tableTheme) =>
              updateProfileAndSave((p) => ({
                ...p,
                settings: { ...p.settings, tableTheme },
              }))
            }
            onSelectCardBack={(cardBack) =>
              updateProfileAndSave((p) => ({
                ...p,
                settings: { ...p.settings, cardBack },
              }))
            }
            onSelectExclusiveRank={(rank) =>
              updateProfileAndSave((p) => ({
                ...p,
                activeExclusiveRank: rank,
              }))
            }
            onPurchaseShopItem={handlePurchaseShopItem}
            onResetStats={() =>
              updateProfileAndSave((p) => ({
                ...p,
                stats: createEmptyStats(),
              }))
            }
            roomError={roomError}
            onlineTournaments={onlineTournaments}
            onCreateOnlineTournament={(params) =>
              multiplayerClient.createOnlineTournament({
                playerId: effectivePlayerId,
                name: profile.settings.nickname,
                avatarId: profile.settings.avatarId,
                title: params.title,
                modality: params.modality,
                format: params.format,
              })
            }
            onJoinOnlineTournament={(tournamentId) =>
              multiplayerClient.joinOnlineTournament({
                tournamentId,
                playerId: effectivePlayerId,
                name: profile.settings.nickname,
                avatarId: profile.settings.avatarId,
              })
            }
            onStartOnlineTournament={(tournamentId) =>
              multiplayerClient.startOnlineTournament(tournamentId, effectivePlayerId)
            }
            socialMe={effectiveSocialMe}
            friends={friends}
            blockedUsers={blockedUsers}
            incomingRequests={incomingRequests}
            outgoingRequests={outgoingRequests}
            notifications={notifications}
            searchResults={searchResults}
            socialError={socialError}
            socialFeedback={socialFeedback}
            initialFriendCode={initialFriendCode}
            activeChatFriendId={activeChatFriendId}
            chatMessages={activeChatFriendId ? chatByFriend[activeChatFriendId] || [] : []}
            onSelectChatFriend={(friendId) => {
              setActiveChatFriendId(friendId);
              if (friendId) multiplayerClient.getChatHistory(friendId, effectivePlayerId);
            }}
            onSearchUsers={async (query) => {
              try {
                const res = await fetch('/api/social/search', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ socialId: effectivePlayerId, query }),
                });
                if (res.ok) {
                  const data = (await res.json()) as { results?: SocialUserDirectoryItem[] };
                  if (Array.isArray(data.results)) {
                    setSearchResults(data.results);
                    return;
                  }
                }
              } catch {
                // Fallback to WS
              }
              multiplayerClient.searchUsers(effectivePlayerId, query);
            }}
            onAddFriendByCode={async (code) => {
              const trimmed = code.trim();
              if (!trimmed) {
                showSocialError('Digite o código de amizade do jogador (ex: TR4766).');
                return;
              }
              const rankTitle =
                profile.activeExclusiveRank || getRankForXp(profile.xp).current.title;
              try {
                const res = await fetch('/api/social/add-by-code', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    socialId: effectivePlayerId,
                    nickname: profile.settings.nickname,
                    avatarId: profile.settings.avatarId,
                    rankTitle,
                    code: trimmed,
                  }),
                });
                const data = (await res.json()) as {
                  ok?: boolean;
                  message?: string;
                  error?: string;
                  state?: Parameters<typeof applySocialStateSnapshot>[0];
                };
                if (data.state) applySocialStateSnapshot(data.state);
                if (!res.ok) {
                  showSocialError(data.error || 'Não foi possível adicionar esse código.');
                } else {
                  showSocialFeedback(data.message || 'Pedido de amizade enviado!');
                }
                return;
              } catch {
                // Fallback to WS
              }
              multiplayerClient.addFriendByCode(trimmed, effectivePlayerId);
            }}
            onSendFriendRequest={async (targetSocialId) => {
              const rankTitle =
                profile.activeExclusiveRank || getRankForXp(profile.xp).current.title;
              try {
                const res = await fetch('/api/social/request', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    socialId: effectivePlayerId,
                    nickname: profile.settings.nickname,
                    avatarId: profile.settings.avatarId,
                    rankTitle,
                    targetSocialId,
                  }),
                });
                const data = (await res.json()) as {
                  ok?: boolean;
                  message?: string;
                  error?: string;
                  state?: Parameters<typeof applySocialStateSnapshot>[0];
                };
                if (data.state) applySocialStateSnapshot(data.state);
                if (!res.ok) {
                  showSocialError(data.error || 'Não foi possível enviar o pedido.');
                } else {
                  showSocialFeedback(data.message || 'Pedido de amizade enviado!');
                }
                return;
              } catch {
                // Fallback to WS
              }
              multiplayerClient.sendFriendRequest(targetSocialId, effectivePlayerId);
            }}
            onRespondFriendRequest={async (requestId, accept) => {
              try {
                const res = await fetch('/api/social/respond', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    socialId: effectivePlayerId,
                    requestId,
                    accept,
                  }),
                });
                const data = (await res.json()) as {
                  ok?: boolean;
                  state?: Parameters<typeof applySocialStateSnapshot>[0];
                };
                if (data.state) applySocialStateSnapshot(data.state);
                if (res.ok) {
                  showSocialFeedback(
                    accept ? 'Amizade confirmada! Agora vocês podem jogar e conversar.' : 'Pedido recusado.'
                  );
                  return;
                }
              } catch {
                // Fallback to WS
              }
              multiplayerClient.respondFriendRequest(requestId, accept, effectivePlayerId);
            }}
            onDismissNotification={(notificationId) =>
              multiplayerClient.dismissNotification(notificationId, effectivePlayerId)
            }
            onBlockUser={(targetId) => multiplayerClient.blockUser(targetId, effectivePlayerId)}
            onUnblockUser={(targetId) => multiplayerClient.unblockUser(targetId, effectivePlayerId)}
            onInviteFriendToRoom={(friendId, roomCode) =>
              multiplayerClient.inviteFriendToRoom(friendId, roomCode, effectivePlayerId)
            }
            onSendChatMessage={(payload) =>
              multiplayerClient.sendChatMessage({ ...payload, socialId: effectivePlayerId })
            }
            onEditChatMessage={(recipientId, messageId, text) =>
              multiplayerClient.editChatMessage(recipientId, messageId, text, effectivePlayerId)
            }
            onDeleteChatMessage={(recipientId, messageId) =>
              multiplayerClient.deleteChatMessage(recipientId, messageId, effectivePlayerId)
            }
            onCreatorTriggerImpact={handleCreatorTriggerImpact}
            onCreatorTestScorePreset={handleCreatorTestScorePreset}
            onCreatorToggleModality={handleCreatorToggleModality}
            onClaimShareReward={handleClaimShareReward}
            onOpenStorePackage={(pkgId) => setStorePixPkg(pkgId)}
            onClaimSeasonTier={handleClaimSeasonTier}
            pendingProCount={pendingProCount}
            pendingStoreCount={pendingStoreCount}
            proRequestsRefreshKey={proRequestsRefreshKey}
            storeRequestsRefreshKey={storeRequestsRefreshKey}
            openCreatorPanelTrigger={openCreatorPanelTrigger}
            onCreatorRequestsUpdated={(reqs) =>
              setPendingProCount(reqs.filter((r) => r.status === 'pending').length)
            }
            onCreatorStoreRequestsUpdated={(reqs) =>
              setPendingStoreCount(reqs.filter((r) => r.status === 'pending').length)
            }
          />
        )}

        <TrucoImpactOverlay impact={testImpact} batterySaver={profile.settings.batterySaver} />

        <AuthModal
          open={showAuthModal}
          profile={profile}
          onClose={() => setShowAuthModal(false)}
          onLoginEmail={async (email, password, importGuest) => {
            const res = await loginWithEmail(email, password, profile, importGuest);
            setProfile(res.profile);
            return res.notice;
          }}
          onRegisterEmail={async (email, password, nickname, importGuest) => {
            const res = await registerWithEmail(email, password, nickname, profile, importGuest);
            setProfile(res.profile);
            return res.notice;
          }}
          onLoginGoogle={async (importGuest) => {
            const res = await loginWithGoogle(profile, importGuest);
            setProfile(res.profile);
            return res.notice;
          }}
          onRecoverPassword={recoverPassword}
          onResetServerPassword={completeServerResetPassword}
          onLogout={async () => {
            const guest = await logoutAccount();
            setProfile(guest);
          }}
        />

        <RulesModal open={showRulesModal} onClose={() => setShowRulesModal(false)} />

        <InteractiveTutorialModal
          open={showTutorialModal}
          onClose={() => setShowTutorialModal(false)}
          onFinishStartMatch={() => startBotsMatch('bots')}
        />

        <ProUpgradeModal
          open={showProModal}
          profile={profile}
          onClose={() => setShowProModal(false)}
          onOpenAuth={() => setShowAuthModal(true)}
          onRequestActivation={async (receiptRef) => {
            const res = await requestProActivation(receiptRef, {
              uid: effectivePlayerId,
              email: profile.email || '',
              nickname: profile.settings.nickname,
              xp: profile.xp,
              rankTitle: getRankForXp(profile.xp).current.title,
              gamesPlayed: profile.stats.geral.gamesPlayed,
              wins: profile.stats.geral.wins,
            });
            updateProfileAndSave((prev) => ({
              ...prev,
              proPendingReceipt: receiptRef || 'Solicitado via Pix',
            }));
            return res;
          }}
          onRedeemCode={async (code) => {
            const res = await redeemProCode(code);
            soundEngine.playVictory();
            updateProfileAndSave((prev) => ({
              ...(res.profile || prev),
              isPro: true,
              proActivatedAt: res.proActivatedAt || Date.now(),
              proPendingReceipt: null,
            }));
          }}
        />

        <StorePixModal
          open={storePixPkg !== null}
          packageId={storePixPkg || 'coins_1000'}
          profile={profile}
          onClose={() => setStorePixPkg(null)}
          onOpenAuth={() => setShowAuthModal(true)}
          onSelectPackage={(pkgId) => setStorePixPkg(pkgId)}
          onRequestPix={async (packageId, receiptRef) => {
            return requestStorePixActivation(
              packageId,
              receiptRef,
              profile.settings.nickname
            );
          }}
          onRedeemCode={async (code) => {
            const res = await redeemStoreCode(code);
            soundEngine.playVictory();
            updateProfileAndSave((prev) => {
              const season = normalizeSeasonPass(
                prev.seasonPass,
                isProAccount(prev) || res.grantedSeasonVip
              );
              return {
                ...prev,
                coins: prev.coins + (res.grantedCoins || 0),
                seasonPass: {
                  ...season,
                  vipActive: season.vipActive || res.grantedSeasonVip,
                },
              };
            });
            return res;
          }}
        />

        {/* Password-protected Private Room Prompt */}
        {roomPasswordPrompt && (
          <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                multiplayerClient.joinRoom({
                  roomCode: roomPasswordPrompt.roomCode,
                  playerId: effectivePlayerId,
                  name: profile.settings.nickname,
                  avatarId: profile.settings.avatarId,
                  isCreator,
                  isPro,
                  password: roomPasswordInput,
                });
              }}
              className="w-full max-w-sm rounded-3xl bg-[#181b20] border border-amber-400/45 p-5 space-y-3 shadow-2xl"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-amber-300 font-display font-bold text-base">
                  <Lock className="w-4 h-4" />
                  <span>{roomPasswordPrompt.roomName || `Sala ${roomPasswordPrompt.roomCode}`}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setRoomPasswordPrompt(null);
                    setRoomPasswordInput('');
                  }}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center text-stone-400 hover:text-white"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-stone-300">
                Esta sala privada é protegida por senha. Digite a senha para entrar.
              </p>
              {roomError && (
                <div className="p-2 rounded-lg bg-rose-950/70 border border-rose-500/40 text-xs text-rose-200">
                  {roomError}
                </div>
              )}
              <input
                type="password"
                required
                autoFocus
                value={roomPasswordInput}
                onChange={(e) => setRoomPasswordInput(e.target.value)}
                placeholder="Senha da sala"
                className="w-full h-11 px-3 rounded-xl bg-black/50 border border-white/15 text-sm text-white"
              />
              <button
                type="submit"
                className="min-h-[46px] w-full rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-display font-extrabold text-sm"
              >
                Entrar na Sala
              </button>
            </form>
          </div>
        )}
      </div>
    </ErrorBoundary>
  );
}
