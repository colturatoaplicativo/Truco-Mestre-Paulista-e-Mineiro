import { Card, MatchState, SecretSignalType } from '../types/truco.ts';
import {
  canSeatCallTruco,
  getCardPower,
  getNextTrucoValue,
  getPartnerSeat,
  isManilha,
} from './trucoRules.ts';

export interface SmartHint {
  recommendedCardId: string;
  faceDown: boolean;
  shouldCallTruco: boolean;
  reason: string;
}

function sortCardsByPower(cards: Card[], state: MatchState): Card[] {
  return [...cards].sort(
    (a, b) =>
      getCardPower(a, state.rules.modality, state.vira) -
      getCardPower(b, state.rules.modality, state.vira)
  );
}

export function getSmartHint(state: MatchState, seatIndex: number): SmartHint | null {
  const seat = state.seats[seatIndex];
  if (!seat || seat.hand.length === 0) return null;
  const sorted = sortCardsByPower(seat.hand, state);
  const weakest = sorted[0];
  const strongest = sorted[sorted.length - 1];
  const myTeam = seat.team;

  const oppPlays = state.trickCards.filter(
    (p) => !p.faceDown && state.seats[p.seatIndex].team !== myTeam
  );
  const partnerPlays = state.trickCards.filter(
    (p) => !p.faceDown && state.seats[p.seatIndex].team === myTeam
  );

  const maxOppPower = oppPlays.length
    ? Math.max(...oppPlays.map((p) => getCardPower(p.card, state.rules.modality, state.vira)))
    : 0;
  const maxPartnerPower = partnerPlays.length
    ? Math.max(...partnerPlays.map((p) => getCardPower(p.card, state.rules.modality, state.vira)))
    : 0;

  const partnerWinning = maxPartnerPower > maxOppPower && maxPartnerPower > 0;
  const hasManilha = seat.hand.some((c) => isManilha(c, state.rules.modality, state.vira));
  const avgPower =
    seat.hand.reduce((acc, c) => acc + getCardPower(c, state.rules.modality, state.vira), 0) /
    seat.hand.length;

  const shouldCallTruco =
    canSeatCallTruco(state, seatIndex) && (hasManilha || avgPower >= 9);

  if (partnerWinning) {
    return {
      recommendedCardId: weakest.id,
      faceDown: state.currentTrickIndex >= 1 && sorted.length > 1,
      shouldCallTruco,
      reason: 'Seu parceiro já está fazendo a vaza — economize carta forte.',
    };
  }

  const winningCard = sorted.find(
    (c) => getCardPower(c, state.rules.modality, state.vira) > maxOppPower
  );

  if (winningCard && maxOppPower > 0) {
    return {
      recommendedCardId: winningCard.id,
      faceDown: false,
      shouldCallTruco,
      reason: `Jogue ${winningCard.rank} para matar a carta do adversário na medida certa.`,
    };
  }

  if (maxOppPower === 0) {
    // Leading the trick
    const pick = state.currentTrickIndex === 0 && sorted.length > 1 ? sorted[sorted.length - 2] : strongest;
    return {
      recommendedCardId: pick.id,
      faceDown: false,
      shouldCallTruco,
      reason:
        state.currentTrickIndex === 0
          ? 'Na 1ª vaza, saia firme para pressionar e garantir vantagem na cangada.'
          : 'Saia com sua carta mais forte para fechar a vaza.',
    };
  }

  return {
    recommendedCardId: weakest.id,
    faceDown: state.currentTrickIndex >= 1,
    shouldCallTruco: false,
    reason: 'Nenhuma carta supera a mesa — descarte a mais fraca para preservar força.',
  };
}

export function decideBotAction(
  state: MatchState,
  botSeatIndex: number
):
  | { type: 'play_card'; cardId: string; faceDown: boolean }
  | { type: 'call_truco' }
  | { type: 'respond_truco'; decision: 'accept' | 'fold' | 'raise' }
  | { type: 'mao_especial'; decision: 'play' | 'fold' }
  | null {
  const seat = state.seats[botSeatIndex];
  if (!seat) return null;
  const diff = seat.difficulty || state.rules.difficulty || 'experiente';

  // 1. Mão de 11 / 10 decision
  if (state.phase === 'mao_especial_decision' && state.maoEspecialTeam === seat.team) {
    const sorted = sortCardsByPower(seat.hand, state);
    const topPower = getCardPower(sorted[sorted.length - 1], state.rules.modality, state.vira);
    const hasManilha = seat.hand.some((c) => isManilha(c, state.rules.modality, state.vira));
    if (diff === 'iniciante') {
      return { type: 'mao_especial', decision: Math.random() < 0.7 ? 'play' : 'fold' };
    }
    const shouldPlay = hasManilha || topPower >= 9 || Math.random() < 0.25;
    return { type: 'mao_especial', decision: shouldPlay ? 'play' : 'fold' };
  }

  // 2. Truco response
  if (state.phase === 'truco_pending' && state.pendingTruco?.respondingTeam === seat.team) {
    const sorted = sortCardsByPower(seat.hand, state);
    const maxPower = sorted.length
      ? getCardPower(sorted[sorted.length - 1], state.rules.modality, state.vira)
      : 5;
    const manilhasCount = seat.hand.filter((c) =>
      isManilha(c, state.rules.modality, state.vira)
    ).length;

    const alreadyWonFirst = state.trickWinners[0] === seat.team;
    const canRaise =
      getNextTrucoValue(state.pendingTruco.proposedStake, state.rules.modality) !== null;

    if (manilhasCount >= 2 || (manilhasCount === 1 && alreadyWonFirst)) {
      if (canRaise && (diff !== 'iniciante' || Math.random() < 0.4)) {
        return { type: 'respond_truco', decision: 'raise' };
      }
      return { type: 'respond_truco', decision: 'accept' };
    }

    if (manilhasCount === 1 || maxPower >= 9 || alreadyWonFirst) {
      if (diff === 'blefeiro' && canRaise && Math.random() < 0.38) {
        return { type: 'respond_truco', decision: 'raise' };
      }
      return { type: 'respond_truco', decision: 'accept' };
    }

    if (diff === 'blefeiro' && Math.random() < 0.35) {
      return { type: 'respond_truco', decision: Math.random() < 0.4 && canRaise ? 'raise' : 'accept' };
    }
    if (diff === 'experiente' && maxPower >= 8 && Math.random() < 0.45) {
      return { type: 'respond_truco', decision: 'accept' };
    }
    if (diff === 'iniciante' && Math.random() < 0.35) {
      return { type: 'respond_truco', decision: 'accept' };
    }
    return { type: 'respond_truco', decision: 'fold' };
  }

  // 3. Turn to play or call Truco
  if (state.phase === 'playing' && state.turnSeat === botSeatIndex) {
    if (seat.hand.length === 0) return null;

    if (canSeatCallTruco(state, botSeatIndex)) {
      const manilhasCount = seat.hand.filter((c) =>
        isManilha(c, state.rules.modality, state.vira)
      ).length;
      const maxPower = Math.max(
        ...seat.hand.map((c) => getCardPower(c, state.rules.modality, state.vira))
      );
      const alreadyWonFirst = state.trickWinners[0] === seat.team;
      const partnerIdx = getPartnerSeat(botSeatIndex, state.rules.format);
      const partnerSignaledStrong =
        partnerIdx !== null &&
        state.bubbles.some(
          (b) =>
            b.isSignal &&
            b.seatIndex === partnerIdx &&
            b.targetTeamOnly === seat.team &&
            b.signalType !== 'fraca'
        );

      const strongCall =
        manilhasCount >= 1 || (alreadyWonFirst && maxPower >= 9) || partnerSignaledStrong;
      const isAlreadyRaised = state.handStake > 1;
      const bluffChance = isAlreadyRaised
        ? diff === 'blefeiro'
          ? 0.08
          : 0.02
        : diff === 'blefeiro'
        ? 0.28
        : diff === 'experiente'
        ? 0.1
        : 0.04;
      const callChance = partnerSignaledStrong
        ? isAlreadyRaised
          ? 0.5
          : 0.82
        : isAlreadyRaised
        ? manilhasCount >= 2 || (manilhasCount >= 1 && alreadyWonFirst)
          ? 0.35
          : 0.12
        : 0.52;

      if ((strongCall && Math.random() < callChance) || Math.random() < bluffChance) {
        return { type: 'call_truco' };
      }
    }

    const sorted = sortCardsByPower(seat.hand, state);
    if (diff === 'iniciante') {
      const pick = sorted[Math.floor(Math.random() * sorted.length)];
      return { type: 'play_card', cardId: pick.id, faceDown: false };
    }

    const hint = getSmartHint(state, botSeatIndex);
    if (hint) {
      return {
        type: 'play_card',
        cardId: hint.recommendedCardId,
        faceDown: hint.faceDown && Math.random() < 0.55,
      };
    }

    return { type: 'play_card', cardId: sorted[0].id, faceDown: false };
  }

  return null;
}

export function getPartnerSignalReaction(signal: SecretSignalType): string {
  switch (signal) {
    case 'zap':
      return 'Piscadela discreta: "Segura esse Zap que eu preparo o terreno!"';
    case 'copas':
      return 'Aceno sutil: "Copas na mão? Tô contigo!"';
    case 'espadilha':
      return 'Toque no ombro: "Espadilha anotada, parceiro!"';
    case 'ouros':
      return 'Olhar rápido: "Beleza, Ouros na manga!"';
    case 'alta':
      return 'Sinal positivo: "Boa! Carta alta ajuda na primeira!"';
    case 'fraca':
      return 'Aceno leve: "Entendi, jogo pesado agora."';
  }
}

export function evaluateBotPartnerTrucoProposal(
  state: MatchState,
  partnerSeatIndex: number
): {
  decision: 'accept' | 'raise' | 'fold';
  message: string;
} {
  const seat = state.seats[partnerSeatIndex];
  if (!seat || seat.hand.length === 0 || !state.pendingTruco) {
    return {
      decision: 'accept',
      message: 'Bora jogar, parceiro! Você aceita encarar?',
    };
  }

  const sorted = sortCardsByPower(seat.hand, state);
  const maxPower = getCardPower(sorted[sorted.length - 1], state.rules.modality, state.vira);
  const avgPower =
    seat.hand.reduce((acc, c) => acc + getCardPower(c, state.rules.modality, state.vira), 0) /
    seat.hand.length;
  const manilhasCount = seat.hand.filter((c) =>
    isManilha(c, state.rules.modality, state.vira)
  ).length;
  const alreadyWonFirst = state.trickWinners[0] === seat.team;
  const canRaise =
    getNextTrucoValue(state.pendingTruco.proposedStake, state.rules.modality) !== null;

  if (manilhasCount >= 2 || (manilhasCount >= 1 && (alreadyWonFirst || maxPower >= 10))) {
    if (canRaise) {
      return {
        decision: 'raise',
        message: 'Bora jogar, parceiro! Tô muito forte — aceita ir ou quer aumentar?',
      };
    }
    return {
      decision: 'accept',
      message: 'Bora jogar, parceiro! Tô armado aqui, você aceita ir pro jogo?',
    };
  }

  if (manilhasCount >= 1 || maxPower >= 9 || alreadyWonFirst || avgPower >= 7.5) {
    return {
      decision: 'accept',
      message: 'Bora jogar, parceiro! Tenho cartas boas — você aceita jogar?',
    };
  }

  return {
    decision: 'fold',
    message: 'Parceiro, tô com mão fraca aqui... prefere correr ou você garante?',
  };
}
