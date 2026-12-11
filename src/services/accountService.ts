import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebaseClient.ts';
import {
  LeaderboardEntry,
  ProPendingRequestItem,
  ProRegistrationSnapshot,
  StorePackageId,
  StorePixRequestItem,
  UserProfileState,
} from '../types/truco.ts';
import {
  computeUnlocksForProfile,
  createEmptyProStats,
  createGuestProfile,
  generateDailyMissions,
  getRankForXp,
  getTodayDateKey,
  isCreatorAccount,
  isCreatorEmail,
  mergeCreatorExclusiveRanks,
  normalizeSeasonPass,
  SHARE_REWARD_MAX_COUNT,
} from '../engine/progression.ts';

// Token kept exclusively in JS memory (never in localStorage)
let serverBearerToken: string | null = null;
let serverUserMode = false;
let authActionInProgress = false;

export interface AuthActionResult {
  profile: UserProfileState;
  notice?: string;
  previewResetCode?: string;
}

function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function translateAuthError(err: unknown): Error {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/email-already-in-use':
      return new Error('Este e-mail já está cadastrado. Use a aba Entrar ou recupere sua senha.');
    case 'auth/invalid-email':
      return new Error('Digite um endereço de e-mail válido.');
    case 'auth/weak-password':
      return new Error('A senha precisa ter pelo menos 6 caracteres.');
    case 'auth/user-not-found':
      return new Error('Nenhuma conta encontrada com este e-mail.');
    case 'auth/wrong-password':
      return new Error('Senha incorreta. Confira ou use a aba Recuperar.');
    case 'auth/invalid-credential':
    case 'auth/invalid-login-credentials':
      return new Error('E-mail ou senha incorretos.');
    case 'auth/too-many-requests':
      return new Error('Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.');
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return new Error('Login com Google cancelado.');
    case 'auth/popup-blocked':
      return new Error('O navegador bloqueou a janela do Google. Permita pop-ups e tente novamente.');
    case 'auth/unauthorized-domain':
      return new Error('Domínio não autorizado para login Google neste ambiente. Entre com e-mail e senha.');
    case 'auth/network-request-failed':
      return new Error('Falha de conexão. Verifique sua internet e tente novamente.');
    case 'auth/user-disabled':
      return new Error('Esta conta está desativada.');
    default:
      if (err instanceof Error && err.message && !err.message.startsWith('Firebase:')) {
        return err;
      }
      return new Error('Não foi possível concluir a autenticação. Confira seus dados e tente novamente.');
  }
}

async function fetchServerProfileWithToken(token: string): Promise<UserProfileState | null> {
  try {
    const res = await fetch('/api/profile', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { profile?: UserProfileState };
    return data.profile || null;
  } catch {
    return null;
  }
}

async function saveServerProfileWithToken(token: string, profile: UserProfileState): Promise<void> {
  try {
    await fetch('/api/profile', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ profile }),
    });
  } catch {
    // Ignore transient network failures
  }
}

function mergeWithGuest(loaded: UserProfileState, guest: UserProfileState, importGuest: boolean): UserProfileState {
  if (!importGuest) return loaded;
  const xp = loaded.xp + guest.xp;
  const mergedStats = {
    geral: {
      gamesPlayed: loaded.stats.geral.gamesPlayed + guest.stats.geral.gamesPlayed,
      wins: loaded.stats.geral.wins + guest.stats.geral.wins,
      losses: loaded.stats.geral.losses + guest.stats.geral.losses,
      currentStreak: guest.stats.geral.currentStreak || loaded.stats.geral.currentStreak,
      bestStreak: Math.max(loaded.stats.geral.bestStreak, guest.stats.geral.bestStreak),
      shutouts: loaded.stats.geral.shutouts + guest.stats.geral.shutouts,
      trucosWon: loaded.stats.geral.trucosWon + guest.stats.geral.trucosWon,
      bluffsWon: loaded.stats.geral.bluffsWon + guest.stats.geral.bluffsWon,
      zapsNaCara: loaded.stats.geral.zapsNaCara + guest.stats.geral.zapsNaCara,
    },
    paulista: {
      gamesPlayed: loaded.stats.paulista.gamesPlayed + guest.stats.paulista.gamesPlayed,
      wins: loaded.stats.paulista.wins + guest.stats.paulista.wins,
      losses: loaded.stats.paulista.losses + guest.stats.paulista.losses,
      currentStreak: guest.stats.paulista.currentStreak || loaded.stats.paulista.currentStreak,
      bestStreak: Math.max(loaded.stats.paulista.bestStreak, guest.stats.paulista.bestStreak),
      shutouts: loaded.stats.paulista.shutouts + guest.stats.paulista.shutouts,
      trucosWon: loaded.stats.paulista.trucosWon + guest.stats.paulista.trucosWon,
      bluffsWon: loaded.stats.paulista.bluffsWon + guest.stats.paulista.bluffsWon,
      zapsNaCara: loaded.stats.paulista.zapsNaCara + guest.stats.paulista.zapsNaCara,
    },
    mineiro: {
      gamesPlayed: loaded.stats.mineiro.gamesPlayed + guest.stats.mineiro.gamesPlayed,
      wins: loaded.stats.mineiro.wins + guest.stats.mineiro.wins,
      losses: loaded.stats.mineiro.losses + guest.stats.mineiro.losses,
      currentStreak: guest.stats.mineiro.currentStreak || loaded.stats.mineiro.currentStreak,
      bestStreak: Math.max(loaded.stats.mineiro.bestStreak, guest.stats.mineiro.bestStreak),
      shutouts: loaded.stats.mineiro.shutouts + guest.stats.mineiro.shutouts,
      trucosWon: loaded.stats.mineiro.trucosWon + guest.stats.mineiro.trucosWon,
      bluffsWon: loaded.stats.mineiro.bluffsWon + guest.stats.mineiro.bluffsWon,
      zapsNaCara: loaded.stats.mineiro.zapsNaCara + guest.stats.mineiro.zapsNaCara,
    },
  };
  const mergedAchievements = Array.from(new Set([...loaded.achievements, ...guest.achievements]));
  const creatorAuto = isCreatorEmail(loaded.email);
  const effectiveIsPro = Boolean(loaded.isPro) || creatorAuto;
  const maxHist = effectiveIsPro ? 50 : 10;
  const combinedHistory = [...(loaded.matchHistory || []), ...(guest.matchHistory || [])]
    .filter((item, idx, arr) => arr.findIndex((x) => x.id === item.id) === idx)
    .sort((a, b) => b.endedAt - a.endedAt)
    .slice(0, maxHist);

  const combinedPartnerCounts = { ...(loaded.proStats?.partnerCounts || {}) };
  for (const [k, v] of Object.entries(guest.proStats?.partnerCounts || {})) {
    const cur = combinedPartnerCounts[k];
    combinedPartnerCounts[k] = cur
      ? { name: v.name || cur.name, games: cur.games + v.games, wins: cur.wins + v.wins }
      : v;
  }

  const combined: UserProfileState = {
    ...loaded,
    isPro: effectiveIsPro,
    proActivatedAt: loaded.proActivatedAt || (creatorAuto ? Date.now() : null),
    xp,
    coins: Math.max(loaded.coins, guest.coins),
    stats: mergedStats,
    matchHistory: combinedHistory,
    proStats: {
      matches2v2: (loaded.proStats?.matches2v2 || 0) + (guest.proStats?.matches2v2 || 0),
      wins2v2: (loaded.proStats?.wins2v2 || 0) + (guest.proStats?.wins2v2 || 0),
      bluffsAttempted:
        (loaded.proStats?.bluffsAttempted || 0) + (guest.proStats?.bluffsAttempted || 0),
      bluffsWon: (loaded.proStats?.bluffsWon || 0) + (guest.proStats?.bluffsWon || 0),
      partnerCounts: combinedPartnerCounts,
    },
    achievements: mergedAchievements,
    unlockedAvatars: Array.from(
      new Set([...(loaded.unlockedAvatars || []), ...(guest.unlockedAvatars || [])])
    ),
    unlockedReactions: Array.from(
      new Set([...(loaded.unlockedReactions || []), ...(guest.unlockedReactions || [])])
    ),
    exclusiveRanks: mergeCreatorExclusiveRanks(
      Array.from(new Set([...(loaded.exclusiveRanks || []), ...(guest.exclusiveRanks || [])])),
      creatorAuto
    ),
    activeExclusiveRank: loaded.activeExclusiveRank || guest.activeExclusiveRank,
    tournamentWins: loaded.tournamentWins + guest.tournamentWins,
    onlineTournamentWins: (loaded.onlineTournamentWins || 0) + (guest.onlineTournamentWins || 0),
    shareRewardsClaimed: Math.min(
      SHARE_REWARD_MAX_COUNT,
      Math.max(loaded.shareRewardsClaimed || 0, guest.shareRewardsClaimed || 0)
    ),
    seasonPass: normalizeSeasonPass(
      {
        ...(loaded.seasonPass || {}),
        xp: (loaded.seasonPass?.xp || 0) + (guest.seasonPass?.xp || 0),
        vipActive: Boolean(loaded.seasonPass?.vipActive) || effectiveIsPro,
      },
      effectiveIsPro
    ),
  };
  const unlocks = computeUnlocksForProfile(combined);
  combined.unlockedThemes = unlocks.unlockedThemes;
  combined.unlockedBacks = unlocks.unlockedBacks;
  combined.unlockedAvatars = unlocks.unlockedAvatars;
  combined.unlockedReactions = unlocks.unlockedReactions;
  if (!unlocks.unlockedThemes.includes(combined.settings.tableTheme)) {
    combined.settings = { ...combined.settings, tableTheme: 'verde_classico' };
  }
  if (!unlocks.unlockedBacks.includes(combined.settings.cardBack)) {
    combined.settings = { ...combined.settings, cardBack: 'classico' };
  }
  if (!unlocks.unlockedAvatars.includes(combined.settings.avatarId)) {
    combined.settings = { ...combined.settings, avatarId: 'zap_clubs' };
  }
  return combined;
}

async function loadFromFirestore(user: User, fallbackGuest: UserProfileState): Promise<UserProfileState> {
  if (!user.emailVerified) {
    const today = getTodayDateKey();
    try {
      const idToken = await user.getIdToken();
      const serverProfile = await fetchServerProfileWithToken(idToken);
      if (serverProfile) {
        const creatorAuto = isCreatorEmail(user.email || serverProfile.email);
        const normalized: UserProfileState = {
          ...serverProfile,
          uid: user.uid,
          email: user.email || serverProfile.email,
          isGuest: false,
          isPro: Boolean(serverProfile.isPro) || creatorAuto,
          proActivatedAt: serverProfile.proActivatedAt || (creatorAuto ? Date.now() : null),
          exclusiveRanks: mergeCreatorExclusiveRanks(serverProfile.exclusiveRanks, creatorAuto),
          seasonPass: normalizeSeasonPass(
            serverProfile.seasonPass,
            Boolean(serverProfile.isPro) || creatorAuto
          ),
          missionsDate: today,
          missions:
            serverProfile.missionsDate === today && Array.isArray(serverProfile.missions)
              ? serverProfile.missions
              : generateDailyMissions(today),
        };
        const unlocks = computeUnlocksForProfile(normalized);
        normalized.unlockedThemes = unlocks.unlockedThemes;
        normalized.unlockedBacks = unlocks.unlockedBacks;
        normalized.unlockedAvatars = unlocks.unlockedAvatars;
        normalized.unlockedReactions = unlocks.unlockedReactions;
        if (!unlocks.unlockedThemes.includes(normalized.settings.tableTheme)) {
          normalized.settings = { ...normalized.settings, tableTheme: 'verde_classico' };
        }
        if (!unlocks.unlockedBacks.includes(normalized.settings.cardBack)) {
          normalized.settings = { ...normalized.settings, cardBack: 'classico' };
        }
        if (!unlocks.unlockedAvatars.includes(normalized.settings.avatarId)) {
          normalized.settings = { ...normalized.settings, avatarId: 'zap_clubs' };
        }
        return normalized;
      }
    } catch {
      // Fallback to basic profile below
    }
    const creatorAuto = isCreatorEmail(user.email);
    const initialNick =
      user.displayName?.trim() ||
      (fallbackGuest.settings.nickname && fallbackGuest.settings.nickname !== 'Jogador'
        ? fallbackGuest.settings.nickname
        : user.email?.split('@')[0] || 'Jogador');
    const baseUnverified: UserProfileState = {
      ...fallbackGuest,
      uid: user.uid,
      email: user.email,
      isGuest: false,
      isPro: fallbackGuest.isPro || creatorAuto,
      proActivatedAt: fallbackGuest.proActivatedAt || (creatorAuto ? Date.now() : null),
      exclusiveRanks: mergeCreatorExclusiveRanks(fallbackGuest.exclusiveRanks, creatorAuto),
      seasonPass: normalizeSeasonPass(
        fallbackGuest.seasonPass,
        Boolean(fallbackGuest.isPro) || creatorAuto
      ),
      settings: {
        ...fallbackGuest.settings,
        nickname: initialNick.slice(0, 24),
      },
    };
    const unlocks = computeUnlocksForProfile(baseUnverified);
    baseUnverified.unlockedThemes = unlocks.unlockedThemes;
    baseUnverified.unlockedBacks = unlocks.unlockedBacks;
    baseUnverified.unlockedAvatars = unlocks.unlockedAvatars;
    baseUnverified.unlockedReactions = unlocks.unlockedReactions;
    return baseUnverified;
  }
  const publicRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'state');
  let publicSnap;
  let privateSnap;
  try {
    publicSnap = await getDoc(publicRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${user.uid}`);
  }
  try {
    privateSnap = await getDoc(privateRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${user.uid}/private/state`);
  }

  const today = getTodayDateKey();
  const base = createGuestProfile();
  if (publicSnap.exists() && privateSnap.exists()) {
    const pub = publicSnap.data();
    const priv = privateSnap.data();
    const missionsDate = priv.missionsDate === today ? today : today;
    const missions =
      priv.missionsDate === today && Array.isArray(priv.missions)
        ? priv.missions
        : generateDailyMissions(today);
    const statsRaw = priv.statsJson || {};
    const resolvedEmail = user.email || priv.email || null;
    const isPro = Boolean(statsRaw.isPro) || isCreatorEmail(resolvedEmail);
    const loaded: UserProfileState = {
      uid: user.uid,
      email: resolvedEmail,
      isGuest: false,
      isPro,
      proActivatedAt:
        typeof statsRaw.proActivatedAt === 'number'
          ? statsRaw.proActivatedAt
          : isPro
          ? Date.now()
          : null,
      proPendingReceipt:
        typeof statsRaw.proPendingReceipt === 'string' ? statsRaw.proPendingReceipt : null,
      xp: typeof pub.xp === 'number' ? pub.xp : 0,
      coins: typeof priv.settings?.coins === 'number' ? priv.settings.coins : 100,
      stats: statsRaw.geral ? statsRaw : base.stats,
      matchHistory: Array.isArray(statsRaw.matchHistory)
        ? statsRaw.matchHistory.slice(0, isPro ? 50 : 10)
        : [],
      proStats:
        statsRaw.proStats && typeof statsRaw.proStats === 'object'
          ? { ...createEmptyProStats(), ...statsRaw.proStats }
          : createEmptyProStats(),
      achievements: Array.isArray(priv.achievements) ? priv.achievements : [],
      missions,
      missionsDate,
      settings: {
        ...base.settings,
        ...(priv.settings || {}),
        nickname: pub.nickname || base.settings.nickname,
        avatarId: pub.avatarId || base.settings.avatarId,
      },
      unlockedThemes: Array.isArray(priv.unlockedThemes) ? priv.unlockedThemes : base.unlockedThemes,
      unlockedBacks: Array.isArray(priv.unlockedBacks) ? priv.unlockedBacks : base.unlockedBacks,
      unlockedAvatars: Array.isArray(priv.settings?.unlockedAvatars)
        ? priv.settings.unlockedAvatars
        : base.unlockedAvatars,
      unlockedReactions: Array.isArray(priv.settings?.unlockedReactions)
        ? priv.settings.unlockedReactions
        : base.unlockedReactions,
      exclusiveRanks: mergeCreatorExclusiveRanks(
        Array.isArray(priv.settings?.exclusiveRanks) ? priv.settings.exclusiveRanks : [],
        isCreatorEmail(resolvedEmail)
      ),
      activeExclusiveRank:
        typeof priv.settings?.activeExclusiveRank === 'string'
          ? priv.settings.activeExclusiveRank
          : null,
      tournamentWins: Number(priv.settings?.tournamentWins || 0),
      onlineTournamentWins: Number(priv.settings?.onlineTournamentWins || 0),
      shareRewardsClaimed: Math.min(
        SHARE_REWARD_MAX_COUNT,
        Math.max(0, Number(priv.settings?.shareRewardsClaimed || 0))
      ),
      dailyCheckInStreak: Math.max(0, Math.min(7, Number(priv.settings?.dailyCheckInStreak || 0))),
      lastCheckInDate:
        typeof priv.settings?.lastCheckInDate === 'string' ? priv.settings.lastCheckInDate : null,
      seasonPass: normalizeSeasonPass(statsRaw.seasonPass, isPro),
    };
    const unlocks = computeUnlocksForProfile(loaded);
    loaded.unlockedThemes = unlocks.unlockedThemes;
    loaded.unlockedBacks = unlocks.unlockedBacks;
    loaded.unlockedAvatars = unlocks.unlockedAvatars;
    loaded.unlockedReactions = unlocks.unlockedReactions;
    if (!unlocks.unlockedThemes.includes(loaded.settings.tableTheme)) {
      loaded.settings.tableTheme = 'verde_classico';
    }
    if (!unlocks.unlockedBacks.includes(loaded.settings.cardBack)) {
      loaded.settings.cardBack = 'classico';
    }
    if (!unlocks.unlockedAvatars.includes(loaded.settings.avatarId)) {
      loaded.settings.avatarId = 'zap_clubs';
    }
    return loaded;
  }

  const creatorAuto = isCreatorEmail(user.email);
  const freshBase: UserProfileState = {
    ...base,
    uid: user.uid,
    email: user.email,
    isGuest: false,
    isPro: creatorAuto,
    proActivatedAt: creatorAuto ? Date.now() : null,
    exclusiveRanks: mergeCreatorExclusiveRanks(base.exclusiveRanks, creatorAuto),
    seasonPass: normalizeSeasonPass(base.seasonPass, creatorAuto),
    settings: {
      ...base.settings,
      nickname: (user.displayName || user.email?.split('@')[0] || 'Jogador').slice(0, 24),
    },
  };
  const freshUnlocks = computeUnlocksForProfile(freshBase);
  freshBase.unlockedThemes = freshUnlocks.unlockedThemes;
  freshBase.unlockedBacks = freshUnlocks.unlockedBacks;
  freshBase.unlockedAvatars = freshUnlocks.unlockedAvatars;
  freshBase.unlockedReactions = freshUnlocks.unlockedReactions;
  await saveToFirestore(freshBase, true);
  return freshBase;
}

async function saveToFirestore(profile: UserProfileState, isNew = false): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified || !profile.uid) return;
  const publicRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'state');
  const rank = getRankForXp(profile.xp);

  const pubSnap = isNew ? null : await getDoc(publicRef);
  const existsPub = pubSnap ? pubSnap.exists() : false;

  const cleanNickname = (profile.settings.nickname || 'Jogador').trim().slice(0, 24) || 'Jogador';
  const cleanAvatar = /^[a-zA-Z0-9_\-]+$/.test(profile.settings.avatarId)
    ? profile.settings.avatarId.slice(0, 32)
    : 'zap_clubs';

  try {
    if (!existsPub) {
      await setDoc(publicRef, {
        uid: user.uid,
        nickname: cleanNickname,
        avatarId: cleanAvatar,
        xp: Math.max(0, Math.min(10000000, profile.xp)),
        rankTitle: rank.current.title.slice(0, 48),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(
        publicRef,
        {
          nickname: cleanNickname,
          avatarId: cleanAvatar,
          xp: Math.max(0, Math.min(10000000, profile.xp)),
          rankTitle: rank.current.title.slice(0, 48),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}`);
  }

  try {
    await setDoc(privateRef, {
      uid: user.uid,
      email: (profile.email || user.email || 'user@truco.app').slice(0, 160),
      statsJson: {
        ...profile.stats,
        isPro: Boolean(profile.isPro) || isCreatorEmail(profile.email || user.email),
        proActivatedAt: profile.proActivatedAt || null,
        proPendingReceipt: profile.proPendingReceipt || null,
        matchHistory: (profile.matchHistory || []).slice(0, 50),
        proStats: profile.proStats || createEmptyProStats(),
        seasonPass: normalizeSeasonPass(
          profile.seasonPass,
          Boolean(profile.isPro) || isCreatorEmail(profile.email || user.email)
        ),
      },
      achievements: profile.achievements.slice(0, 40),
      missions: profile.missions.slice(0, 5),
      missionsDate: profile.missionsDate.slice(0, 16),
      settings: {
        ...profile.settings,
        tournamentWins: profile.tournamentWins,
        onlineTournamentWins: profile.onlineTournamentWins,
        coins: profile.coins,
        unlockedAvatars: profile.unlockedAvatars.slice(0, 50),
        unlockedReactions: profile.unlockedReactions.slice(0, 30),
        exclusiveRanks: profile.exclusiveRanks.slice(0, 15),
        activeExclusiveRank: profile.activeExclusiveRank,
        shareRewardsClaimed: Math.min(
          SHARE_REWARD_MAX_COUNT,
          Math.max(0, profile.shareRewardsClaimed || 0)
        ),
        dailyCheckInStreak: Math.max(0, Math.min(7, Number(profile.dailyCheckInStreak || 0))),
        lastCheckInDate: profile.lastCheckInDate || null,
      },
      unlockedThemes: profile.unlockedThemes.slice(0, 10),
      unlockedBacks: profile.unlockedBacks.slice(0, 10),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${user.uid}/private/state`);
  }
}

export async function syncServerProStatus(profile: UserProfileState): Promise<UserProfileState> {
  if (profile.isGuest) return profile;
  const authHeader = await getAuthorizationHeader();
  if (!authHeader) return profile;
  let updated = profile;
  let dirty = false;
  try {
    const res = await fetch('/api/pro/status', {
      headers: { Authorization: authHeader },
    });
    if (res.ok) {
      const data = (await res.json()) as {
        isPro?: boolean;
        proActivatedAt?: number | null;
        isCreator?: boolean;
      };
      const serverPro = Boolean(data.isPro) || Boolean(data.isCreator);
      if (serverPro && !updated.isPro) {
        updated = {
          ...updated,
          isPro: true,
          proActivatedAt: updated.proActivatedAt || data.proActivatedAt || Date.now(),
          proPendingReceipt: null,
        };
        dirty = true;
      }
    }
  } catch {
    // Keep existing profile offline
  }

  try {
    const storeRes = await fetch('/api/store/sync', {
      method: 'POST',
      headers: { Authorization: authHeader },
    });
    if (storeRes.ok) {
      const storeData = (await storeRes.json()) as {
        grantedCoins?: number;
        grantedSeasonVip?: boolean;
      };
      const addCoins = Math.max(0, Number(storeData.grantedCoins || 0));
      const vipFromServer = Boolean(storeData.grantedSeasonVip) || updated.isPro;
      if (addCoins > 0 || (vipFromServer && !updated.seasonPass?.vipActive)) {
        updated = {
          ...updated,
          coins: Math.min(10000000, updated.coins + addCoins),
          seasonPass: normalizeSeasonPass(
            { ...(updated.seasonPass || {}), vipActive: vipFromServer },
            updated.isPro || isCreatorEmail(updated.email)
          ),
        };
        dirty = true;
      }
    }
  } catch {
    // Ignore transient store sync failure
  }

  if (isCreatorAccount(updated)) {
    const mergedRanks = mergeCreatorExclusiveRanks(updated.exclusiveRanks, true);
    if (mergedRanks.length !== updated.exclusiveRanks.length) {
      updated = { ...updated, exclusiveRanks: mergedRanks };
      dirty = true;
    }
  }

  if (dirty) {
    const unlocks = computeUnlocksForProfile(updated);
    updated.unlockedThemes = unlocks.unlockedThemes;
    updated.unlockedBacks = unlocks.unlockedBacks;
    updated.unlockedAvatars = unlocks.unlockedAvatars;
    updated.unlockedReactions = unlocks.unlockedReactions;
    if (!serverUserMode && auth.currentUser?.emailVerified) {
      await saveToFirestore(updated);
    }
  }
  return updated;
}

export function subscribeFirebaseAuth(
  onUserProfile: (profile: UserProfileState | null) => void
): () => void {
  return onAuthStateChanged(auth, async (user) => {
    if (serverUserMode || authActionInProgress) return;
    if (!user) {
      onUserProfile(null);
      return;
    }
    try {
      const profile = await loadFromFirestore(user, createGuestProfile());
      const synced = await syncServerProStatus(profile);
      onUserProfile(synced);
    } catch (err) {
      console.error('Erro ao carregar perfil Firestore:', err);
    }
  });
}

export async function registerWithEmail(
  email: string,
  password: string,
  nickname: string,
  currentGuest: UserProfileState,
  importGuest: boolean
): Promise<AuthActionResult> {
  const cleanEmail = email.trim().toLowerCase();
  const cleanNickname = nickname.trim().slice(0, 24);
  if (cleanNickname.length < 2) {
    throw new Error('O apelido precisa ter pelo menos 2 caracteres.');
  }
  if (!isValidEmailFormat(cleanEmail)) {
    throw new Error('Digite um endereço de e-mail válido.');
  }
  if (password.length < 6) {
    throw new Error('A senha precisa ter pelo menos 6 caracteres.');
  }

  authActionInProgress = true;
  try {
    const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
    serverUserMode = false;
    serverBearerToken = null;
    try {
      await updateProfile(cred.user, { displayName: cleanNickname });
    } catch {
      // Ignore displayName update failure
    }
    try {
      await sendEmailVerification(cred.user);
    } catch {
      // Ignora se envio automático falhar
    }
    const base = createGuestProfile();
    const creatorAuto = isCreatorEmail(cred.user.email || cleanEmail);
    let initial: UserProfileState = mergeWithGuest(
      {
        ...base,
        uid: cred.user.uid,
        email: cred.user.email || cleanEmail,
        isGuest: false,
        isPro: creatorAuto,
        proActivatedAt: creatorAuto ? Date.now() : null,
        settings: { ...base.settings, nickname: cleanNickname },
      },
      currentGuest,
      importGuest
    );
    initial = await syncServerProStatus(initial);
    const idToken = await cred.user.getIdToken().catch(() => null);
    if (idToken) {
      await saveServerProfileWithToken(idToken, initial);
    }
    if (cred.user.emailVerified) {
      await saveToFirestore(initial, true);
    }
    return {
      profile: initial,
      notice: cred.user.emailVerified
        ? 'Conta criada e sincronizada!'
        : 'Conta criada e salva! Confirme o link enviado ao seu e-mail para ativar também a sincronização na nuvem.',
    };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    const shouldFallbackToServer =
      code === 'auth/operation-not-allowed' ||
      code === 'auth/configuration-not-found' ||
      code === 'auth/admin-restricted-operation' ||
      code === 'auth/internal-error' ||
      code === 'auth/network-request-failed' ||
      code === 'auth/invalid-api-key' ||
      code === 'auth/app-not-authorized';

    if (shouldFallbackToServer) {
      const res = await fetch('/api/auth/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          password,
          nickname: cleanNickname,
          guestProfile: importGuest ? currentGuest : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Erro ao cadastrar conta.');
      serverBearerToken = data.token;
      serverUserMode = true;
      return {
        profile: data.profile,
        notice: 'Conta criada e salva com sucesso!',
      };
    }
    throw translateAuthError(err);
  } finally {
    authActionInProgress = false;
  }
}

export async function loginWithEmail(
  email: string,
  password: string,
  currentGuest: UserProfileState,
  importGuest: boolean
): Promise<AuthActionResult> {
  const cleanEmail = email.trim().toLowerCase();
  if (!isValidEmailFormat(cleanEmail)) {
    throw new Error('Digite um endereço de e-mail válido.');
  }
  if (!password || password.length < 6) {
    throw new Error('Informe sua senha (mínimo 6 caracteres).');
  }

  authActionInProgress = true;
  try {
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    serverUserMode = false;
    serverBearerToken = null;
    const loaded = await loadFromFirestore(cred.user, currentGuest);
    let merged = mergeWithGuest(loaded, currentGuest, importGuest);
    merged = await syncServerProStatus(merged);
    const idToken = await cred.user.getIdToken().catch(() => null);
    if (idToken) {
      await saveServerProfileWithToken(idToken, merged);
    }
    if (importGuest && cred.user.emailVerified) {
      await saveToFirestore(merged);
    }
    return { profile: merged };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    const shouldTryServerFallback =
      code === 'auth/operation-not-allowed' ||
      code === 'auth/configuration-not-found' ||
      code === 'auth/admin-restricted-operation' ||
      code === 'auth/user-not-found' ||
      code === 'auth/invalid-credential' ||
      code === 'auth/invalid-login-credentials' ||
      code === 'auth/internal-error' ||
      code === 'auth/network-request-failed';

    if (shouldTryServerFallback) {
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: cleanEmail, password }),
        });
        const data = await res.json();
        if (res.ok) {
          serverBearerToken = data.token;
          serverUserMode = true;
          const merged = mergeWithGuest(data.profile, currentGuest, importGuest);
          if (importGuest) await persistProfile(merged);
          return { profile: merged };
        }
        throw new Error(data.error || 'E-mail ou senha incorretos.');
      } catch (serverErr: unknown) {
        if (serverErr instanceof Error && serverErr.message) {
          throw serverErr;
        }
      }
    }
    throw translateAuthError(err);
  } finally {
    authActionInProgress = false;
  }
}

export async function loginWithGoogle(
  currentGuest: UserProfileState,
  importGuest: boolean
): Promise<AuthActionResult> {
  authActionInProgress = true;
  try {
    const provider = new GoogleAuthProvider();
    const cred = await signInWithPopup(auth, provider);
    serverUserMode = false;
    serverBearerToken = null;
    const loaded = await loadFromFirestore(cred.user, currentGuest);
    let merged = mergeWithGuest(loaded, currentGuest, importGuest);
    merged = await syncServerProStatus(merged);
    const idToken = await cred.user.getIdToken().catch(() => null);
    if (idToken) {
      await saveServerProfileWithToken(idToken, merged);
    }
    if (importGuest && cred.user.emailVerified) {
      await saveToFirestore(merged);
    }
    return { profile: merged };
  } catch (err: unknown) {
    throw translateAuthError(err);
  } finally {
    authActionInProgress = false;
  }
}

export async function recoverPassword(email: string): Promise<{ message: string; previewResetCode?: string }> {
  const cleanEmail = email.trim().toLowerCase();
  if (!isValidEmailFormat(cleanEmail)) {
    throw new Error('Digite um endereço de e-mail válido.');
  }
  try {
    await sendPasswordResetEmail(auth, cleanEmail);
    return { message: 'E-mail de recuperação enviado! Confira sua caixa de entrada e spam.' };
  } catch (err: unknown) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/invalid-email') {
      throw translateAuthError(err);
    }
    const res = await fetch('/api/auth/recover', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: cleanEmail }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Não foi possível iniciar a recuperação.');
    return {
      message: data.message,
      previewResetCode: data.previewResetCode,
    };
  }
}

export async function completeServerResetPassword(
  email: string,
  code: string,
  newPassword: string
): Promise<void> {
  const res = await fetch('/api/auth/reset-password', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.trim().toLowerCase(), code: code.trim(), newPassword }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Erro ao redefinir senha.');
}

export async function persistProfile(profile: UserProfileState): Promise<void> {
  if (profile.isGuest) return;
  if (serverUserMode && serverBearerToken) {
    await saveServerProfileWithToken(serverBearerToken, profile);
    return;
  }
  if (auth.currentUser) {
    const idToken = await auth.currentUser.getIdToken().catch(() => null);
    if (idToken) {
      await saveServerProfileWithToken(idToken, profile);
    }
    if (auth.currentUser.emailVerified) {
      await saveToFirestore(profile);
    }
  }
}

export async function logoutAccount(): Promise<UserProfileState> {
  serverBearerToken = null;
  serverUserMode = false;
  try {
    await signOut(auth);
  } catch {
    // Ignore
  }
  return createGuestProfile();
}

export async function getCurrentAuthToken(): Promise<string | null> {
  if (serverBearerToken) return serverBearerToken;
  if (auth.currentUser) {
    try {
      return await auth.currentUser.getIdToken();
    } catch {
      return null;
    }
  }
  return null;
}

async function getAuthorizationHeader(): Promise<string | null> {
  const tok = await getCurrentAuthToken();
  return tok ? `Bearer ${tok}` : null;
}

export async function requestProActivation(
  receiptRef: string,
  registrationData?: Partial<ProRegistrationSnapshot>
): Promise<{
  ok: boolean;
  emailDispatched: boolean;
  mailtoHref?: string;
  request?: ProPendingRequestItem;
}> {
  const authHeader = await getAuthorizationHeader();
  if (!authHeader) throw new Error('Faça login com e-mail e senha primeiro.');
  const res = await fetch('/api/pro/request-activation', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader,
    },
    body: JSON.stringify({ receiptRef, registrationData }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Erro ao registrar solicitação.');
  return data;
}

export async function redeemProCode(code: string): Promise<{
  proActivatedAt: number;
  profile?: UserProfileState;
}> {
  const authHeader = await getAuthorizationHeader();
  if (!authHeader) throw new Error('Faça login com e-mail e senha primeiro.');
  const res = await fetch('/api/pro/redeem-code', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader,
    },
    body: JSON.stringify({ code }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Código de liberação inválido.');
  return data;
}

export type { ProPendingRequestItem };

export async function creatorApproveProUser(
  targetEmail: string
): Promise<{ code: string; grantedDirectly: boolean; proActivatedAt: number }> {
  const authHeader = await getAuthorizationHeader();
  if (!authHeader) throw new Error('Sessão do criador não autenticada.');
  const res = await fetch('/api/pro/approve-user', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader,
    },
    body: JSON.stringify({ targetEmail }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Erro ao liberar PRO Vitalício.');
  return data;
}

export async function creatorIssueProCode(
  targetEmail: string,
  grantDirect = true
): Promise<{ code: string; grantedDirectly: boolean }> {
  const authHeader = await getAuthorizationHeader();
  if (!authHeader) throw new Error('Sessão do criador não autenticada.');
  const res = await fetch('/api/pro/issue-code', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader,
    },
    body: JSON.stringify({ targetEmail, grantDirect }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Erro ao gerar liberação PRO.');
  return data;
}

export async function creatorListProRequests(): Promise<ProPendingRequestItem[]> {
  const authHeader = await getAuthorizationHeader();
  if (!authHeader) return [];
  const res = await fetch('/api/pro/requests', {
    headers: { Authorization: authHeader },
  });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data.requests) ? data.requests : [];
}

export async function fetchLeaderboard(): Promise<LeaderboardEntry[]> {
  try {
    const res = await fetch('/api/leaderboard');
    if (!res.ok) return [];
    const data = (await res.json()) as { entries?: LeaderboardEntry[] };
    return Array.isArray(data.entries) ? data.entries : [];
  } catch {
    return [];
  }
}

export async function requestStorePixActivation(
  packageId: StorePackageId,
  receiptRef: string,
  nickname: string
): Promise<{
  ok: boolean;
  emailDispatched?: boolean;
  mailtoHref?: string;
  request?: StorePixRequestItem;
}> {
  const authHeader = await getAuthorizationHeader();
  if (!authHeader) throw new Error('Faça login com e-mail e senha primeiro.');
  const res = await fetch('/api/store/request-pix', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader,
    },
    body: JSON.stringify({ packageId, receiptRef, nickname }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Erro ao registrar pedido Pix.');
  return data;
}

export async function redeemStoreCode(code: string): Promise<{
  grantedCoins: number;
  grantedSeasonVip: boolean;
  packageName: string;
}> {
  const authHeader = await getAuthorizationHeader();
  if (!authHeader) throw new Error('Faça login com e-mail e senha primeiro.');
  const res = await fetch('/api/store/redeem-code', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader,
    },
    body: JSON.stringify({ code }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Código inválido.');
  return data;
}

export async function creatorListStoreRequests(): Promise<StorePixRequestItem[]> {
  const authHeader = await getAuthorizationHeader();
  if (!authHeader) return [];
  const res = await fetch('/api/store/requests', {
    headers: { Authorization: authHeader },
  });
  if (!res.ok) return [];
  const data = await res.json();
  return Array.isArray(data.requests) ? data.requests : [];
}

export async function creatorApproveStoreRequest(params: {
  requestId?: string;
  targetEmail?: string;
  packageId?: StorePackageId;
}): Promise<{ code: string; request: StorePixRequestItem }> {
  const authHeader = await getAuthorizationHeader();
  if (!authHeader) throw new Error('Sessão do criador não autenticada.');
  const res = await fetch('/api/store/approve-request', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: authHeader,
    },
    body: JSON.stringify(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Erro ao liberar pedido da loja.');
  return data;
}

