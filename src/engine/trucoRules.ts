import {
  Card,
  GameFormat,
  HandHistoryEntry,
  MatchRulesConfig,
  MatchState,
  Modality,
  PlayedCard,
  PlayerSeat,
  Rank,
  Suit,
} from '../types/truco.ts';

export const RANKS_ORDERED: Rank[] = ['4', '5', '6', '7', 'Q', 'J', 'K', 'A', '2', '3'];
export const SUITS_ORDERED: Suit[] = ['diamonds', 'spades', 'hearts', 'clubs']; // Ouros < Espadas < Copas < Paus

export const SUIT_SYMBOL: Record<Suit, string> = {
  clubs: '♣',
  hearts: '♥',
  spades: '♠',
  diamonds: '♦',
};

export const SUIT_NAME_PT: Record<Suit, string> = {
  clubs: 'Paus',
  hearts: 'Copas',
  spades: 'Espadas',
  diamonds: 'Ouros',
};

export function createDeck(): Card[] {
  const deck: Card[] = [];
  for (const suit of SUITS_ORDERED) {
    for (const rank of RANKS_ORDERED) {
      deck.push({
        id: `${rank}_${suit}`,
        rank,
        suit,
      });
    }
  }
  return deck;
}

export function shuffleDeck(cards: Card[]): Card[] {
  const arr = [...cards];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function getPaulistaManilhaRank(vira: Card | null): Rank | null {
  if (!vira) return null;
  const idx = RANKS_ORDERED.indexOf(vira.rank);
  return RANKS_ORDERED[(idx + 1) % RANKS_ORDERED.length];
}

export function isManilha(card: Card, modality: Modality, vira: Card | null): boolean {
  if (modality === 'paulista') {
    const manilhaRank = getPaulistaManilhaRank(vira);
    return manilhaRank !== null && card.rank === manilhaRank;
  }
  // Mineiro fixed manilhas: 4♣ (Zap), 7♥ (Copas), A♠ (Espadilha), 7♦ (Ouros)
  return (
    (card.rank === '4' && card.suit === 'clubs') ||
    (card.rank === '7' && card.suit === 'hearts') ||
    (card.rank === 'A' && card.suit === 'spades') ||
    (card.rank === '7' && card.suit === 'diamonds')
  );
}

export function isZap(card: Card, modality: Modality, vira: Card | null): boolean {
  if (modality === 'paulista') {
    return isManilha(card, modality, vira) && card.suit === 'clubs';
  }
  return card.rank === '4' && card.suit === 'clubs';
}

export function getCardPower(card: Card, modality: Modality, vira: Card | null): number {
  if (modality === 'mineiro') {
    if (card.rank === '4' && card.suit === 'clubs') return 104; // Zap
    if (card.rank === '7' && card.suit === 'hearts') return 103; // 7 de Copas
    if (card.rank === 'A' && card.suit === 'spades') return 102; // Espadilha
    if (card.rank === '7' && card.suit === 'diamonds') return 101; // 7 de Ouros
    return RANKS_ORDERED.indexOf(card.rank) + 1;
  }

  // Paulista
  const manilhaRank = getPaulistaManilhaRank(vira);
  if (manilhaRank && card.rank === manilhaRank) {
    return 100 + SUITS_ORDERED.indexOf(card.suit) + 1; // 101..104
  }
  return RANKS_ORDERED.indexOf(card.rank) + 1; // 1..10
}

export function getBaseHandValue(_modality: Modality): number {
  return 1;
}

export function getMaoEspecialThreshold(_modality: Modality): number {
  return 11;
}

export function getMaoEspecialPlayValue(_modality: Modality): number {
  return 3;
}

export function getRaiseSequence(_modality: Modality): number[] {
  return [3, 6, 9, 12];
}

export function getNextTrucoValue(currentStake: number, modality: Modality): number | null {
  const seq = getRaiseSequence(modality);
  const next = seq.find((v) => v > currentStake);
  return next ?? null;
}

export function getTrucoCallLabel(targetValue: number, _modality: Modality): string {
  if (targetValue === 3) return 'TRUCO!';
  if (targetValue === 6) return 'SEIS!';
  if (targetValue === 9) return 'NOVE!';
  if (targetValue === 12) return 'DOZE!';
  return `${targetValue}!`;
}

export function isWeakHandForBluff(hand: Card[], modality: Modality, vira: Card | null): boolean {
  if (hand.length === 0) return false;
  const maxPower = Math.max(...hand.map((c) => getCardPower(c, modality, vira)));
  // Weak if no manilha (>= 101) and no 3 (power 10) or 2 (power 9)
  return maxPower <= 8;
}

export function resolveTrickWinner(
  trickCards: PlayedCard[],
  seats: PlayerSeat[],
  modality: Modality,
  vira: Card | null
): { winnerTeam: 0 | 1 | 'tie'; winningPlay: PlayedCard | null } {
  const openPlays = trickCards.filter((p) => !p.faceDown);
  if (openPlays.length === 0) {
    return { winnerTeam: 'tie', winningPlay: null };
  }

  let bestPower = -1;
  let bestPlays: PlayedCard[] = [];

  for (const play of openPlays) {
    const power = getCardPower(play.card, modality, vira);
    if (power > bestPower) {
      bestPower = power;
      bestPlays = [play];
    } else if (power === bestPower) {
      bestPlays.push(play);
    }
  }

  const teamsWithBest = new Set(bestPlays.map((p) => seats[p.seatIndex].team));
  if (teamsWithBest.size > 1) {
    return { winnerTeam: 'tie', winningPlay: null };
  }

  const winningTeam = seats[bestPlays[0].seatIndex].team;
  return { winnerTeam: winningTeam, winningPlay: bestPlays[0] };
}

export function evaluateHandOutcome(trickWinners: (0 | 1 | 'tie')[]): 0 | 1 | 'tie' | null {
  const [t1, t2, t3] = trickWinners;
  if (t1 === undefined) return null;

  // Trick 1 completed only
  if (t2 === undefined) return null;

  // Trick 1 & 2 completed
  if (t1 === 'tie') {
    if (t2 === 0 || t2 === 1) return t2;
    // t1 & t2 both tied -> wait for t3
    if (t3 === undefined) return null;
    return t3; // 0, 1, or 'tie'
  }

  // t1 has clear winner (0 or 1)
  if (t2 === 'tie') return t1; // Cangada on 2nd -> 1st trick winner wins hand
  if (t2 === t1) return t1; // 2-0 sweep

  // Split 1-1 -> need 3rd trick
  if (t3 === undefined) return null;
  if (t3 === 'tie') return t1; // Cangada on 3rd -> 1st trick winner wins hand
  return t3;
}

export function getNextSeat(seatIndex: number, totalSeats: number): number {
  return (seatIndex + 1) % totalSeats;
}

export function getTotalSeats(format: GameFormat): number {
  return format === '1v1' ? 2 : 4;
}

export function getPartnerSeat(seatIndex: number, format: GameFormat): number | null {
  if (format === '1v1') return null;
  return (seatIndex + 2) % 4;
}

export function dealNewHandState(prev: MatchState): MatchState {
  const totalSeats = prev.seats.length;
  const nextDealer = prev.handNumber === 0 ? prev.dealerSeat : getNextSeat(prev.dealerSeat, totalSeats);
  const starter = getNextSeat(nextDealer, totalSeats);
  const deck = shuffleDeck(createDeck());
  let cursor = 0;

  const newSeats = prev.seats.map((seat) => {
    const hand = deck.slice(cursor, cursor + 3);
    cursor += 3;
    return {
      ...seat,
      hand,
      cardsCount: 3,
    };
  });

  const vira = prev.rules.modality === 'paulista' ? deck[cursor] : null;
  const threshold = getMaoEspecialThreshold(prev.rules.modality);
  const s0 = prev.scores[0];
  const s1 = prev.scores[1];

  const isBothThreshold = s0 >= threshold && s1 >= threshold;
  const isMaoDeFerro = isBothThreshold && prev.rules.autoMaoDeFerro;

  let maoEspecialTeam: 0 | 1 | null = null;
  if (!isMaoDeFerro) {
    if (s0 >= threshold && s1 < threshold) maoEspecialTeam = 0;
    else if (s1 >= threshold && s0 < threshold) maoEspecialTeam = 1;
  }

  const baseStake = getBaseHandValue(prev.rules.modality);
  const phase = maoEspecialTeam !== null ? 'mao_especial_decision' : 'playing';
  const maoEspecialDecisions: Record<number, 'play' | 'fold' | null> = {};
  if (maoEspecialTeam !== null) {
    newSeats.forEach((s) => {
      if (s.team === maoEspecialTeam) {
        maoEspecialDecisions[s.seatIndex] = null;
      }
    });
  }

  let passAndPlayRevealSeat: number | null = null;
  if (prev.mode === 'pass_and_play') {
    if (maoEspecialTeam !== null) {
      const firstTeamSeat = newSeats.find((s) => s.team === maoEspecialTeam);
      passAndPlayRevealSeat = firstTeamSeat ? firstTeamSeat.seatIndex : starter;
    } else {
      passAndPlayRevealSeat = starter;
    }
  }

  return {
    ...prev,
    seats: newSeats,
    dealerSeat: nextDealer,
    turnSeat: starter,
    trickStarterSeat: starter,
    handNumber: prev.handNumber + 1,
    vira,
    currentTrickIndex: 0,
    trickCards: [],
    lastTrickCards: [],
    lastTrickWinner: null,
    trickWinners: [],
    handStake:
      isMaoDeFerro || maoEspecialTeam !== null
        ? getMaoEspecialPlayValue(prev.rules.modality)
        : baseStake,
    lastTrucoTeam: null,
    pendingTruco: null,
    trucoCallerTeamForHand: null,
    trucoCallerHadWeakHand: false,
    isMaoDeFerro,
    maoEspecialTeam,
    maoEspecialDecisions,
    phase,
    lastBanner: isMaoDeFerro
      ? {
          id: `ferro_${Date.now()}`,
          type: 'mao_especial',
          title: 'MÃO DE FERRO!',
          subtitle: `${s0} x ${s1} — Cartas no escuro, vale 3 pontos e decide a partida!`,
        }
      : maoEspecialTeam !== null
      ? {
          id: `especial_${Date.now()}`,
          type: 'mao_especial',
          title: 'MÃO DE 11!',
          subtitle: `${
            prev.rules.format === '2v2'
              ? maoEspecialTeam === 0
                ? 'Dupla A'
                : 'Dupla B'
              : maoEspecialTeam === 0
              ? 'Jogador 1'
              : 'Jogador 2'
          } decide se joga ou corre`,
          team: maoEspecialTeam,
        }
      : null,
    signalsUsedInHand: {},
    bubbles: prev.bubbles.filter((b) => !b.isSignal && Date.now() - b.timestamp < 4500),
    turnDeadlineAt: Date.now() + 25000,
    passAndPlayRevealSeat,
  };
}

export function createInitialMatch(params: {
  matchId: string;
  mode: MatchState['mode'];
  rules: MatchRulesConfig;
  seats: Omit<PlayerSeat, 'hand' | 'cardsCount'>[];
}): MatchState {
  const baseSeats: PlayerSeat[] = params.seats.map((s) => ({
    ...s,
    hand: [],
    cardsCount: 3,
  }));

  const initial: MatchState = {
    matchId: params.matchId,
    mode: params.mode,
    rules: params.rules,
    seats: baseSeats,
    scores: [0, 0],
    dealerSeat: 0,
    turnSeat: 1 % baseSeats.length,
    handNumber: 0,
    vira: null,
    currentTrickIndex: 0,
    trickCards: [],
    lastTrickCards: [],
    lastTrickWinner: null,
    trickWinners: [],
    trickStarterSeat: 1 % baseSeats.length,
    handStake: getBaseHandValue(params.rules.modality),
    lastTrucoTeam: null,
    pendingTruco: null,
    trucoCallerTeamForHand: null,
    trucoCallerHadWeakHand: false,
    isMaoDeFerro: false,
    maoEspecialTeam: null,
    maoEspecialDecisions: {},
    phase: 'dealing',
    winnerTeam: null,
    isShutout: false,
    history: [],
    lastImpact: null,
    lastBanner: null,
    bubbles: [],
    signalsUsedInHand: {},
    turnDeadlineAt: null,
    passAndPlayRevealSeat: null,
    series:
      params.rules.seriesMode === 'best_of_3'
        ? { targetWins: 2, wins: [0, 0], gameNumber: 1 }
        : null,
  };

  return dealNewHandState(initial);
}

export function canSeatCallTruco(state: MatchState, seatIndex: number): boolean {
  if (state.rules.noTruco) return false;
  if (state.isMaoDeFerro || state.maoEspecialTeam !== null) return false;
  if (state.phase !== 'playing') return false;
  const seat = state.seats[seatIndex];
  if (!seat) return false;
  if (state.rules.format === '1v1' && state.turnSeat !== seatIndex) return false;
  if (state.lastTrucoTeam === seat.team) return false;
  return getNextTrucoValue(state.handStake, state.rules.modality) !== null;
}

export function finalizeHand(
  state: MatchState,
  winningTeam: 0 | 1 | 'tie',
  pointsAwarded: number,
  folded: boolean,
  zapNaCara: boolean
): MatchState {
  const newScores: [number, number] = [...state.scores] as [number, number];
  if (winningTeam === 0 || winningTeam === 1) {
    newScores[winningTeam] = Math.min(12, newScores[winningTeam] + pointsAwarded);
  }

  const blefeAprovado =
    state.trucoCallerTeamForHand !== null &&
    state.trucoCallerHadWeakHand &&
    winningTeam === state.trucoCallerTeamForHand;

  const entry: HandHistoryEntry = {
    handNumber: state.handNumber,
    pointsAwarded: winningTeam === 'tie' ? 0 : pointsAwarded,
    winningTeam,
    tricks: [...state.trickWinners],
    trucoLevel: state.handStake,
    folded,
    zapNaCara,
    blefeAprovado,
    summary:
      winningTeam === 'tie'
        ? `Mão #${state.handNumber}: Cangada total (0 pts)`
        : `Mão #${state.handNumber}: ${
            state.rules.format === '2v2'
              ? winningTeam === 0
                ? 'Dupla A'
                : 'Dupla B'
              : winningTeam === 0
              ? 'Jog. 1'
              : 'Jog. 2'
          } +${pointsAwarded}${folded ? ' (Correu)' : ''}`,
  };

  const matchWinner: 0 | 1 | null =
    newScores[0] >= 12 ? 0 : newScores[1] >= 12 ? 1 : null;
  const isShutout =
    matchWinner !== null && newScores[matchWinner === 0 ? 1 : 0] === 0;

  let banner = state.lastBanner;
  if (zapNaCara) {
    banner = {
      id: `zap_${Date.now()}`,
      type: 'zap_na_cara',
      title: 'ZAP NA CARA!',
      subtitle: 'Manilha máxima fechou a mão com estilo!',
      team: winningTeam === 'tie' ? undefined : winningTeam,
    };
  } else if (blefeAprovado) {
    banner = {
      id: `blefe_${Date.now()}`,
      type: 'blefe_aprovado',
      title: 'BLEFE APROVADO!',
      subtitle: 'Pediu truco no susto e levou a mão!',
      team: winningTeam,
    };
  } else if (winningTeam === 'tie') {
    banner = {
      id: `cang_${Date.now()}`,
      type: 'cangada',
      title: 'CANGADA TOTAL!',
      subtitle: 'Empate nas 3 vazas — ninguém pontua.',
    };
  }

  const updatedSeries =
    state.series && matchWinner !== null
      ? {
          ...state.series,
          wins: [
            state.series.wins[0] + (matchWinner === 0 ? 1 : 0),
            state.series.wins[1] + (matchWinner === 1 ? 1 : 0),
          ] as [number, number],
        }
      : state.series;

  return {
    ...state,
    scores: newScores,
    phase: matchWinner !== null ? 'match_over' : 'hand_over',
    winnerTeam: matchWinner,
    isShutout,
    pendingTruco: null,
    history: [entry, ...state.history].slice(0, 12),
    lastBanner: banner,
    turnDeadlineAt: null,
    series: updatedSeries,
  };
}

export function advanceSeriesNextGame(state: MatchState): MatchState {
  if (!state.series) return state;
  const resetBase: MatchState = {
    ...state,
    scores: [0, 0],
    handNumber: 0,
    winnerTeam: null,
    isShutout: false,
    history: [],
    lastImpact: null,
    lastBanner: null,
    series: {
      ...state.series,
      gameNumber: state.series.gameNumber + 1,
    },
  };
  return dealNewHandState(resetBase);
}

export function applyPlayCard(
  state: MatchState,
  seatIndex: number,
  cardId: string,
  faceDown: boolean
): MatchState {
  if (state.phase !== 'playing' || state.turnSeat !== seatIndex) return state;
  const seat = state.seats[seatIndex];
  const cardIndex = seat.hand.findIndex((c) => c.id === cardId);
  if (cardIndex === -1) return state;

  // Carta coberta only allowed from 2nd trick onward (index >= 1) and not in Mao de Ferro
  const actualFaceDown = state.isMaoDeFerro ? false : state.currentTrickIndex >= 1 ? faceDown : false;
  const playedCard = seat.hand[cardIndex];
  const updatedHand = seat.hand.filter((c) => c.id !== cardId);

  const updatedSeats = state.seats.map((s, idx) =>
    idx === seatIndex ? { ...s, hand: updatedHand, cardsCount: updatedHand.length } : s
  );

  const newTrickCards: PlayedCard[] = [
    ...state.trickCards,
    { seatIndex, card: playedCard, faceDown: actualFaceDown },
  ];

  // Trick still in progress
  if (newTrickCards.length < updatedSeats.length) {
    const nextTurn = getNextSeat(seatIndex, updatedSeats.length);
    return {
      ...state,
      seats: updatedSeats,
      trickCards: newTrickCards,
      lastTrickCards: [],
      lastTrickWinner: null,
      turnSeat: nextTurn,
      turnDeadlineAt: Date.now() + 25000,
      passAndPlayRevealSeat: state.mode === 'pass_and_play' ? nextTurn : null,
    };
  }

  // Trick completed! Clear active trickCards so next trick evaluates strictly on its own cards.
  const { winnerTeam: trickWinner, winningPlay } = resolveTrickWinner(
    newTrickCards,
    updatedSeats,
    state.rules.modality,
    state.vira
  );
  const newTrickWinners = [...state.trickWinners, trickWinner];
  const handOutcome = evaluateHandOutcome(newTrickWinners);

  const nextStarter =
    winningPlay !== null ? winningPlay.seatIndex : state.trickStarterSeat;

  const zapWon =
    winningPlay !== null &&
    !winningPlay.faceDown &&
    isZap(winningPlay.card, state.rules.modality, state.vira);

  const intermediateState: MatchState = {
    ...state,
    seats: updatedSeats,
    trickCards: [],
    lastTrickCards: newTrickCards,
    lastTrickWinner: trickWinner,
    trickWinners: newTrickWinners,
    currentTrickIndex: state.currentTrickIndex + 1,
    trickStarterSeat: nextStarter,
    turnSeat: nextStarter,
    turnDeadlineAt: Date.now() + 25000,
    passAndPlayRevealSeat:
      state.mode === 'pass_and_play' && handOutcome === null ? nextStarter : null,
  };

  if (handOutcome !== null) {
    return finalizeHand(
      intermediateState,
      handOutcome,
      state.handStake,
      false,
      zapWon
    );
  }

  // Trick ended with cangada -> show subtle banner; otherwise clear previous trick banner
  if (trickWinner === 'tie') {
    intermediateState.lastBanner = {
      id: `cang_trick_${Date.now()}`,
      type: 'cangada',
      title: 'VAZA CANGADA!',
      subtitle:
        newTrickWinners.length === 1
          ? 'Empatou na 1ª — quem vencer a 2ª leva!'
          : 'Empatou — vale a decisão da 1ª vaza!',
    };
  } else {
    intermediateState.lastBanner = null;
  }

  return intermediateState;
}

function pickBotTrucoTaunt(
  state: MatchState,
  botSeatIndex: number,
  kind: 'call' | 'raise' | 'accept' | 'fold',
  stakeValue: number
): string {
  const stakeWord =
    stakeValue === 3
      ? 'Truco'
      : stakeValue === 6
      ? '6'
      : stakeValue === 9
      ? '9'
      : stakeValue === 12
      ? '12'
      : String(stakeValue);
  const stakeCall =
    stakeValue === 3
      ? 'TRUCO'
      : stakeValue === 6
      ? 'SEIS'
      : stakeValue === 9
      ? 'NOVE'
      : stakeValue === 12
      ? 'DOZE'
      : stakeWord;

  const botSeat = state.seats[botSeatIndex];
  const partnerIdx = getPartnerSeat(botSeatIndex, state.rules.format);
  const partnerSignaledStrong =
    partnerIdx !== null &&
    state.bubbles.some(
      (b) =>
        b.isSignal &&
        b.seatIndex === partnerIdx &&
        b.targetTeamOnly === botSeat.team &&
        b.signalType !== 'fraca'
    );

  if (kind === 'call' || kind === 'raise') {
    if (partnerSignaledStrong && Math.random() < 0.72) {
      const signalTaunts = [
        `Já que meu parceiro tá armado: ${stakeCall}, seus marrecos!`,
        `Vi o sinal do parceiro! Desce o aço que é ${stakeCall}, seu pato!`,
        `Com o parceiro segurando carta braba, vai aceitar o ${stakeWord} marreco?`,
        `Sinal recebido com sucesso! Corre pra lagoa que veio ${stakeCall}!`,
        `Dupla afinada é outro nível: ${stakeCall} na cara, patinho!`,
      ];
      return signalTaunts[Math.floor(Math.random() * signalTaunts.length)];
    }

    const taunts = [
      `${stakeCall}, seu pato! Vai encarar ou vai nadar?`,
      `Vai aceitar o ${stakeWord}, marreco? Hoje tem pena voando!`,
      `Lugar de pato é na lagoa! Corre que é melhor!`,
      `Corre que é melhor, marreco! Aqui o jogo é pesado!`,
      `Quack quack! Pede ${stakeCall} quem manda na mesa, seu pato!`,
      `Junta as penas e corre pra lagoa, porque veio ${stakeCall}!`,
      `Bora ver se tem coragem nesse bico, marreco! ${stakeCall} na mesa!`,
      `Segura o coração, patinho! O boteco vai virar lagoa!`,
      `Se correr é mais bonito, marreco! Vai aceitar o ${stakeWord}?`,
      `Desce a carta ou voa da mesa, seu pato! É ${stakeCall}!`,
      `Cuidado com o bico, marreco! ${stakeCall} sem dó nem piedade!`,
      `Água boa é na lagoa — aqui na mesa só fica quem aguenta o ${stakeCall}!`,
    ];
    return taunts[Math.floor(Math.random() * taunts.length)];
  }

  if (kind === 'accept') {
    const accepts = [
      'Bora então, marreco! Quero ver o que tem nessa mão!',
      'Aceito fácil! Hoje o pato aqui vai ser você!',
      'Pode descer! Não corro pra lagoa não, marreco!',
      'Tá aceito! Vamos ver quem canta de galo nessa mesa!',
    ];
    return accepts[Math.floor(Math.random() * accepts.length)];
  }

  const folds = [
    'Hoje eu vôo fora... corro com dignidade!',
    'Essa eu deixo pra você, mas não se acostuma não!',
    'Pato esperto sabe a hora de nadar... corri!',
    'Deixei passar essa! Na próxima o marreco chora!',
  ];
  return folds[Math.floor(Math.random() * folds.length)];
}

export function applyCallTruco(state: MatchState, seatIndex: number): MatchState {
  if (!canSeatCallTruco(state, seatIndex)) return state;
  const seat = state.seats[seatIndex];
  const nextValue = getNextTrucoValue(state.handStake, state.rules.modality);
  if (!nextValue) return state;

  const respondingTeam: 0 | 1 = seat.team === 0 ? 1 : 0;
  const label = getTrucoCallLabel(nextValue, state.rules.modality);
  const weakHand = isWeakHandForBluff(seat.hand, state.rules.modality, state.vira);

  const responderSeat = state.seats.find((s) => s.team === respondingTeam)?.seatIndex ?? 0;

  const nextBubbles = seat.isBot
    ? [
        ...state.bubbles.slice(-5),
        {
          id: `bot_truco_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          seatIndex,
          senderName: seat.name,
          text: pickBotTrucoTaunt(state, seatIndex, 'call', nextValue),
          timestamp: Date.now(),
        },
      ]
    : state.bubbles;

  return {
    ...state,
    phase: 'truco_pending',
    pendingTruco: {
      callerSeat: seatIndex,
      callerTeam: seat.team,
      respondingTeam,
      proposedStake: nextValue,
      callerHadWeakHand: weakHand,
    },
    trucoCallerTeamForHand: seat.team,
    trucoCallerHadWeakHand: weakHand,
    bubbles: nextBubbles,
    lastImpact: {
      id: `imp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      callerSeat: seatIndex,
      callerName: seat.name,
      targetValue: nextValue,
      label,
      isProEffect: Boolean(seat.isPro || seat.isCreator),
    },
    turnDeadlineAt: Date.now() + 20000,
    passAndPlayRevealSeat: state.mode === 'pass_and_play' ? responderSeat : null,
  };
}

export function applyRespondTruco(
  state: MatchState,
  respondingSeatIndex: number,
  decision: 'accept' | 'fold' | 'raise'
): MatchState {
  if (state.phase !== 'truco_pending' || !state.pendingTruco) return state;
  const responder = state.seats[respondingSeatIndex];
  if (responder.team !== state.pendingTruco.respondingTeam) return state;

  const { callerTeam, proposedStake, callerSeat } = state.pendingTruco;

  if (decision === 'fold') {
    const awarded = state.handStake;
    const withFoldBubble = responder.isBot
      ? {
          ...state,
          bubbles: [
            ...state.bubbles.slice(-5),
            {
              id: `bot_fold_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              seatIndex: respondingSeatIndex,
              senderName: responder.name,
              text: pickBotTrucoTaunt(state, respondingSeatIndex, 'fold', proposedStake),
              timestamp: Date.now(),
            },
          ],
        }
      : state;
    return finalizeHand(withFoldBubble, callerTeam, awarded, true, false);
  }

  if (decision === 'accept') {
    const nextBubbles = responder.isBot
      ? [
          ...state.bubbles.slice(-5),
          {
            id: `bot_acc_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
            seatIndex: respondingSeatIndex,
            senderName: responder.name,
            text: pickBotTrucoTaunt(state, respondingSeatIndex, 'accept', proposedStake),
            timestamp: Date.now(),
          },
        ]
      : state.bubbles;
    return {
      ...state,
      phase: 'playing',
      handStake: proposedStake,
      lastTrucoTeam: callerTeam,
      pendingTruco: null,
      lastBanner: null,
      bubbles: nextBubbles,
      turnDeadlineAt: Date.now() + 25000,
      passAndPlayRevealSeat: state.mode === 'pass_and_play' ? state.turnSeat : null,
    };
  }

  // Raise (e.g., Truco -> 6!)
  const raisedValue = getNextTrucoValue(proposedStake, state.rules.modality);
  if (!raisedValue) {
    return applyRespondTruco(state, respondingSeatIndex, 'accept');
  }

  const label = getTrucoCallLabel(raisedValue, state.rules.modality);
  const weakHand = isWeakHandForBluff(responder.hand, state.rules.modality, state.vira);
  const newRespondingTeam: 0 | 1 = responder.team === 0 ? 1 : 0;
  const raiseBubbles = responder.isBot
    ? [
        ...state.bubbles.slice(-5),
        {
          id: `bot_raise_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          seatIndex: respondingSeatIndex,
          senderName: responder.name,
          text: pickBotTrucoTaunt(state, respondingSeatIndex, 'raise', raisedValue),
          timestamp: Date.now(),
        },
      ]
    : state.bubbles;

  return {
    ...state,
    handStake: proposedStake,
    lastTrucoTeam: callerTeam,
    pendingTruco: {
      callerSeat: respondingSeatIndex,
      callerTeam: responder.team,
      respondingTeam: newRespondingTeam,
      proposedStake: raisedValue,
      callerHadWeakHand: weakHand,
    },
    trucoCallerTeamForHand: responder.team,
    trucoCallerHadWeakHand: weakHand,
    bubbles: raiseBubbles,
    lastImpact: {
      id: `imp_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      callerSeat: respondingSeatIndex,
      callerName: responder.name,
      targetValue: raisedValue,
      label,
      isProEffect: Boolean(responder.isPro || responder.isCreator),
    },
    turnDeadlineAt: Date.now() + 20000,
    passAndPlayRevealSeat: state.mode === 'pass_and_play' ? callerSeat : null,
  };
}

export function applyMaoEspecialDecision(
  state: MatchState,
  seatIndex: number,
  decision: 'play' | 'fold'
): MatchState {
  if (state.phase !== 'mao_especial_decision' || state.maoEspecialTeam === null) return state;
  const seat = state.seats[seatIndex];
  if (seat.team !== state.maoEspecialTeam) return state;

  if (decision === 'fold') {
    const oppTeam: 0 | 1 = state.maoEspecialTeam === 0 ? 1 : 0;
    const basePoints = getBaseHandValue(state.rules.modality);
    return finalizeHand(state, oppTeam, basePoints, true, false);
  }

  const updatedDecisions = {
    ...state.maoEspecialDecisions,
    [seatIndex]: 'play' as const,
  };

  const teamSeats = state.seats.filter((s) => s.team === state.maoEspecialTeam);
  const allHumansAccepted = teamSeats
    .filter((s) => !s.isBot)
    .every((s) => updatedDecisions[s.seatIndex] === 'play');

  // If all human teammates (or all bots on an all-bot team) agreed to play,
  // bot teammates automatically follow along so the hand never deadlocks.
  if (allHumansAccepted && (!seat.isBot || teamSeats.every((s) => s.isBot))) {
    teamSeats.forEach((s) => {
      if (s.isBot) {
        updatedDecisions[s.seatIndex] = 'play';
      }
    });
  }

  const allAccepted = teamSeats.every((s) => updatedDecisions[s.seatIndex] === 'play');

  if (allAccepted) {
    return {
      ...state,
      maoEspecialDecisions: updatedDecisions,
      phase: 'playing',
      handStake: getMaoEspecialPlayValue(state.rules.modality),
      turnDeadlineAt: Date.now() + 25000,
      passAndPlayRevealSeat: state.mode === 'pass_and_play' ? state.turnSeat : null,
    };
  }

  const nextTeammate = teamSeats.find((s) => updatedDecisions[s.seatIndex] !== 'play');
  return {
    ...state,
    maoEspecialDecisions: updatedDecisions,
    passAndPlayRevealSeat:
      state.mode === 'pass_and_play' && nextTeammate ? nextTeammate.seatIndex : state.passAndPlayRevealSeat,
  };
}
