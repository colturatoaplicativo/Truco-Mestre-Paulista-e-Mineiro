import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Copy,
  Eye,
  Lock,
  MessageSquare,
  Play,
  Plus,
  Share2,
  Users,
  X,
} from 'lucide-react';
import { OnlineLobbyState, SocialUserDirectoryItem } from '../types/truco.ts';
import { AVATAR_OPTIONS } from '../engine/progression.ts';
import { CreatorBadge, ProBadge } from './CreatorBadge.tsx';

interface LobbyViewProps {
  lobby: OnlineLobbyState;
  playerId: string;
  isCreator?: boolean;
  isPro?: boolean;
  friends?: SocialUserDirectoryItem[];
  onInviteFriend?: (friendId: string, roomCode: string) => void;
  onToggleReady: () => void;
  onAddBot: () => void;
  onSitEmptySeat: (seatIndex: number) => void;
  onRequestSwap: (seatIndex: number) => void;
  onRespondSwap: (accept: boolean) => void;
  onSendLobbyPhrase?: (text: string) => void;
  onOpenProModal?: () => void;
  onStartMatch: () => void;
  onLeaveLobby: () => void;
}

const LOBBY_FREE_PHRASES = [
  'Bora começar!',
  'Só falta mais um!',
  'Valendo o café!',
  'Tô pronto!',
];

const LOBBY_PRO_PHRASES = [
  '⚡ Mesa VIP liberada!',
  '🔥 Hoje ninguém corre!',
  '🃏 Embaralha que eu tô inspirado!',
];

export const LobbyView: React.FC<LobbyViewProps> = ({
  lobby,
  playerId,
  isCreator = false,
  isPro = false,
  friends = [],
  onInviteFriend,
  onToggleReady,
  onAddBot,
  onSitEmptySeat,
  onRequestSwap,
  onRespondSwap,
  onSendLobbyPhrase,
  onOpenProModal,
  onStartMatch,
  onLeaveLobby,
}) => {
  const [copied, setCopied] = useState(false);
  const [invitedId, setInvitedId] = useState<string | null>(null);
  const [showLobbyPhrases, setShowLobbyPhrases] = useState(false);
  const isHost = lobby.hostPlayerId === playerId;
  const mySeat = lobby.seats.find((s) => s.playerId === playerId);
  const inviteUrl = `${window.location.origin}/?room=${lobby.roomCode}`;

  const copyLink = async () => {
    await navigator.clipboard?.writeText(inviteUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const mod = lobby.rules.modality === 'paulista' ? 'Paulista' : 'Mineiro';
  const creatorSig = isCreator ? '\n👑 Mesa criada pelo autor do Truco Mestre' : '';
  const roomTitleLine = lobby.roomName ? ` (${lobby.roomName})` : '';
  const whatsappText = encodeURIComponent(
    `Bora jogar Truco ${mod} (${lobby.rules.format})${roomTitleLine} comigo!\nCódigo da sala: *${lobby.roomCode}*${creatorSig}\nEntre direto pelo link: ${inviteUrl}`
  );
  const whatsappHref = `https://wa.me/?text=${whatsappText}`;

  const swapForMe =
    lobby.swapRequest && lobby.seats[lobby.swapRequest.toSeat]?.playerId === playerId
      ? lobby.swapRequest
      : null;

  const team0 = lobby.seats.filter((s) => s.team === 0);
  const team1 = lobby.seats.filter((s) => s.team === 1);
  const recentLobbyBubbles = (lobby.lobbyBubbles || []).slice(-4);

  const renderSeatCard = (seat: OnlineLobbyState['seats'][number]) => {
    const isMe = seat.playerId === playerId;
    const isEmpty = !seat.playerId && !seat.isBot;
    const avatar = AVATAR_OPTIONS.find((a) => a.id === seat.avatarId)?.symbol || '♣️';

    return (
      <div
        key={seat.seatIndex}
        className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
          isMe ? 'bg-emerald-950/40 border-emerald-500/40' : 'bg-white/5 border-white/10'
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-black/40 flex items-center justify-center text-lg shrink-0">
            {isEmpty ? '🪑' : avatar}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
              <span className="text-sm font-semibold text-white truncate">
                {isEmpty ? 'Vaga Livre' : seat.name}
                {isMe && ' (Você)'}
              </span>
              {!isEmpty && seat.isCreator && <CreatorBadge compact />}
              {!isEmpty && !seat.isCreator && seat.isPro && <ProBadge compact />}
            </div>
            <div className="text-xs text-stone-400">
              {isEmpty
                ? 'Aguardando jogador'
                : seat.isBot
                ? 'Robô · Pronto'
                : seat.ready
                ? 'Pronto para jogar'
                : 'Aguardando'}
            </div>
          </div>
        </div>

        <div className="shrink-0">
          {isEmpty && mySeat && (
            <button
              type="button"
              onClick={() => onSitEmptySeat(seat.seatIndex)}
              className="min-h-[40px] px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 text-xs font-bold"
            >
              Sentar aqui
            </button>
          )}
          {!isEmpty && !isMe && lobby.rules.format === '2v2' && mySeat && (
            <button
              type="button"
              onClick={() => onRequestSwap(seat.seatIndex)}
              className="min-h-[40px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-stone-200 text-xs font-semibold flex items-center gap-1"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              <span>Trocar</span>
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-[100dvh] bg-[#121417] text-stone-100 p-4 pt-safe pb-safe flex flex-col max-w-xl mx-auto">
      <div className="flex items-center justify-between pb-3 border-b border-white/10 gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="font-display text-xl font-extrabold text-white truncate">
              {lobby.roomName ? lobby.roomName : `Sala ${lobby.roomCode}`}
            </h1>
            {lobby.hasPassword && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/40 text-amber-200 text-[10px] font-bold">
                <Lock className="w-3 h-3" />
                <span>Privada</span>
              </span>
            )}
          </div>
          <p className="text-xs text-stone-400">
            Código <strong className="font-mono-tab text-stone-200">{lobby.roomCode}</strong> ·{' '}
            {lobby.rules.modality === 'paulista' ? 'Truco Paulista' : 'Truco Mineiro'} ·{' '}
            {lobby.rules.format}
            {lobby.rules.seriesMode === 'best_of_3' ? ' · Melhor de 3 (Queda)' : ''}
            {lobby.rules.noTruco ? ' · Sem Truco' : ''}
            {(lobby.spectators?.length || 0) > 0 ? ` · ${lobby.spectators!.length} assistindo` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={onLeaveLobby}
          className="min-h-[44px] px-3 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-stone-300 shrink-0"
        >
          Sair da Sala
        </button>
      </div>

      {/* Invite Links */}
      <div className="mt-4 p-3.5 rounded-2xl bg-[#181b20] border border-white/10 flex flex-col gap-2.5">
        <div className="text-xs text-stone-400">Convide amigos com o link ou código acima</div>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={copyLink}
            className="min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white flex items-center justify-center gap-1.5"
          >
            {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Link Copiado' : 'Copiar Link'}</span>
          </button>
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] rounded-xl bg-[#25D366]/20 hover:bg-[#25D366]/30 border border-[#25D366]/40 text-xs font-semibold text-[#4ade80] flex items-center justify-center gap-1.5"
          >
            <Share2 className="w-4 h-4" />
            <span>WhatsApp</span>
          </a>
        </div>

        {friends.length > 0 && onInviteFriend && (
          <div className="pt-2 border-t border-white/10">
            <div className="text-[11px] font-semibold text-stone-400 mb-1.5">
              Convidar amigos adicionados
            </div>
            <div className="flex flex-wrap gap-1.5">
              {friends.slice(0, 6).map((f) => (
                <button
                  key={f.socialId}
                  type="button"
                  onClick={() => {
                    onInviteFriend(f.socialId, lobby.roomCode);
                    setInvitedId(f.socialId);
                    setTimeout(() => setInvitedId(null), 2000);
                  }}
                  className="min-h-[36px] px-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-xs font-semibold text-emerald-200"
                >
                  {invitedId === f.socialId ? `Convidado ✓` : `+ ${f.nickname}`}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Swap Request Prompt */}
      {swapForMe && (
        <div className="mt-3 p-3.5 rounded-2xl bg-amber-500/15 border border-amber-400/50 flex items-center justify-between gap-2">
          <div className="text-xs text-amber-100">
            <strong>{swapForMe.fromName}</strong> pediu para trocar de assento com você.
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onRespondSwap(true)}
              className="min-h-[40px] px-3 rounded-lg bg-emerald-500 text-stone-950 text-xs font-bold"
            >
              Aceitar
            </button>
            <button
              type="button"
              onClick={() => onRespondSwap(false)}
              className="min-h-[40px] px-2.5 rounded-lg bg-rose-900 text-white text-xs font-bold"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Teams */}
      <div className="mt-4 space-y-4 flex-1">
        <div>
          <div className="text-xs font-bold text-emerald-400 mb-2 flex items-center gap-1.5">
            <Users className="w-4 h-4" />
            <span>
              {lobby.rules.format === '2v2'
                ? 'Dupla A (Assentos opostos · A1 e A2)'
                : 'Jogador 1 (Individual 1v1)'}
            </span>
          </div>
          <div className="space-y-2">{team0.map(renderSeatCard)}</div>
        </div>

        <div>
          <div className="text-xs font-bold text-rose-400 mb-2 flex items-center gap-1.5">
            <Users className="w-4 h-4" />
            <span>
              {lobby.rules.format === '2v2'
                ? 'Dupla B (Assentos opostos · B1 e B2)'
                : 'Jogador 2 (Individual 1v1)'}
            </span>
          </div>
          <div className="space-y-2">{team1.map(renderSeatCard)}</div>
        </div>

        {/* Lobby Quick Phrases Feed + Selector */}
        {onSendLobbyPhrase && (
          <div className="p-3 rounded-2xl bg-[#181b20] border border-white/10 space-y-2">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-stone-300 flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-amber-400" />
                <span>Frases Rápidas no Lobby</span>
              </div>
              <button
                type="button"
                onClick={() => setShowLobbyPhrases((v) => !v)}
                className="text-[11px] font-bold text-amber-300 hover:underline"
              >
                {showLobbyPhrases ? 'Ocultar' : 'Enviar frase'}
              </button>
            </div>

            {recentLobbyBubbles.length > 0 && (
              <div className="space-y-1 max-h-24 overflow-y-auto">
                {recentLobbyBubbles.map((b) => (
                  <div key={b.id} className="text-xs text-stone-200 bg-black/35 px-2.5 py-1.5 rounded-lg">
                    <strong className="text-amber-300">{b.senderName}: </strong>
                    <span>{b.text}</span>
                  </div>
                ))}
              </div>
            )}

            {showLobbyPhrases && (
              <div className="pt-1 grid grid-cols-2 gap-1.5">
                {LOBBY_FREE_PHRASES.map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() => {
                      onSendLobbyPhrase(phrase);
                      setShowLobbyPhrases(false);
                    }}
                    className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-stone-100 text-left"
                  >
                    {phrase}
                  </button>
                ))}
                {LOBBY_PRO_PHRASES.map((phrase) => (
                  <button
                    key={phrase}
                    type="button"
                    onClick={() => {
                      if (!isPro) {
                        onOpenProModal?.();
                        return;
                      }
                      onSendLobbyPhrase(phrase);
                      setShowLobbyPhrases(false);
                    }}
                    className={`min-h-[38px] px-2.5 py-1.5 rounded-xl border text-xs text-left flex items-center justify-between gap-1 ${
                      isPro
                        ? 'bg-amber-500/15 border-amber-400/40 text-amber-100 hover:bg-amber-500/25'
                        : 'bg-black/40 border-white/10 text-stone-400'
                    }`}
                  >
                    <span className="truncate">{phrase}</span>
                    {!isPro && <Lock className="w-3 h-3 text-amber-400 shrink-0" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Host & Player Footer Actions */}
      <div className="mt-4 pt-3 border-t border-white/10 flex flex-col gap-2">
        {!mySeat ? (
          <div className="min-h-[48px] px-4 rounded-xl bg-black/45 border border-amber-400/30 text-amber-200 text-xs font-semibold flex items-center justify-center gap-2">
            <Eye className="w-4 h-4 text-amber-300" />
            <span>Modo Espectador · Aguardando início da partida</span>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleReady}
              className={`min-h-[48px] flex-1 rounded-xl font-bold text-sm ${
                mySeat?.ready
                  ? 'bg-emerald-500 text-stone-950'
                  : 'bg-white/10 hover:bg-white/15 text-white'
              }`}
            >
              {mySeat?.ready ? 'Pronto ✓' : 'Marcar Pronto'}
            </button>

            {isHost && lobby.seats.some((s) => !s.playerId && !s.isBot) && (
              <button
                type="button"
                onClick={onAddBot}
                className="min-h-[48px] px-4 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-300 font-bold text-xs flex items-center gap-1"
              >
                <Plus className="w-4 h-4" />
                <span>Adicionar Robô</span>
              </button>
            )}
          </div>
        )}

        {isHost && (
          <button
            type="button"
            onClick={onStartMatch}
            className="min-h-[50px] w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-display font-extrabold text-base flex items-center justify-center gap-2"
          >
            <Play className="w-5 h-5" />
            <span>Iniciar Partida</span>
          </button>
        )}
      </div>
    </div>
  );
};
