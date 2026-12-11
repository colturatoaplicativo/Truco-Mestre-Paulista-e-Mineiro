import React, { useState } from 'react';
import { Award, Coins, Crown, Eye, Play, Plus, Swords, Trophy, Users } from 'lucide-react';
import {
  GameFormat,
  Modality,
  OnlineTournamentMatch,
  OnlineTournamentState,
} from '../types/truco.ts';
import { AVATAR_OPTIONS } from '../engine/progression.ts';

interface OnlineTournamentViewProps {
  tournaments: OnlineTournamentState[];
  playerId: string;
  playerName: string;
  playerAvatar: string;
  exclusiveRanks: string[];
  activeExclusiveRank: string | null;
  onSelectExclusiveRank: (rank: string | null) => void;
  onCreateTournament: (params: {
    title: string;
    modality: Modality;
    format: GameFormat;
  }) => void;
  onJoinTournament: (tournamentId: string) => void;
  onStartTournament: (tournamentId: string) => void;
  onJoinMatchRoom: (roomCode: string) => void;
  onSpectateMatchRoom?: (roomCode: string) => void;
}

export const OnlineTournamentView: React.FC<OnlineTournamentViewProps> = ({
  tournaments,
  playerId,
  exclusiveRanks,
  activeExclusiveRank,
  onSelectExclusiveRank,
  onCreateTournament,
  onJoinTournament,
  onStartTournament,
  onJoinMatchRoom,
  onSpectateMatchRoom,
}) => {
  const [title, setTitle] = useState('');
  const [modality, setModality] = useState<Modality>('paulista');
  const [format, setFormat] = useState<GameFormat>('1v1');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const selected =
    tournaments.find((t) => t.tournamentId === selectedId) ||
    tournaments.find((t) => t.participants.some((p) => p.playerId === playerId)) ||
    tournaments[0] ||
    null;

  const getAvatar = (id: string) => AVATAR_OPTIONS.find((a) => a.id === id)?.symbol || '♣️';

  const renderMatchCard = (m: OnlineTournamentMatch) => {
    const isMyMatch =
      m.slotA?.playerId === playerId || m.slotB?.playerId === playerId;
    const canEnter = isMyMatch && m.status === 'in_progress' && Boolean(m.roomCode);
    const canSpectate =
      !isMyMatch && m.status === 'in_progress' && Boolean(m.roomCode) && Boolean(onSpectateMatchRoom);

    return (
      <div
        key={m.matchId}
        className={`p-3 rounded-2xl border space-y-2 ${
          canEnter
            ? 'bg-emerald-950/50 border-emerald-400'
            : m.status === 'finished'
            ? 'bg-black/40 border-white/10'
            : 'bg-[#181b20] border-white/10'
        }`}
      >
        <div className="flex items-center justify-between text-[11px] text-stone-400">
          <span className="font-semibold text-amber-300">{m.roundName}</span>
          <span>
            {m.status === 'finished'
              ? 'Encerrado'
              : m.status === 'in_progress'
              ? 'Em andamento'
              : 'Aguardando'}
          </span>
        </div>

        <div className="space-y-1.5">
          {[m.slotA, m.slotB].map((slot, idx) => {
            const isWinner = Boolean(slot && m.winnerId === slot.playerId);
            const isMe = slot?.playerId === playerId;
            return (
              <div
                key={idx}
                className={`px-2.5 py-1.5 rounded-xl flex items-center justify-between text-xs ${
                  isWinner
                    ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-200 font-bold'
                    : 'bg-black/45 text-stone-200'
                }`}
              >
                <span className="truncate">
                  {slot ? `${getAvatar(slot.avatarId)} ${slot.name}${isMe ? ' (Você)' : ''}` : 'A definir'}
                </span>
                {isWinner && <span className="text-emerald-400 text-[11px] font-bold">Venceu</span>}
              </div>
            );
          })}
        </div>

        {canEnter && m.roomCode && (
          <button
            type="button"
            onClick={() => onJoinMatchRoom(m.roomCode!)}
            className="min-h-[44px] w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-display font-extrabold text-xs flex items-center justify-center gap-1.5"
          >
            <Play className="w-4 h-4" />
            <span>Entrar na Minha Mesa</span>
          </button>
        )}

        {canSpectate && m.roomCode && onSpectateMatchRoom && (
          <button
            type="button"
            onClick={() => onSpectateMatchRoom(m.roomCode!)}
            className="min-h-[40px] w-full rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-stone-200 font-bold text-xs flex items-center justify-center gap-1.5"
          >
            <Eye className="w-4 h-4 text-amber-300" />
            <span>Assistir Ao Vivo</span>
          </button>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5 pb-24">
      {/* Header & Exclusive Ranks Showcase */}
      <section className="p-4 rounded-2xl bg-[#181b20] border border-amber-400/30 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-amber-400 font-display font-extrabold text-lg">
              <Crown className="w-5 h-5" />
              <span>Torneios Online Eliminatórios</span>
            </div>
            <p className="text-xs text-stone-400 mt-0.5">
              Chaves em Quartas, Semifinal e Final. Campeões ganham +350 XP, +250 moedas e patente exclusiva.
            </p>
          </div>
        </div>

        {exclusiveRanks.length > 0 && (
          <div className="pt-2 border-t border-white/10">
            <div className="text-xs font-semibold text-amber-300 mb-1.5 flex items-center gap-1.5">
              <Award className="w-4 h-4" />
              <span>Suas Patentes Exclusivas de Campeão</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {exclusiveRanks.map((rank) => {
                const active = activeExclusiveRank === rank;
                return (
                  <button
                    key={rank}
                    type="button"
                    onClick={() => onSelectExclusiveRank(active ? null : rank)}
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-bold border ${
                      active
                        ? 'bg-amber-500 text-stone-950 border-amber-300'
                        : 'bg-black/45 text-amber-200 border-amber-400/30'
                    }`}
                  >
                    {rank} {active ? '✓' : ''}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Create New Online Tournament */}
      <section className="p-4 rounded-2xl bg-[#181b20] border border-white/10 space-y-3">
        <h3 className="font-display text-sm font-bold text-white flex items-center gap-2">
          <Plus className="w-4 h-4 text-emerald-400" />
          <span>Criar Novo Torneio</span>
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="text"
            maxLength={32}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Nome do torneio (opcional)"
            className="h-11 px-3 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
          />
          <select
            value={modality}
            onChange={(e) => setModality(e.target.value as Modality)}
            className="h-11 px-3 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
          >
            <option value="paulista">Truco Paulista</option>
            <option value="mineiro">Truco Mineiro</option>
          </select>
          <select
            value={format}
            onChange={(e) => setFormat(e.target.value as GameFormat)}
            className="h-11 px-3 rounded-xl bg-black/50 border border-white/15 text-xs text-white"
          >
            <option value="1v1">1v1 Individual</option>
            <option value="2v2">2v2 (com Parceiro Bot)</option>
          </select>
        </div>
        <button
          type="button"
          onClick={() => {
            onCreateTournament({ title, modality, format });
            setTitle('');
          }}
          className="min-h-[46px] w-full rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-display font-extrabold text-sm flex items-center justify-center gap-2"
        >
          <Trophy className="w-4 h-4" />
          <span>Abrir Inscrições (8 Vagas)</span>
        </button>
      </section>

      {/* Open / Active Tournaments Selector */}
      {tournaments.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-xs font-bold text-stone-400 uppercase tracking-wider">
            Chaves Disponíveis ({tournaments.length})
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {tournaments.map((t) => {
              const active = selected?.tournamentId === t.tournamentId;
              return (
                <button
                  key={t.tournamentId}
                  type="button"
                  onClick={() => setSelectedId(t.tournamentId)}
                  className={`p-3 rounded-2xl border text-left transition ${
                    active
                      ? 'bg-emerald-950/40 border-emerald-400'
                      : 'bg-[#181b20] border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-sm text-white truncate">
                      {t.title}
                    </span>
                    <span className="text-[11px] font-mono-tab text-amber-300 shrink-0">
                      {t.participants.length}/8
                    </span>
                  </div>
                  <div className="text-[11px] text-stone-400 mt-1">
                    {t.modality === 'paulista' ? 'Paulista' : 'Mineiro'} · {t.format} ·{' '}
                    {t.status === 'registration'
                      ? 'Inscrições abertas'
                      : t.status === 'running'
                      ? 'Em andamento'
                      : `Campeão: ${t.championName}`}
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Selected Tournament Bracket */}
      {selected ? (
        <section className="p-4 rounded-2xl bg-[#181b20] border border-white/10 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
            <div>
              <h3 className="font-display text-lg font-extrabold text-white">{selected.title}</h3>
              <div className="text-xs text-stone-400 flex items-center gap-2 mt-0.5">
                <span>
                  Prêmio: +{selected.rewardXp} XP · +{selected.rewardCoins} moedas ·{' '}
                  <strong className="text-amber-300">{selected.rewardExclusiveRank}</strong>
                </span>
              </div>
            </div>

            {selected.status === 'registration' && (
              <div className="flex items-center gap-2">
                {!selected.participants.some((p) => p.playerId === playerId) &&
                  selected.participants.length < 8 && (
                    <button
                      type="button"
                      onClick={() => onJoinTournament(selected.tournamentId)}
                      className="min-h-[44px] px-4 rounded-xl bg-emerald-500 text-stone-950 font-bold text-xs whitespace-nowrap"
                    >
                      Inscrever-se
                    </button>
                  )}
                {selected.hostPlayerId === playerId && (
                  <button
                    type="button"
                    onClick={() => onStartTournament(selected.tournamentId)}
                    className="min-h-[44px] px-4 rounded-xl bg-amber-500 text-stone-950 font-extrabold text-xs flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Swords className="w-4 h-4" />
                    <span>Iniciar Chaves (Completar c/ Robôs)</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Champion Banner */}
          {selected.status === 'completed' && selected.championName && (
            <div className="p-4 rounded-2xl bg-amber-500/15 border border-amber-400 text-center space-y-1">
              <div className="text-2xl">👑</div>
              <div className="font-display text-base font-extrabold text-amber-300">
                {selected.championName} venceu o torneio!
              </div>
              <div className="text-xs text-stone-300 flex items-center justify-center gap-2">
                <Coins className="w-3.5 h-3.5 text-amber-400" />
                <span>
                  Patente concedida: <strong>{selected.rewardExclusiveRank}</strong>
                </span>
              </div>
            </div>
          )}

          {/* Participants list during registration */}
          {selected.status === 'registration' && (
            <div>
              <div className="text-xs font-semibold text-stone-400 mb-2 flex items-center gap-1.5">
                <Users className="w-4 h-4" />
                <span>Inscritos ({selected.participants.length}/8)</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {Array.from({ length: 8 }).map((_, idx) => {
                  const p = selected.participants[idx];
                  return (
                    <div
                      key={idx}
                      className="p-2.5 rounded-xl bg-black/40 border border-white/10 text-xs truncate"
                    >
                      {p ? `${getAvatar(p.avatarId)} ${p.name}` : 'Vaga aberta'}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3-Round Elimination Bracket */}
          {selected.status !== 'registration' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <div className="text-xs font-bold text-stone-300 uppercase">Quartas de Final</div>
                {selected.matches.filter((m) => m.roundIndex === 0).map(renderMatchCard)}
              </div>
              <div className="space-y-2">
                <div className="text-xs font-bold text-stone-300 uppercase">Semifinal</div>
                {selected.matches.filter((m) => m.roundIndex === 1).map(renderMatchCard)}
              </div>
              <div className="space-y-2">
                <div className="text-xs font-bold text-amber-400 uppercase">Grande Final</div>
                {selected.matches.filter((m) => m.roundIndex === 2).map(renderMatchCard)}
              </div>
            </div>
          )}
        </section>
      ) : (
        <div className="p-6 rounded-2xl bg-[#181b20] border border-white/10 text-center text-xs text-stone-400">
          Nenhum torneio aberto no momento. Crie o primeiro acima para iniciar uma chave mata-mata!
        </div>
      )}
    </div>
  );
};
