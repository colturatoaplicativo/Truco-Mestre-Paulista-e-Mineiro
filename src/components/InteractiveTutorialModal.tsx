import React, { useState } from 'react';
import { CheckCircle2, EyeOff, GraduationCap, Play, X, Zap } from 'lucide-react';
import { Card } from '../types/truco.ts';
import { PlayingCard } from './PlayingCard.tsx';

interface InteractiveTutorialModalProps {
  open: boolean;
  onClose: () => void;
  onFinishStartMatch?: () => void;
}

const STEP1_VIRA: Card = { id: 'tut_vira_7h', rank: '7', suit: 'hearts' };
const STEP1_HAND: Card[] = [
  { id: 'tut_qc', rank: 'Q', suit: 'clubs' },
  { id: 'tut_as', rank: 'A', suit: 'spades' },
  { id: 'tut_4d', rank: '4', suit: 'diamonds' },
];

const STEP2_HAND: Card[] = [
  { id: 'tut_7h', rank: '7', suit: 'hearts' },
  { id: 'tut_3s', rank: '3', suit: 'spades' },
];

const STEP3_HAND: Card[] = [
  { id: 'tut_4c', rank: '4', suit: 'clubs' },
  { id: 'tut_5d', rank: '5', suit: 'diamonds' },
];

export const InteractiveTutorialModal: React.FC<InteractiveTutorialModalProps> = ({
  open,
  onClose,
  onFinishStartMatch,
}) => {
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [feedback, setFeedback] = useState('');
  const [coverArmed, setCoverArmed] = useState(false);

  if (!open) return null;

  const resetAndClose = () => {
    setStep(1);
    setFeedback('');
    setCoverArmed(false);
    onClose();
  };

  const handleStep1Card = (card: Card) => {
    if (card.rank === 'Q' && card.suit === 'clubs') {
      setFeedback('Boa! A Dama de Paus (Q♣) é o Zap neste Vira e vence qualquer carta!');
      setTimeout(() => {
        setFeedback('');
        setStep(2);
      }, 950);
    } else {
      setFeedback(
        'Quase! O Vira é 7♥, então a carta seguinte (Q) vira Manilha. Toque no Zap (Q♣)!'
      );
    }
  };

  const handleStep2Choice = (action: 'accept' | 'raise' | 'fold') => {
    if (action === 'fold') {
      setFeedback('Você tem o 7 de Copas e um 3 — mão forte demais para correr! Tente Aceitar ou Pedir 6.');
      return;
    }
    setFeedback(
      action === 'raise'
        ? 'Coragem de mesa! Com manilha e um 3, pedir 6 pressiona o adversário!'
        : 'Aceito com segurança! Agora a mão vale 3 tentos.'
    );
    setTimeout(() => {
      setFeedback('');
      setStep(3);
    }, 950);
  };

  const handleStep3Card = () => {
    if (!coverArmed) {
      setFeedback('Primeiro toque no botão "Cobrir" para virar sua próxima carta para baixo!');
      return;
    }
    setFeedback('Perfeito! Carta jogada virada — ótimo para esconder blefes ou poupar força.');
    setTimeout(() => {
      setFeedback('');
      setCoverArmed(false);
      setStep(4);
    }, 950);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-[#181b20] border border-emerald-400/40 p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2 text-emerald-400 font-display font-extrabold text-base">
            <GraduationCap className="w-5 h-5" />
            <span>Tutorial Rápido ({step}/4)</span>
          </div>
          <button
            type="button"
            onClick={resetAndClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-stone-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress indicator */}
        <div className="grid grid-cols-4 gap-1.5">
          {[1, 2, 3, 4].map((idx) => (
            <div
              key={idx}
              className={`h-1.5 rounded-full ${
                idx <= step ? 'bg-emerald-400' : 'bg-white/10'
              }`}
            />
          ))}
        </div>

        {step === 1 && (
          <div className="space-y-3">
            <h3 className="font-display text-base font-bold text-white">
              1. O Vira e as Manilhas (Paulista)
            </h3>
            <p className="text-xs text-stone-300 leading-relaxed">
              Na fila <strong>4 5 6 7 Q J K A 2 3</strong>, a carta logo acima do <strong>Vira</strong> vira Manilha na ordem{' '}
              <strong>♣ Zap &gt; ♥ Copas &gt; ♠ Espada &gt; ♦ Ouros</strong>.
            </p>
            <div className="p-3 rounded-2xl bg-black/45 border border-white/10 flex items-center justify-center gap-3">
              <div className="text-xs text-amber-300 font-bold">Vira da mesa:</div>
              <PlayingCard card={STEP1_VIRA} size="sm" modality="paulista" vira={STEP1_VIRA} />
            </div>
            <div className="text-xs font-bold text-emerald-300 text-center">
              Toque na carta mais forte da sua mão (o Zap):
            </div>
            <div className="flex items-center justify-center gap-3">
              {STEP1_HAND.map((card) => (
                <PlayingCard
                  key={card.id}
                  card={card}
                  size="md"
                  modality="paulista"
                  vira={STEP1_VIRA}
                  onClick={() => handleStep1Card(card)}
                />
              ))}
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-3">
            <h3 className="font-display text-base font-bold text-white">
              2. Respondendo ao Truco
            </h3>
            <p className="text-xs text-stone-300 leading-relaxed">
              Quando o adversário gritar <strong>TRUCO!</strong>, suas cartas continuam visíveis para você decidir: <strong>Correr</strong> (cede os tentos atuais), <strong>Aceitar</strong> ou <strong>Pedir 6</strong>.
            </p>
            <div className="p-3 rounded-2xl bg-black/45 border border-amber-400/50 space-y-2.5 text-center">
              <div className="font-display text-xl font-extrabold text-amber-400">TRUCO!</div>
              <div className="text-[11px] text-stone-300">Zé da Vila pediu 3 tentos · Truco Mineiro</div>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => handleStep2Choice('fold')}
                  className="min-h-[42px] rounded-xl bg-rose-900/70 text-rose-100 text-xs font-bold"
                >
                  Correr
                </button>
                <button
                  type="button"
                  onClick={() => handleStep2Choice('accept')}
                  className="min-h-[42px] rounded-xl bg-emerald-600 text-white text-xs font-bold"
                >
                  Aceitar
                </button>
                <button
                  type="button"
                  onClick={() => handleStep2Choice('raise')}
                  className="min-h-[42px] rounded-xl bg-amber-500 text-stone-950 text-xs font-extrabold"
                >
                  Pedir 6!
                </button>
              </div>
            </div>
            <div className="flex items-center justify-center gap-3">
              {STEP2_HAND.map((card) => (
                <PlayingCard key={card.id} card={card} size="md" modality="mineiro" />
              ))}
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="space-y-3">
            <h3 className="font-display text-base font-bold text-white">
              3. Jogando Carta Coberta
            </h3>
            <p className="text-xs text-stone-300 leading-relaxed">
              A partir da <strong>2ª vaza</strong>, você pode ativar <strong>Cobrir</strong> e tocar em uma carta para descartá-la virada para baixo (ela não pontua na vaza, mas esconde seu jogo).
            </p>
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setCoverArmed((v) => !v)}
                className={`min-h-[42px] px-4 rounded-xl border text-xs font-bold flex items-center gap-1.5 ${
                  coverArmed
                    ? 'bg-amber-500 text-stone-950 border-amber-300'
                    : 'bg-black/50 text-stone-200 border-white/20'
                }`}
              >
                <EyeOff className="w-4 h-4" />
                <span>{coverArmed ? 'Cobrir Ativo ✓' : '1º: Toque em Cobrir'}</span>
              </button>
            </div>
            <div className="flex items-center justify-center gap-3">
              {STEP3_HAND.map((card) => (
                <PlayingCard
                  key={card.id}
                  card={card}
                  size="md"
                  modality="paulista"
                  vira={STEP1_VIRA}
                  coverPreview={coverArmed}
                  onClick={handleStep3Card}
                />
              ))}
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="space-y-3">
            <div className="flex items-center gap-2 text-emerald-400">
              <CheckCircle2 className="w-5 h-5" />
              <h3 className="font-display text-base font-bold text-white">Pronto para a Mesa!</h3>
            </div>
            <div className="p-3 rounded-2xl bg-black/45 border border-white/10 space-y-2 text-xs text-stone-300">
              <div>
                <strong className="text-emerald-300">Truco Paulista:</strong> A manilha muda toda mão conforme o Vira. Apostas: 1 → 3 → 6 → 9 → 12.
              </div>
              <div>
                <strong className="text-amber-300">Truco Mineiro:</strong> Manilhas fixas (4♣ Zap, 7♥ Copas, A♠ Espadilha, 7♦ Ouros). Apostas: 2 → 4 → 6 → 10 → 12.
              </div>
              <div>
                <strong className="text-stone-100">Dica extra:</strong> No 2v2 você pode usar <strong>Sinais</strong> secretos para seu parceiro!
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                resetAndClose();
                onFinishStartMatch?.();
              }}
              className="min-h-[48px] w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-display font-extrabold text-sm flex items-center justify-center gap-2"
            >
              <Play className="w-4 h-4" />
              <span>Começar Partida Agora</span>
            </button>
          </div>
        )}

        {feedback && (
          <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/50 text-xs font-semibold text-amber-200 text-center flex items-center justify-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span>{feedback}</span>
          </div>
        )}
      </div>
    </div>
  );
};
