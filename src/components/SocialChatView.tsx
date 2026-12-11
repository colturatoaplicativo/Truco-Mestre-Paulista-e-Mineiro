import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  Bell,
  Check,
  Copy,
  ImagePlus,
  MessageCircle,
  Mic,
  Pencil,
  Search,
  Send,
  Share2,
  ShieldOff,
  Square,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  ChatMessage,
  FriendNotification,
  FriendRequestItem,
  SocialUserDirectoryItem,
} from '../types/truco.ts';
import { AVATAR_OPTIONS } from '../engine/progression.ts';

interface SocialChatViewProps {
  playerId: string;
  me: SocialUserDirectoryItem | null;
  friends: SocialUserDirectoryItem[];
  blockedUsers: SocialUserDirectoryItem[];
  incomingRequests: FriendRequestItem[];
  outgoingRequests: FriendRequestItem[];
  notifications: FriendNotification[];
  searchResults: SocialUserDirectoryItem[];
  socialError: string;
  socialFeedback?: string;
  initialFriendCode?: string;
  activeChatFriendId: string | null;
  messages: ChatMessage[];
  currentLobbyCode?: string;
  onSelectChatFriend: (friendId: string | null) => void;
  onSearchUsers: (query: string) => void;
  onAddFriendByCode: (code: string) => void;
  onSendFriendRequest: (targetSocialId: string) => void;
  onRespondFriendRequest: (requestId: string, accept: boolean) => void;
  onDismissNotification: (notificationId: string) => void;
  onBlockUser: (targetId: string) => void;
  onUnblockUser: (targetId: string) => void;
  onInviteFriendToRoom: (friendId: string, roomCode: string) => void;
  onJoinInvitedRoom: (roomCode: string) => void;
  onSendChatMessage: (payload: {
    recipientId: string;
    kind: 'text' | 'audio' | 'image';
    text?: string;
    mediaDataUrl?: string;
    audioDurationSec?: number;
  }) => void;
  onEditChatMessage: (recipientId: string, messageId: string, text: string) => void;
  onDeleteChatMessage: (recipientId: string, messageId: string) => void;
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxSide = 720;
        let w = img.width;
        let h = img.height;
        if (w > maxSide || h > maxSide) {
          if (w >= h) {
            h = Math.round((h * maxSide) / w);
            w = maxSide;
          } else {
            w = Math.round((w * maxSide) / h);
            h = maxSide;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Falha ao processar imagem.'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = () => reject(new Error('Imagem inválida.'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Erro ao ler arquivo.'));
    reader.readAsDataURL(file);
  });
}

async function safeCopyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fallback for iframes or restricted contexts
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export const SocialChatView: React.FC<SocialChatViewProps> = ({
  playerId,
  me,
  friends,
  blockedUsers,
  incomingRequests,
  outgoingRequests,
  notifications,
  searchResults,
  socialError,
  socialFeedback = '',
  initialFriendCode = '',
  activeChatFriendId,
  messages,
  currentLobbyCode,
  onSelectChatFriend,
  onSearchUsers,
  onAddFriendByCode,
  onSendFriendRequest,
  onRespondFriendRequest,
  onDismissNotification,
  onBlockUser,
  onUnblockUser,
  onInviteFriendToRoom,
  onJoinInvitedRoom,
  onSendChatMessage,
  onEditChatMessage,
  onDeleteChatMessage,
}) => {
  const [friendCodeInput, setFriendCodeInput] = useState(initialFriendCode);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [sharedLinkFeedback, setSharedLinkFeedback] = useState('');
  const [textInput, setTextInput] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [mediaError, setMediaError] = useState('');
  const [invitedFeedback, setInvitedFeedback] = useState('');

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef<number>(0);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  const activeFriend = friends.find((f) => f.socialId === activeChatFriendId) || null;
  const getAvatar = (id: string) => AVATAR_OPTIONS.find((a) => a.id === id)?.symbol || '♣️';

  useEffect(() => {
    if (initialFriendCode) {
      setFriendCodeInput(initialFriendCode);
    }
  }, [initialFriendCode]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      onSearchUsers(searchQuery);
    }, 180);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, activeChatFriendId]);

  useEffect(() => {
    if (!recording) {
      setRecordSeconds(0);
      return;
    }
    const id = window.setInterval(() => {
      setRecordSeconds(Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000)));
    }, 500);
    return () => clearInterval(id);
  }, [recording]);

  const copyFriendCode = async () => {
    if (!me?.friendCode) return;
    const ok = await safeCopyToClipboard(me.friendCode);
    if (ok) {
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 2200);
    } else {
      setSharedLinkFeedback(`Seu código é ${me.friendCode} (selecione para copiar).`);
      setTimeout(() => setSharedLinkFeedback(''), 3500);
    }
  };

  const shareFriendInvite = async () => {
    if (!me?.friendCode) return;
    const inviteUrl = `${window.location.origin}${window.location.pathname}?amigo=${encodeURIComponent(
      me.friendCode
    )}`;
    const shareText = `Me adicione no Truco Mestre! Meu Código de Amizade é ${me.friendCode}: ${inviteUrl}`;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'Truco Mestre — Código de Amizade',
          text: `Me adicione como amigo! Código: ${me.friendCode}`,
          url: inviteUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    const copied = await safeCopyToClipboard(shareText);
    setSharedLinkFeedback(
      copied
        ? `Convite com código ${me.friendCode} copiado para compartilhar!`
        : `Compartilhe o código ${me.friendCode} com seu amigo!`
    );
    setTimeout(() => setSharedLinkFeedback(''), 3200);
  };

  const handleSendText = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFriend || !textInput.trim()) return;
    onSendChatMessage({
      recipientId: activeFriend.socialId,
      kind: 'text',
      text: textInput.trim(),
    });
    setTextInput('');
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !activeFriend) return;
    setMediaError('');
    try {
      const dataUrl = await compressImageToDataUrl(file);
      onSendChatMessage({
        recipientId: activeFriend.socialId,
        kind: 'image',
        mediaDataUrl: dataUrl,
      });
    } catch (err: unknown) {
      setMediaError(err instanceof Error ? err.message : 'Falha ao enviar foto.');
    }
  };

  const toggleAudioRecording = async () => {
    if (!activeFriend) return;
    setMediaError('');
    if (recording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecording(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      audioChunksRef.current = [];
      recordStartRef.current = Date.now();

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) audioChunksRef.current.push(ev.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        const duration = Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000));
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = String(reader.result || '');
          if (dataUrl.startsWith('data:audio/')) {
            onSendChatMessage({
              recipientId: activeFriend.socialId,
              kind: 'audio',
              mediaDataUrl: dataUrl,
              audioDurationSec: duration,
            });
          }
        };
        reader.readAsDataURL(blob);
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch {
      setMediaError('Permita acesso ao microfone para gravar mensagens de áudio.');
      setRecording(false);
    }
  };

  // --- Full Chat View when a friend is selected ---
  if (activeFriend) {
    return (
      <div className="flex flex-col h-[calc(100dvh-140px)] min-h-[420px] rounded-2xl bg-[#181b20] border border-white/10 overflow-hidden mb-20">
        {/* Chat Header */}
        <div className="p-3 bg-black/40 border-b border-white/10 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => onSelectChatFriend(null)}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-white/5 hover:bg-white/10 flex items-center justify-center text-stone-200"
              aria-label="Voltar para amigos"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="w-10 h-10 rounded-xl bg-emerald-950 border border-white/15 flex items-center justify-center text-lg shrink-0">
              {getAvatar(activeFriend.avatarId)}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate">{activeFriend.nickname}</div>
              <div
                className={`text-[11px] font-medium ${
                  activeFriend.online ? 'text-emerald-400' : 'text-stone-400'
                }`}
              >
                {activeFriend.online ? 'Online' : 'Offline'} · {activeFriend.rankTitle}
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              onBlockUser(activeFriend.socialId);
              onSelectChatFriend(null);
            }}
            className="min-h-[40px] px-3 rounded-xl bg-rose-950/70 hover:bg-rose-900 border border-rose-500/40 text-rose-200 text-xs font-bold flex items-center gap-1.5 shrink-0"
          >
            <Ban className="w-3.5 h-3.5" />
            <span>Bloquear</span>
          </button>
        </div>

        {(socialError || mediaError) && (
          <div className="mx-3 mt-2 p-2.5 rounded-xl bg-rose-950/70 border border-rose-500/40 text-xs text-rose-200">
            {socialError || mediaError}
          </div>
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
          {messages.length === 0 ? (
            <div className="py-12 text-center text-xs text-stone-400">
              Envie texto, áudio ou foto para combinar a próxima mesa de Truco!
            </div>
          ) : (
            messages.map((m) => {
              const isMine = m.senderId === playerId;
              const isEditing = editingId === m.id;

              return (
                <div
                  key={m.id}
                  className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 border ${
                      m.deleted
                        ? 'bg-black/30 border-white/5 text-stone-500 italic'
                        : isMine
                        ? 'bg-emerald-900/50 border-emerald-500/35 text-stone-100'
                        : 'bg-black/50 border-white/10 text-stone-100'
                    }`}
                  >
                    {m.deleted ? (
                      <span className="text-xs">Mensagem apagada</span>
                    ) : isEditing ? (
                      <div className="space-y-2 min-w-[200px]">
                        <input
                          type="text"
                          value={editingText}
                          maxLength={500}
                          onChange={(e) => setEditingText(e.target.value)}
                          className="w-full h-9 px-2.5 rounded-lg bg-black/60 border border-white/20 text-xs text-white"
                        />
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="min-h-[32px] px-2.5 rounded-lg bg-white/10 text-[11px] text-stone-300"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingText.trim()) {
                                onEditChatMessage(activeFriend.socialId, m.id, editingText.trim());
                              }
                              setEditingId(null);
                            }}
                            className="min-h-[32px] px-2.5 rounded-lg bg-emerald-500 text-stone-950 text-[11px] font-bold"
                          >
                            Salvar
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        {m.kind === 'text' && (
                          <p className="text-xs sm:text-sm whitespace-pre-wrap break-words">
                            {m.text}
                          </p>
                        )}
                        {m.kind === 'image' && m.mediaDataUrl && (
                          <img
                            src={m.mediaDataUrl}
                            alt="Foto enviada no chat"
                            referrerPolicy="no-referrer"
                            className="max-h-56 rounded-xl object-cover"
                          />
                        )}
                        {m.kind === 'audio' && m.mediaDataUrl && (
                          <div className="space-y-1">
                            <audio controls src={m.mediaDataUrl} className="max-w-[220px] h-9" />
                            {m.audioDurationSec && (
                              <div className="text-[10px] text-stone-400 font-mono-tab">
                                Áudio · {m.audioDurationSec}s
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}

                    <div className="mt-1 flex items-center justify-end gap-2 text-[10px] text-stone-400">
                      {m.editedAt && !m.deleted && <span>(editada)</span>}
                      <span>
                        {new Date(m.createdAt).toLocaleTimeString('pt-BR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                      {isMine && !m.deleted && !isEditing && (
                        <>
                          {m.kind === 'text' && (
                            <button
                              type="button"
                              aria-label="Editar mensagem"
                              onClick={() => {
                                setEditingId(m.id);
                                setEditingText(m.text || '');
                              }}
                              className="p-1 text-stone-300 hover:text-amber-300"
                            >
                              <Pencil className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            aria-label="Apagar mensagem"
                            onClick={() => onDeleteChatMessage(activeFriend.socialId, m.id)}
                            className="p-1 text-stone-300 hover:text-rose-400"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSendText}
          className="p-2.5 bg-black/50 border-t border-white/10 flex items-center gap-1.5"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            onChange={handlePhotoSelect}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Enviar foto"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-white/10 hover:bg-white/15 text-stone-200 flex items-center justify-center shrink-0"
          >
            <ImagePlus className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={toggleAudioRecording}
            aria-label={recording ? 'Parar áudio' : 'Gravar áudio'}
            className={`min-h-[44px] px-3 rounded-xl flex items-center justify-center gap-1 text-xs font-bold shrink-0 ${
              recording
                ? 'bg-rose-600 text-white'
                : 'bg-white/10 hover:bg-white/15 text-stone-200'
            }`}
          >
            {recording ? (
              <>
                <Square className="w-3.5 h-3.5" />
                <span className="font-mono-tab">{recordSeconds}s</span>
              </>
            ) : (
              <Mic className="w-4 h-4" />
            )}
          </button>

          <input
            type="text"
            maxLength={500}
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder="Escreva uma mensagem..."
            className="flex-1 h-11 px-3 rounded-xl bg-black/60 border border-white/15 text-xs sm:text-sm text-white focus:outline-none focus:border-emerald-400"
          />

          <button
            type="submit"
            disabled={!textInput.trim()}
            aria-label="Enviar"
            className="min-h-[44px] min-w-[44px] rounded-xl bg-emerald-500 disabled:bg-white/10 text-stone-950 disabled:text-stone-500 flex items-center justify-center shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    );
  }

  // --- Friends, Notifications & Search View ---
  return (
    <div className="space-y-5 pb-24">
      {/* My Friend Code */}
      <section className="p-4 rounded-2xl bg-[#181b20] border border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs text-stone-400">Seu Código de Amizade</div>
          <div className="font-mono-tab text-2xl font-extrabold text-emerald-400 tracking-wider select-all">
            {me?.friendCode || 'Carregando...'}
          </div>
          <div className="text-[11px] text-stone-400 mt-0.5">
            Envie para seus amigos ou digite o código deles abaixo.
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={!me?.friendCode}
            onClick={copyFriendCode}
            className="min-h-[44px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 disabled:opacity-50 text-xs font-bold text-white flex items-center gap-1.5"
          >
            {copiedCode ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
            <span>{copiedCode ? 'Copiado!' : 'Copiar'}</span>
          </button>
          <button
            type="button"
            disabled={!me?.friendCode}
            onClick={shareFriendInvite}
            className="min-h-[44px] px-3.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-50 border border-emerald-400/35 text-xs font-bold text-emerald-300 flex items-center gap-1.5"
          >
            <Share2 className="w-4 h-4" />
            <span>Compartilhar</span>
          </button>
        </div>
      </section>

      {socialError && (
        <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/40 text-xs text-rose-200 font-medium">
          {socialError}
        </div>
      )}
      {(socialFeedback || invitedFeedback || sharedLinkFeedback) && (
        <div className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-xs text-emerald-200 font-medium">
          {socialFeedback || invitedFeedback || sharedLinkFeedback}
        </div>
      )}

      {/* Quick 1-Tap Add by Friend Code */}
      <section className="p-4 rounded-2xl bg-[#181b20] border border-emerald-500/25 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-white font-display font-bold text-sm">
            <UserPlus className="w-4 h-4 text-emerald-400" />
            <span>Adicionar por Código</span>
          </div>
          <span className="text-[11px] text-stone-400">Ex: TR4766</span>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onAddFriendByCode(friendCodeInput);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={friendCodeInput}
            onChange={(e) => setFriendCodeInput(e.target.value.toUpperCase())}
            placeholder="Digite o código TR do amigo..."
            maxLength={12}
            className="flex-1 h-11 px-3.5 rounded-xl bg-black/55 border border-white/15 font-mono-tab text-sm font-bold tracking-wider text-white uppercase placeholder:normal-case placeholder:font-sans placeholder:tracking-normal placeholder:font-normal focus:outline-none focus:border-emerald-400"
          />
          <button
            type="submit"
            disabled={!friendCodeInput.trim()}
            className="min-h-[44px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-white/10 disabled:text-stone-500 text-stone-950 font-extrabold text-xs shrink-0"
          >
            Adicionar
          </button>
        </form>
      </section>

      {/* Notifications & Pending Friend Requests */}
      {(incomingRequests.length > 0 || notifications.length > 0) && (
        <section className="p-4 rounded-2xl bg-[#181b20] border border-amber-400/35 space-y-2.5">
          <div className="flex items-center gap-2 text-amber-400 font-display font-bold text-sm">
            <Bell className="w-4 h-4" />
            <span>Notificações e Pedidos de Amizade</span>
          </div>

          {incomingRequests.map((req) => (
            <div
              key={req.requestId}
              className="p-3 rounded-xl bg-black/45 border border-white/10 flex items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="text-xs font-bold text-white truncate">
                  {getAvatar(req.fromAvatar)} {req.fromName} ({req.fromCode})
                </div>
                <div className="text-[11px] text-stone-400">Quer adicionar você como amigo</div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onRespondFriendRequest(req.requestId, true)}
                  className="min-h-[40px] px-3 rounded-xl bg-emerald-500 text-stone-950 text-xs font-bold"
                >
                  Aceitar
                </button>
                <button
                  type="button"
                  onClick={() => onRespondFriendRequest(req.requestId, false)}
                  className="min-h-[40px] px-3 rounded-xl bg-rose-900/70 text-rose-100 text-xs font-bold"
                >
                  Recusar
                </button>
              </div>
            </div>
          ))}

          {notifications
            .filter((n) => n.kind !== 'request_received')
            .map((n) => (
              <div
                key={n.id}
                className="p-3 rounded-xl bg-emerald-950/40 border border-emerald-500/35 flex items-center justify-between gap-2"
              >
                <div className="text-xs text-emerald-100 min-w-0">
                  <span className="mr-1.5">{getAvatar(n.fromAvatar)}</span>
                  <strong>{n.message}</strong>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {n.kind === 'room_invite' && n.roomCode && (
                    <button
                      type="button"
                      onClick={() => {
                        onJoinInvitedRoom(n.roomCode!);
                        onDismissNotification(n.id);
                      }}
                      className="min-h-[38px] px-3 rounded-lg bg-amber-500 text-stone-950 text-xs font-bold"
                    >
                      Entrar na Sala
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDismissNotification(n.id)}
                    aria-label="Fechar notificação"
                    className="min-h-[38px] min-w-[38px] rounded-lg bg-white/10 text-stone-300 flex items-center justify-center"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
        </section>
      )}

      {/* Search Players Directory */}
      <section className="p-4 rounded-2xl bg-[#181b20] border border-white/10 space-y-3">
        <div className="flex items-center gap-2 text-white font-display font-bold text-sm">
          <Search className="w-4 h-4 text-emerald-400" />
          <span>Buscar Jogadores</span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSearchUsers(searchQuery);
          }}
          className="flex items-center gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-stone-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar por apelido ou código (TR...)"
              className="w-full h-11 pl-9 pr-3 rounded-xl bg-black/50 border border-white/15 text-xs text-white focus:outline-none focus:border-emerald-400"
            />
          </div>
          <button
            type="submit"
            className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-white font-bold text-xs"
          >
            Buscar
          </button>
        </form>

        <div className="space-y-2 max-h-56 overflow-y-auto">
          {searchResults.length === 0 ? (
            <div className="text-xs text-stone-400 py-2">
              {searchQuery.trim()
                ? 'Nenhum jogador encontrado para esta busca. Use "Adicionar por Código" acima com o código exato do seu amigo!'
                : 'Outros jogadores aparecerão aqui assim que entrarem no aplicativo.'}
            </div>
          ) : (
            searchResults.map((u) => {
              const alreadyFriend = friends.some((f) => f.socialId === u.socialId);
              const pendingOut = outgoingRequests.some((r) => r.toId === u.socialId);
              return (
                <div
                  key={u.socialId}
                  className="p-2.5 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">
                      {getAvatar(u.avatarId)} {u.nickname}{' '}
                      <span className="font-mono-tab text-stone-400">({u.friendCode})</span>
                    </div>
                    <div className="text-[11px] text-stone-400">
                      {u.online ? 'Online' : 'Offline'} · {u.rankTitle}
                    </div>
                  </div>
                  {alreadyFriend ? (
                    <span className="text-[11px] font-bold text-emerald-400 px-2">Amigo</span>
                  ) : pendingOut ? (
                    <span className="text-[11px] font-semibold text-amber-300 px-2">
                      Convite enviado
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onSendFriendRequest(u.socialId)}
                      className="min-h-[38px] px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-300 text-xs font-bold shrink-0"
                    >
                      + Adicionar
                    </button>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* Friends List */}
      <section className="p-4 rounded-2xl bg-[#181b20] border border-white/10 space-y-3">
        <div className="flex items-center gap-2 text-white font-display font-bold text-sm">
          <Users className="w-4 h-4 text-emerald-400" />
          <span>Meus Amigos ({friends.length})</span>
        </div>

        {friends.length === 0 ? (
          <p className="text-xs text-stone-400">
            Você ainda não tem amigos adicionados. Busque pelo apelido ou código acima!
          </p>
        ) : (
          <div className="space-y-2">
            {friends.map((f) => (
              <div
                key={f.socialId}
                className="p-3 rounded-xl bg-black/45 border border-white/10 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-10 h-10 rounded-xl bg-black/50 border border-white/10 flex items-center justify-center text-lg shrink-0">
                    {getAvatar(f.avatarId)}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{f.nickname}</div>
                    <div className="text-[11px] text-stone-400">
                      <span className={f.online ? 'text-emerald-400' : 'text-stone-500'}>
                        {f.online ? 'Online' : 'Offline'}
                      </span>{' '}
                      · {f.rankTitle}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {currentLobbyCode && (
                    <button
                      type="button"
                      onClick={() => {
                        onInviteFriendToRoom(f.socialId, currentLobbyCode);
                        setInvitedFeedback(`Convite enviado para ${f.nickname}!`);
                        setTimeout(() => setInvitedFeedback(''), 2500);
                      }}
                      className="min-h-[40px] px-2.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 text-xs font-bold"
                    >
                      Convidar
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onSelectChatFriend(f.socialId)}
                    className="min-h-[40px] px-3 rounded-xl bg-emerald-500 text-stone-950 text-xs font-bold flex items-center gap-1"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Conversar</span>
                  </button>
                  <button
                    type="button"
                    aria-label={`Bloquear ${f.nickname}`}
                    onClick={() => onBlockUser(f.socialId)}
                    className="min-h-[40px] min-w-[40px] rounded-xl bg-white/5 hover:bg-rose-900/60 text-stone-400 hover:text-rose-200 flex items-center justify-center"
                  >
                    <Ban className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Blocked Users */}
      {blockedUsers.length > 0 && (
        <section className="p-4 rounded-2xl bg-[#181b20] border border-white/10 space-y-2.5">
          <div className="flex items-center gap-2 text-stone-300 font-display font-bold text-xs uppercase">
            <ShieldOff className="w-4 h-4 text-rose-400" />
            <span>Usuários Bloqueados ({blockedUsers.length})</span>
          </div>
          <div className="space-y-1.5">
            {blockedUsers.map((b) => (
              <div
                key={b.socialId}
                className="p-2.5 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between gap-2"
              >
                <span className="text-xs text-stone-300 truncate">
                  {getAvatar(b.avatarId)} {b.nickname} ({b.friendCode})
                </span>
                <button
                  type="button"
                  onClick={() => onUnblockUser(b.socialId)}
                  className="min-h-[36px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white"
                >
                  Desbloquear
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
