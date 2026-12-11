import React, { useEffect, useState } from 'react';
import {
  Award,
  BatteryCharging,
  Check,
  Coins,
  Copy,
  Download,
  History,
  Lock,
  LogOut,
  RefreshCw,
  RotateCcw,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
  Volume2,
  X,
  Zap,
} from 'lucide-react';
import {
  AnimSpeed,
  CardBackId,
  Modality,
  PlayerSettings,
  SoundPackId,
  StorePackageId,
  StorePixRequestItem,
  TableThemeId,
  UserProfileState,
} from '../types/truco.ts';
import {
  ACHIEVEMENTS,
  AVATAR_OPTIONS,
  CARD_BACKS,
  getRankForXp,
  isCreatorEmail,
  isProAccount,
  STORE_PIX_PACKAGES,
  TABLE_THEMES,
} from '../engine/progression.ts';
import {
  creatorApproveProUser,
  creatorApproveStoreRequest,
  creatorListProRequests,
  creatorListStoreRequests,
  ProPendingRequestItem,
} from '../services/accountService.ts';
import { CreatorBadge, ProBadge } from './CreatorBadge.tsx';
import { PWAInstallBannerCard } from './PWAInstallPrompt.tsx';
import { SeasonPassCard } from './SeasonPassCard.tsx';

// --- Auth Modal ---
interface AuthModalProps {
  open: boolean;
  profile: UserProfileState;
  onClose: () => void;
  onLoginEmail: (email: string, password: string, importGuest: boolean) => Promise<string | void>;
  onRegisterEmail: (
    email: string,
    password: string,
    nickname: string,
    importGuest: boolean
  ) => Promise<string | void>;
  onLoginGoogle: (importGuest: boolean) => Promise<string | void>;
  onRecoverPassword: (email: string) => Promise<{ message: string; previewResetCode?: string }>;
  onResetServerPassword: (email: string, code: string, newPassword: string) => Promise<void>;
  onLogout: () => Promise<void>;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  open,
  profile,
  onClose,
  onLoginEmail,
  onRegisterEmail,
  onLoginGoogle,
  onRecoverPassword,
  onResetServerPassword,
  onLogout,
}) => {
  const [tab, setTab] = useState<'login' | 'register' | 'recover'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nickname, setNickname] = useState(profile.settings.nickname || '');
  const [importGuest, setImportGuest] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [resetCodeInput, setResetCodeInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [hasServerResetCode, setHasServerResetCode] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    setInfo('');
    setHasServerResetCode(false);
    if (!nickname.trim() && profile.settings.nickname) {
      setNickname(profile.settings.nickname);
    }
  }, [open, profile.settings.nickname]);

  if (!open) return null;

  const hasGuestProgress =
    profile.isGuest &&
    (profile.xp > 0 ||
      profile.stats.geral.gamesPlayed > 0 ||
      profile.coins !== 100 ||
      (profile.dailyCheckInStreak || 0) > 0 ||
      (profile.shareRewardsClaimed || 0) > 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');

    const cleanEmail = email.trim();
    const cleanNickname = nickname.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Digite um endereço de e-mail válido.');
      return;
    }
    if (tab === 'register' && cleanNickname.length < 2) {
      setError('O apelido na mesa precisa ter pelo menos 2 caracteres.');
      return;
    }
    if (tab !== 'recover' && password.length < 6) {
      setError('A senha precisa ter pelo menos 6 caracteres.');
      return;
    }
    if (tab === 'recover' && hasServerResetCode && newPasswordInput.length < 6) {
      setError('A nova senha precisa ter pelo menos 6 caracteres.');
      return;
    }

    setLoading(true);
    try {
      if (tab === 'login') {
        const msg = await onLoginEmail(cleanEmail, password, importGuest);
        if (msg) setInfo(msg);
        else onClose();
      } else if (tab === 'register') {
        const msg = await onRegisterEmail(cleanEmail, password, cleanNickname, importGuest);
        if (msg) setInfo(msg);
        else onClose();
      } else {
        if (!hasServerResetCode) {
          const res = await onRecoverPassword(cleanEmail);
          setInfo(res.message);
          if (res.previewResetCode) {
            setHasServerResetCode(true);
            setResetCodeInput(res.previewResetCode);
          }
        } else {
          await onResetServerPassword(cleanEmail, resetCodeInput, newPasswordInput);
          setInfo('Senha redefinida! Faça login com a nova senha.');
          setHasServerResetCode(false);
          setTab('login');
        }
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Erro de autenticação.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-3xl bg-[#181b20] border border-white/15 p-5 shadow-2xl max-h-[90dvh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <h2 className="font-display text-lg font-extrabold text-white">
            {profile.isGuest ? 'Conta Truco Mestre' : 'Conta Conectada'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-stone-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!profile.isGuest ? (
          <div className="mt-4 space-y-4">
            {info && (
              <div className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-xs text-emerald-200">
                {info}
              </div>
            )}
            <div className="p-4 rounded-2xl bg-emerald-950/40 border border-emerald-500/30">
              <div className="flex items-center gap-2 text-emerald-300 font-semibold text-sm">
                <UserCheck className="w-4 h-4" />
                <span>Sincronização ativa</span>
              </div>
              <div className="text-xs text-stone-300 mt-1 break-all">{profile.email}</div>
            </div>
            <button
              type="button"
              onClick={async () => {
                await onLogout();
                onClose();
              }}
              className="min-h-[48px] w-full rounded-xl bg-rose-900/60 hover:bg-rose-800 border border-rose-500/40 text-rose-100 font-bold text-sm flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              <span>Sair da Conta</span>
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-black/40">
              <button
                type="button"
                onClick={() => {
                  setTab('login');
                  setError('');
                  setInfo('');
                }}
                className={`min-h-[40px] rounded-lg text-xs font-bold ${
                  tab === 'login' ? 'bg-emerald-500 text-stone-950' : 'text-stone-300'
                }`}
              >
                Entrar
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('register');
                  setError('');
                  setInfo('');
                }}
                className={`min-h-[40px] rounded-lg text-xs font-bold ${
                  tab === 'register' ? 'bg-emerald-500 text-stone-950' : 'text-stone-300'
                }`}
              >
                Cadastrar
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('recover');
                  setError('');
                  setInfo('');
                }}
                className={`min-h-[40px] rounded-lg text-xs font-bold ${
                  tab === 'recover' ? 'bg-emerald-500 text-stone-950' : 'text-stone-300'
                }`}
              >
                Recuperar
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-950/70 border border-rose-500/40 text-xs text-rose-200">
                {error}
              </div>
            )}
            {info && (
              <div className="p-3 rounded-xl bg-emerald-950/70 border border-emerald-500/40 text-xs text-emerald-200">
                {info}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3">
              {tab === 'register' && (
                <div>
                  <label className="block text-xs text-stone-400 mb-1">Apelido na mesa</label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={24}
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="Ex: Rei do Zap"
                    className="w-full h-11 px-3 rounded-xl bg-black/50 border border-white/15 text-sm text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs text-stone-400 mb-1">E-mail</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="voce@exemplo.com"
                  className="w-full h-11 px-3 rounded-xl bg-black/50 border border-white/15 text-sm text-white focus:outline-none focus:border-emerald-400"
                />
              </div>

              {tab !== 'recover' && (
                <div>
                  <label className="block text-xs text-stone-400 mb-1">Senha</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Mínimo 6 caracteres"
                    className="w-full h-11 px-3 rounded-xl bg-black/50 border border-white/15 text-sm text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>
              )}

              {tab === 'recover' && hasServerResetCode && (
                <>
                  <div>
                    <label className="block text-xs text-stone-400 mb-1">Código de recuperação</label>
                    <input
                      type="text"
                      required
                      value={resetCodeInput}
                      onChange={(e) => setResetCodeInput(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl bg-black/50 border border-white/15 text-sm text-white font-mono-tab"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-stone-400 mb-1">Nova senha</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newPasswordInput}
                      onChange={(e) => setNewPasswordInput(e.target.value)}
                      className="w-full h-11 px-3 rounded-xl bg-black/50 border border-white/15 text-sm text-white"
                    />
                  </div>
                </>
              )}

              {hasGuestProgress && tab !== 'recover' && (
                <label className="flex items-center gap-2 text-xs text-stone-300 cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={importGuest}
                    onChange={(e) => setImportGuest(e.target.checked)}
                    className="w-4 h-4 accent-emerald-500"
                  />
                  <span>Importar estatísticas e XP desta sessão</span>
                </label>
              )}

              <button
                type="submit"
                disabled={loading}
                className="min-h-[48px] w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-display font-extrabold text-sm disabled:opacity-50"
              >
                {loading
                  ? 'Processando...'
                  : tab === 'login'
                  ? 'Entrar com E-mail'
                  : tab === 'register'
                  ? 'Criar Conta e Salvar'
                  : hasServerResetCode
                  ? 'Redefinir Senha'
                  : 'Enviar Recuperação'}
              </button>
            </form>

            <div className="relative py-1 flex items-center justify-center">
              <div className="border-t border-white/10 w-full" />
              <span className="px-3 text-[11px] text-stone-500 bg-[#181b20]">ou</span>
              <div className="border-t border-white/10 w-full" />
            </div>

            <button
              type="button"
              disabled={loading}
              onClick={async () => {
                setError('');
                setLoading(true);
                try {
                  await onLoginGoogle(importGuest);
                  onClose();
                } catch (err: unknown) {
                  setError(err instanceof Error ? err.message : 'Erro no login Google.');
                } finally {
                  setLoading(false);
                }
              }}
              className="min-h-[46px] w-full rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-semibold text-sm"
            >
              Continuar com Google
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

// --- Rules Modal ---
export const RulesModal: React.FC<{ open: boolean; onClose: () => void }> = ({ open, onClose }) => {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-3xl bg-[#181b20] border border-white/15 p-5 shadow-2xl max-h-[85dvh] overflow-y-auto">
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <h2 className="font-display text-lg font-extrabold text-white">Regras do Truco</h2>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] min-w-[44px] flex items-center justify-center text-stone-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs sm:text-sm text-stone-300 leading-relaxed">
          <section className="p-3.5 rounded-2xl bg-black/35 border border-white/10">
            <h3 className="font-display font-bold text-emerald-400 text-sm mb-1">
              Truco Paulista (Manilha Móvel)
            </h3>
            <p>
              Vira uma carta na mesa; a <strong>manilha</strong> é a carta imediatamente seguinte na
              sequência <code className="text-amber-300">4, 5, 6, 7, Q, J, K, A, 2, 3</code>.
              Desempate das manilhas: <strong>Paus (Zap) &gt; Copas &gt; Espadas &gt; Ouros</strong>.
            </p>
            <p className="mt-1.5 text-stone-400">
              Pontuação: Mão vale <strong>1 tento</strong> → 3 (Truco) → 6 → 9 → 12. Mão de 11 vale
              3 tentos se jogar, 1 se correr.
            </p>
          </section>

          <section className="p-3.5 rounded-2xl bg-black/35 border border-white/10">
            <h3 className="font-display font-bold text-amber-400 text-sm mb-1">
              Truco Mineiro (Manilhas Fixas)
            </h3>
            <p>
              Não possui vira. Manilhas fixas na ordem:{' '}
              <strong>4♣ (Zap) &gt; 7♥ (Copas) &gt; A♠ (Espadilha) &gt; 7♦ (Ouros)</strong>.
            </p>
            <p className="mt-1.5 text-stone-400">
              Pontuação: Mão começa valendo <strong>1 ponto</strong> → 3 (Truco) → 6 (Seis) → 9
              (Nove) → 12 (Doze). Mão de 11 vale 3 pontos se jogar, 1 se correr.
            </p>
          </section>

          <section className="p-3.5 rounded-2xl bg-black/35 border border-white/10">
            <h3 className="font-display font-bold text-white text-sm mb-1">
              Cangada, Carta Coberta e Mão de Ferro
            </h3>
            <ul className="list-disc pl-4 space-y-1 text-stone-300">
              <li>
                <strong>Cangada (Empate):</strong> Empatou na 1ª vaza, quem vencer a 2ª leva a mão.
                Empatou na 2ª ou 3ª, vence quem ganhou a 1ª.
              </li>
              <li>
                <strong>Carta Coberta:</strong> Liberada a partir da 2ª vaza para blefar ou esconder jogo.
              </li>
              <li>
                <strong>Mão de Ferro:</strong> Em 11x11 (Paulista e Mineiro), todos jogam no escuro
                valendo 3 pontos!
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
};

// --- Stats Tab ---
interface StatsTabProps {
  profile: UserProfileState;
  onResetStats: () => void;
  onOpenProModal?: () => void;
}

export const StatsTab: React.FC<StatsTabProps> = ({ profile, onResetStats, onOpenProModal }) => {
  const [subTab, setSubTab] = useState<'geral' | Modality>('geral');
  const [confirmReset, setConfirmReset] = useState(false);
  const [shareMsg, setShareMsg] = useState('');
  const [showAllHistory, setShowAllHistory] = useState(false);

  const isPro = isProAccount(profile);
  const isCreator = !profile.isGuest && isCreatorEmail(profile.email);
  const m = profile.stats[subTab];
  const winRate = m.gamesPlayed > 0 ? Math.round((m.wins / m.gamesPlayed) * 100) : 0;
  const rank = getRankForXp(profile.xp);
  const displayedRank = profile.activeExclusiveRank || rank.current.title;

  const proStats = profile.proStats || {
    matches2v2: 0,
    wins2v2: 0,
    bluffsAttempted: 0,
    bluffsWon: 0,
    partnerCounts: {},
  };
  const winRate2v2 =
    proStats.matches2v2 > 0 ? Math.round((proStats.wins2v2 / proStats.matches2v2) * 100) : 0;
  const bluffRate =
    proStats.bluffsAttempted > 0
      ? Math.round((proStats.bluffsWon / proStats.bluffsAttempted) * 100)
      : 0;
  const topPartners = Object.values(proStats.partnerCounts || {})
    .sort((a, b) => b.wins - a.wins || b.games - a.games)
    .slice(0, 3);

  const fullHistory = profile.matchHistory || [];
  const visibleHistory = isPro
    ? showAllHistory
      ? fullHistory.slice(0, 50)
      : fullHistory.slice(0, 8)
    : fullHistory.slice(0, 5);

  const proWhatsappText = encodeURIComponent(
    `⚡ *CARTÃO OFICIAL TRUCO MESTRE ${isCreator ? 'CRIADOR' : 'PRO'}*\n` +
      `👤 ${profile.settings.nickname}\n` +
      `🏅 Patente: ${displayedRank} (${profile.xp} XP)\n` +
      `🃏 Partidas: ${m.gamesPlayed} | Vitórias: ${m.wins} (${winRate}%)\n` +
      `🤝 Duplas 2v2: ${proStats.wins2v2}/${proStats.matches2v2} (${winRate2v2}%)\n` +
      `🎭 Blefes: ${proStats.bluffsWon}/${proStats.bluffsAttempted} (${bluffRate}%)\n` +
      `🧹 Lavadas 12x0: ${m.shutouts} | ♣️ Zaps na Cara: ${m.zapsNaCara}\n` +
      `Desafie-me: ${window.location.origin}`
  );
  const proWhatsappHref = `https://wa.me/?text=${proWhatsappText}`;

  const shareStats = async () => {
    const text = `🃏 Meu Cartão no Truco Mestre\nPatente: ${displayedRank} (${profile.xp} XP)\nPartidas: ${m.gamesPlayed} · Vitórias: ${m.wins} (${winRate}%)\nLavadas 12x0: ${m.shutouts} · Trucos vencidos: ${m.trucosWon}\nJogue agora: ${window.location.origin}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Truco Mestre — Estatísticas', text });
        return;
      } catch {
        // Fallback
      }
    }
    await navigator.clipboard?.writeText(text);
    setShareMsg('Cartão copiado!');
    setTimeout(() => setShareMsg(''), 2000);
  };

  const handleDownloadProCardPng = () => {
    if (!isPro) {
      onOpenProModal?.();
      return;
    }
    const canvas = document.createElement('canvas');
    canvas.width = 760;
    canvas.height = 440;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 760, 440);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.55, '#14181f');
    grad.addColorStop(1, '#2d2007');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 760, 440);

    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 4;
    ctx.strokeRect(16, 16, 728, 408);

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(isCreator ? '👑 TRUCO MESTRE · CRIADOR PRO' : '⚡ TRUCO MESTRE · JOGADOR PRO', 42, 62);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 36px sans-serif';
    ctx.fillText(profile.settings.nickname, 42, 114);

    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(`${displayedRank} · ${profile.xp} XP`, 42, 150);

    const boxes = [
      { label: 'PARTIDAS', val: String(m.gamesPlayed) },
      { label: 'VITÓRIAS', val: `${m.wins} (${winRate}%)` },
      { label: '2v2 DUPLAS', val: `${proStats.wins2v2}/${proStats.matches2v2}` },
      { label: 'BLEFES', val: `${proStats.bluffsWon}/${proStats.bluffsAttempted}` },
      { label: 'LAVADAS 12x0', val: String(m.shutouts) },
      { label: 'ZAP NA CARA', val: String(m.zapsNaCara) },
    ];
    boxes.forEach((b, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const x = 42 + col * 232;
      const y = 182 + row * 102;
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(x, y, 212, 84);
      ctx.strokeStyle = 'rgba(251,191,36,0.35)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x, y, 212, 84);
      ctx.fillStyle = '#a8a29e';
      ctx.font = 'bold 13px sans-serif';
      ctx.fillText(b.label, x + 16, y + 28);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px monospace';
      ctx.fillText(b.val, x + 16, y + 64);
    });

    ctx.fillStyle = '#a8a29e';
    ctx.font = '15px sans-serif';
    ctx.fillText(`Jogue Truco Paulista e Mineiro: ${window.location.origin}`, 42, 404);

    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `cartao-truco-pro-${profile.settings.nickname.toLowerCase().replace(/\s+/g, '-')}.png`;
    a.click();
    setShareMsg('Imagem PNG salva!');
    setTimeout(() => setShareMsg(''), 2500);
  };

  return (
    <div className="space-y-4 pb-24">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-xl font-extrabold text-white">Estatísticas</h2>
        <button
          type="button"
          onClick={shareStats}
          className="min-h-[40px] px-3 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-bold flex items-center gap-1.5"
        >
          <Share2 className="w-4 h-4" />
          <span>{shareMsg || 'Compartilhar Cartão'}</span>
        </button>
      </div>

      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#181b20] border border-white/10">
        {(['geral', 'paulista', 'mineiro'] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubTab(key)}
            className={`min-h-[40px] rounded-lg text-xs font-bold capitalize ${
              subTab === key ? 'bg-emerald-500 text-stone-950' : 'text-stone-300'
            }`}
          >
            {key}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {[
          { label: 'Partidas', value: m.gamesPlayed },
          { label: 'Vitórias', value: m.wins },
          { label: 'Derrotas', value: m.losses },
          { label: 'Taxa de Vitória', value: `${winRate}%` },
          { label: 'Sequência Atual', value: m.currentStreak },
          { label: 'Melhor Sequência', value: m.bestStreak },
          { label: 'Lavadas 12 x 0', value: m.shutouts },
          { label: 'Trucos Vencidos', value: m.trucosWon },
          { label: 'Blefe / Zap na Cara', value: `${m.bluffsWon} / ${m.zapsNaCara}` },
        ].map((item) => (
          <div
            key={item.label}
            className="p-3.5 rounded-2xl bg-[#181b20] border border-white/10"
          >
            <div className="text-xs text-stone-400">{item.label}</div>
            <div className="font-mono-tab text-2xl font-extrabold text-white mt-1">
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {/* PRO Detailed 2v2 & Bluff Stats */}
      <section className="p-4 rounded-2xl bg-[#181b20] border border-amber-400/30 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <Users className="w-4 h-4 text-amber-400" />
            <span>Desempenho em Dupla (2v2) & Blefes</span>
          </div>
          <ProBadge />
        </div>

        {isPro ? (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              <div className="p-2.5 rounded-xl bg-black/40 border border-white/10">
                <div className="text-[11px] text-stone-400">Partidas 2v2</div>
                <div className="font-mono-tab text-lg font-extrabold text-white">
                  {proStats.wins2v2}/{proStats.matches2v2} ({winRate2v2}%)
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-black/40 border border-white/10">
                <div className="text-[11px] text-stone-400">Taxa de Blefe</div>
                <div className="font-mono-tab text-lg font-extrabold text-amber-300">
                  {proStats.bluffsWon}/{proStats.bluffsAttempted} ({bluffRate}%)
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-black/40 border border-white/10 col-span-2 sm:col-span-1">
                <div className="text-[11px] text-stone-400">Dupla Favorita</div>
                <div className="text-xs font-bold text-emerald-300 mt-1 truncate">
                  {topPartners[0]
                    ? `${topPartners[0].name} (${topPartners[0].wins}V)`
                    : 'Jogue 2v2'}
                </div>
              </div>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenProModal}
            className="w-full p-3 rounded-xl bg-black/40 hover:bg-black/55 border border-amber-400/25 flex items-center justify-between gap-2 text-left"
          >
            <div className="text-xs text-stone-300">
              Desbloqueie estatísticas avançadas de <strong>2v2</strong>, parceiros e{' '}
              <strong>blefes aprovados</strong> com o Truco PRO.
            </div>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400 text-stone-950 text-[11px] font-extrabold shrink-0">
              <Lock className="w-3 h-3" />
              <span>PRO</span>
            </span>
          </button>
        )}
      </section>

      {/* Stylized PRO Card for WhatsApp */}
      <section className="p-4 rounded-2xl bg-gradient-to-br from-[#181b20] via-[#1b1f27] to-[#261f10] border border-amber-400/40 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-amber-300">
            <Zap className="w-4 h-4" />
            <span>Cartão Estilizado para WhatsApp</span>
          </div>
          <ProBadge />
        </div>

        <div className="p-3.5 rounded-xl bg-black/50 border border-amber-400/30 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <div className="font-display text-base font-extrabold text-white truncate">
              {profile.settings.nickname}
            </div>
            {isCreator ? <CreatorBadge fullLabel /> : <ProBadge compact />}
          </div>
          <div className="text-xs text-emerald-300 font-semibold">
            {displayedRank} · {profile.xp} XP
          </div>
          <div className="grid grid-cols-3 gap-2 pt-1 text-center">
            <div className="p-1.5 rounded-lg bg-white/5">
              <div className="text-[10px] text-stone-400">Vitórias</div>
              <div className="font-mono-tab text-xs font-bold text-white">{winRate}%</div>
            </div>
            <div className="p-1.5 rounded-lg bg-white/5">
              <div className="text-[10px] text-stone-400">2v2</div>
              <div className="font-mono-tab text-xs font-bold text-white">{winRate2v2}%</div>
            </div>
            <div className="p-1.5 rounded-lg bg-white/5">
              <div className="text-[10px] text-stone-400">Blefe</div>
              <div className="font-mono-tab text-xs font-bold text-amber-300">{bluffRate}%</div>
            </div>
          </div>
        </div>

        {isPro ? (
          <div className="grid grid-cols-2 gap-2">
            <a
              href={proWhatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[42px] rounded-xl bg-[#25D366]/20 hover:bg-[#25D366]/30 border border-[#25D366]/50 text-[#4ade80] text-xs font-bold flex items-center justify-center gap-1.5"
            >
              <Share2 className="w-4 h-4" />
              <span>Enviar no WhatsApp</span>
            </a>
            <button
              type="button"
              onClick={handleDownloadProCardPng}
              className="min-h-[42px] rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-extrabold flex items-center justify-center gap-1.5"
            >
              <Download className="w-4 h-4" />
              <span>Baixar Imagem</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={onOpenProModal}
            className="min-h-[42px] w-full rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Liberar Cartão Estilizado no PRO (R$ 14,90)</span>
          </button>
        )}
      </section>

      {/* Extended Match History (up to 50 for PRO, 5 preview for free) */}
      <section className="p-4 rounded-2xl bg-[#181b20] border border-white/10 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-bold text-white">
            <History className="w-4 h-4 text-emerald-400" />
            <span>
              Histórico de Partidas ({isPro ? `${fullHistory.length}/50` : `${Math.min(5, fullHistory.length)}`})
            </span>
          </div>
          {isPro && fullHistory.length > 8 && (
            <button
              type="button"
              onClick={() => setShowAllHistory((v) => !v)}
              className="text-xs font-bold text-amber-300 hover:underline"
            >
              {showAllHistory ? 'Mostrar menos' : `Ver todas (${fullHistory.length})`}
            </button>
          )}
        </div>

        {visibleHistory.length === 0 ? (
          <p className="text-xs text-stone-400">
            Conclua partidas para registrar seu histórico detalhado aqui.
          </p>
        ) : (
          <div className="space-y-1.5 max-h-72 overflow-y-auto pr-1">
            {visibleHistory.map((item) => (
              <div
                key={item.id}
                className="p-2.5 rounded-xl bg-black/40 border border-white/10 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white flex items-center gap-1.5">
                    <span className={item.won ? 'text-emerald-400' : 'text-rose-400'}>
                      {item.won ? 'Vitória' : 'Derrota'}
                    </span>
                    <span className="text-stone-400">·</span>
                    <span>
                      {item.modality === 'paulista' ? 'Paulista' : 'Mineiro'} ({item.format})
                    </span>
                    {item.isShutout && (
                      <span className="text-[10px] text-amber-300 font-bold">12×0</span>
                    )}
                  </div>
                  <div className="text-[11px] text-stone-400 truncate">
                    {new Date(item.endedAt).toLocaleDateString('pt-BR')}
                    {item.partnerName ? ` · Dupla: ${item.partnerName}` : ''}
                    {item.trucosWon > 0 ? ` · ${item.trucosWon} trucos` : ''}
                  </div>
                </div>
                <div className="font-mono-tab text-sm font-extrabold text-stone-100 shrink-0">
                  {item.scores[0]} × {item.scores[1]}
                </div>
              </div>
            ))}
          </div>
        )}

        {!isPro && (
          <button
            type="button"
            onClick={onOpenProModal}
            className="min-h-[40px] w-full rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 text-xs font-bold flex items-center justify-center gap-1.5"
          >
            <Zap className="w-3.5 h-3.5" />
            <span>Desbloquear Histórico Estendido (até 50 partidas)</span>
          </button>
        )}
      </section>

      <div className="pt-2">
        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="min-h-[44px] px-4 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-stone-300 flex items-center gap-2"
          >
            <Trash2 className="w-4 h-4 text-rose-400" />
            <span>Zerar Estatísticas</span>
          </button>
        ) : (
          <div className="p-3.5 rounded-2xl bg-rose-950/50 border border-rose-500/40 flex items-center justify-between gap-2">
            <span className="text-xs text-rose-200">Confirmar exclusão dos números?</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[40px] px-3 rounded-lg bg-white/10 text-xs text-white"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetStats();
                  setConfirmReset(false);
                }}
                className="min-h-[40px] px-3 rounded-lg bg-rose-600 text-xs font-bold text-white"
              >
                Confirmar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

// --- Missions, Achievements & Themes Tab ---
interface MissionsTabProps {
  profile: UserProfileState;
  onClaimMission: (missionId: string) => void;
  onSelectTheme: (theme: TableThemeId) => void;
  onSelectCardBack: (back: CardBackId) => void;
  onOpenProModal?: () => void;
  onClaimSeasonTier?: (tier: number, track: 'free' | 'vip') => void;
  onBuyVipPass?: () => void;
}

export const MissionsTab: React.FC<MissionsTabProps> = ({
  profile,
  onClaimMission,
  onSelectTheme,
  onSelectCardBack,
  onOpenProModal,
  onClaimSeasonTier,
  onBuyVipPass,
}) => {
  return (
    <div className="space-y-6 pb-24">
      {/* Season Pass Track */}
      {onClaimSeasonTier && onBuyVipPass && (
        <SeasonPassCard
          profile={profile}
          onClaimTier={onClaimSeasonTier}
          onBuyVipPass={onBuyVipPass}
          onOpenProModal={onOpenProModal}
        />
      )}

      {/* Daily Missions */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-extrabold text-white">Missões Diárias</h2>
          <span className="text-xs text-stone-400 font-mono-tab">{profile.missionsDate}</span>
        </div>
        <div className="space-y-2">
          {profile.missions.map((m) => {
            const done = m.progress >= m.target;
            const pct = Math.min(100, Math.round((m.progress / m.target) * 100));
            return (
              <div
                key={m.id}
                className="p-3.5 rounded-2xl bg-[#181b20] border border-white/10 flex items-center justify-between gap-3"
              >
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-semibold text-white">{m.title}</div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="flex-1 h-2 rounded-full bg-black/50 overflow-hidden">
                      <div
                        className="h-full bg-emerald-500 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <span className="font-mono-tab text-xs text-stone-300">
                      {Math.min(m.progress, m.target)}/{m.target}
                    </span>
                  </div>
                </div>
                {m.claimed ? (
                  <span className="text-xs font-bold text-emerald-400 flex items-center gap-1 shrink-0">
                    <Check className="w-4 h-4" /> Resgatado
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={!done}
                    onClick={() => onClaimMission(m.id)}
                    className="min-h-[40px] px-3 rounded-xl bg-amber-500 disabled:bg-white/10 text-stone-950 disabled:text-stone-400 text-xs font-bold shrink-0"
                  >
                    +{m.xpReward} XP
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Unlockable Table Themes & Card Backs */}
      <section className="space-y-3">
        <h3 className="font-display text-lg font-extrabold text-white">Mesas e Baralhos</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {TABLE_THEMES.filter(
            (t) => !t.creatorOnly || (!profile.isGuest && isCreatorEmail(profile.email))
          ).map((t) => {
            const unlocked = profile.unlockedThemes.includes(t.id);
            const active = profile.settings.tableTheme === t.id;
            const clickableLockedPro = !unlocked && Boolean(t.proOnly) && Boolean(onOpenProModal);
            return (
              <button
                key={t.id}
                type="button"
                disabled={!unlocked && !clickableLockedPro}
                onClick={() => {
                  if (unlocked) onSelectTheme(t.id);
                  else if (clickableLockedPro) onOpenProModal?.();
                }}
                className={`p-3 rounded-2xl border text-left transition ${
                  active
                    ? 'bg-emerald-950/60 border-emerald-400'
                    : unlocked
                    ? 'bg-[#181b20] border-white/10 hover:border-white/25'
                    : clickableLockedPro
                    ? 'bg-amber-500/5 border-amber-400/25 hover:border-amber-400/50'
                    : 'bg-black/40 border-white/5 opacity-60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-bold text-white flex items-center gap-1.5 flex-wrap">
                    <span>{t.name}</span>
                    {t.creatorOnly && <CreatorBadge compact />}
                    {t.proOnly && <ProBadge compact />}
                  </span>
                  {!unlocked && <Lock className="w-4 h-4 text-amber-400 shrink-0" />}
                  {active && <Check className="w-4 h-4 text-emerald-400 shrink-0" />}
                </div>
                <div className="text-xs text-stone-400 mt-0.5">
                  {unlocked ? t.subtitle : t.unlockHint}
                </div>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {CARD_BACKS.map((b) => {
            const unlocked = profile.unlockedBacks.includes(b.id);
            const active = profile.settings.cardBack === b.id;
            const clickableLockedPro = !unlocked && Boolean(b.proOnly) && Boolean(onOpenProModal);
            return (
              <button
                key={b.id}
                type="button"
                disabled={!unlocked && !clickableLockedPro}
                onClick={() => {
                  if (unlocked) onSelectCardBack(b.id);
                  else if (clickableLockedPro) onOpenProModal?.();
                }}
                className={`p-3 rounded-2xl border text-left ${
                  active
                    ? 'bg-amber-500/20 border-amber-400'
                    : unlocked
                    ? 'bg-[#181b20] border-white/10'
                    : clickableLockedPro
                    ? 'bg-amber-500/5 border-amber-400/25'
                    : 'bg-black/40 border-white/5 opacity-60'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold text-white flex items-center gap-1 flex-wrap">
                    <span>{b.name}</span>
                    {b.proOnly && <ProBadge compact />}
                  </span>
                  {!unlocked && <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                </div>
                <div className="text-[11px] text-stone-400 mt-1">
                  {unlocked ? (active ? 'Selecionado' : 'Disponível') : b.unlockHint}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Achievements Wall */}
      <section className="space-y-2.5">
        <div className="flex items-center gap-2">
          <Award className="w-5 h-5 text-amber-400" />
          <h3 className="font-display text-lg font-extrabold text-white">
            Conquistas ({profile.achievements.length}/{ACHIEVEMENTS.length})
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          {ACHIEVEMENTS.map((ach) => {
            const unlocked = profile.achievements.includes(ach.id);
            return (
              <div
                key={ach.id}
                className={`p-3 rounded-2xl border flex items-center gap-3 ${
                  unlocked
                    ? 'bg-[#181b20] border-amber-400/40'
                    : 'bg-black/30 border-white/5 opacity-55'
                }`}
              >
                <div className="w-10 h-10 rounded-xl bg-black/50 flex items-center justify-center text-xl shrink-0">
                  {ach.icon}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">{ach.title}</div>
                  <div className="text-[11px] text-stone-400">{ach.description}</div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};

// --- Settings Tab ---
interface SettingsTabProps {
  profile: UserProfileState;
  activeModality: Modality;
  onUpdateSettings: (patch: Partial<PlayerSettings>) => void;
  onSelectExclusiveRank: (rank: string | null) => void;
  onOpenAuth: () => void;
  onOpenRules: () => void;
  onOpenProModal?: () => void;
  onCreatorTriggerImpact: () => void;
  onCreatorTestScorePreset: (preset: 'mao_especial' | 'mao_ferro' | 'custom', scores?: [number, number]) => void;
  onCreatorToggleModality: () => void;
  proRequestsRefreshKey?: number;
  onCreatorRequestsUpdated?: (requests: ProPendingRequestItem[]) => void;
  storeRequestsRefreshKey?: number;
  onCreatorStoreRequestsUpdated?: (requests: StorePixRequestItem[]) => void;
}

export const SettingsTab: React.FC<SettingsTabProps> = ({
  profile,
  activeModality,
  onUpdateSettings,
  onSelectExclusiveRank,
  onOpenAuth,
  onOpenRules,
  onOpenProModal,
  onCreatorTriggerImpact,
  onCreatorTestScorePreset,
  onCreatorToggleModality,
  proRequestsRefreshKey = 0,
  onCreatorRequestsUpdated,
  storeRequestsRefreshKey = 0,
  onCreatorStoreRequestsUpdated,
}) => {
  const [testScore0, setTestScore0] = useState(11);
  const [testScore1, setTestScore1] = useState(0);
  const [proRequests, setProRequests] = useState<ProPendingRequestItem[]>([]);
  const [proTargetEmail, setProTargetEmail] = useState('');
  const [issuedCodeMsg, setIssuedCodeMsg] = useState('');
  const [issuedCodeValue, setIssuedCodeValue] = useState('');
  const [proBusy, setProBusy] = useState(false);

  const [storeRequests, setStoreRequests] = useState<StorePixRequestItem[]>([]);
  const [storeTargetEmail, setStoreTargetEmail] = useState('');
  const [storeTargetPkg, setStoreTargetPkg] = useState<StorePackageId>('coins_1000');
  const [storeMsg, setStoreMsg] = useState('');
  const [storeCodeValue, setStoreCodeValue] = useState('');
  const [storeBusy, setStoreBusy] = useState(false);

  const s = profile.settings;
  const isCreator = !profile.isGuest && isCreatorEmail(profile.email);
  const isPro = isProAccount(profile);

  const loadPendingProRequests = async () => {
    if (!isCreator) return;
    setProBusy(true);
    try {
      const list = await creatorListProRequests();
      setProRequests(list);
      onCreatorRequestsUpdated?.(list);
    } finally {
      setProBusy(false);
    }
  };

  const loadPendingStoreRequests = async () => {
    if (!isCreator) return;
    setStoreBusy(true);
    try {
      const list = await creatorListStoreRequests();
      setStoreRequests(list);
      onCreatorStoreRequestsUpdated?.(list);
    } finally {
      setStoreBusy(false);
    }
  };

  useEffect(() => {
    if (isCreator) {
      void loadPendingProRequests();
    }
  }, [isCreator, proRequestsRefreshKey]);

  useEffect(() => {
    if (isCreator) {
      void loadPendingStoreRequests();
    }
  }, [isCreator, storeRequestsRefreshKey]);

  const handleApproveProForEmail = async (emailToGrant: string) => {
    if (!emailToGrant.trim()) return;
    setProBusy(true);
    setIssuedCodeMsg('');
    try {
      const res = await creatorApproveProUser(emailToGrant.trim());
      setIssuedCodeValue(res.code);
      setIssuedCodeMsg(
        `${emailToGrant.trim()} agora é Jogador PRO Vitalício! Ele já recebe todos os benefícios atuais e futuros automaticamente.`
      );
      setProTargetEmail('');
      await loadPendingProRequests();
    } catch (err: unknown) {
      setIssuedCodeMsg(err instanceof Error ? err.message : 'Erro ao liberar PRO Vitalício.');
    } finally {
      setProBusy(false);
    }
  };

  const handleApproveStoreRequest = async (params: {
    requestId?: string;
    targetEmail?: string;
    packageId?: StorePackageId;
  }) => {
    setStoreBusy(true);
    setStoreMsg('');
    setStoreCodeValue('');
    try {
      const res = await creatorApproveStoreRequest(params);
      setStoreCodeValue(res.code);
      setStoreMsg(
        `Pedido "${res.request.packageName}" liberado para ${res.request.email}! Crédito automático enviado (código: ${res.code}).`
      );
      setStoreTargetEmail('');
      await loadPendingStoreRequests();
    } catch (err: unknown) {
      setStoreMsg(err instanceof Error ? err.message : 'Erro ao liberar pedido da loja.');
    } finally {
      setStoreBusy(false);
    }
  };

  return (
    <div className="space-y-5 pb-24">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-xl font-extrabold text-white">Ajustes</h2>
        {isCreator ? <CreatorBadge fullLabel /> : isPro ? <ProBadge onClick={onOpenProModal} /> : null}
      </div>

      {/* Truco PRO Status / Upgrade Banner */}
      {onOpenProModal && (
        <div
          className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 ${
            isPro
              ? 'bg-emerald-950/35 border-emerald-400/40'
              : 'bg-gradient-to-r from-amber-500/15 to-black/50 border-amber-400/40'
          }`}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-sm font-bold text-white">
              <Zap className="w-4 h-4 text-amber-400 shrink-0" />
              <span>{isPro ? 'Truco PRO Vitalício Ativo' : 'Virar Jogador PRO Vitalício'}</span>
            </div>
            <p className="text-xs text-stone-300 mt-0.5">
              {isPro
                ? 'Sem anúncios, salas customizadas, mesas VIP e Copa dos Campeões liberados.'
                : 'De R$ 29,90 por R$ 14,90 via Pix (pagamento único, sem mensalidade).'}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenProModal}
            className="min-h-[40px] px-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 text-xs font-extrabold shrink-0"
          >
            {isPro ? 'Detalhes' : 'Liberar PRO'}
          </button>
        </div>
      )}

      {/* 1-Click Direct PWA Install Card (hidden when already installed) */}
      <PWAInstallBannerCard compact />

      {/* Nickname & Avatar */}
      <div className="p-4 rounded-2xl bg-[#181b20] border border-white/10 space-y-3">
        <div>
          <label className="block text-xs text-stone-400 mb-1">Apelido</label>
          <input
            type="text"
            maxLength={24}
            value={s.nickname}
            onChange={(e) => onUpdateSettings({ nickname: e.target.value })}
            className="w-full h-11 px-3 rounded-xl bg-black/50 border border-white/15 text-sm text-white"
          />
        </div>

        <div>
          <label className="block text-xs text-stone-400 mb-1.5">Avatar</label>
          <div className="grid grid-cols-4 gap-2">
            {AVATAR_OPTIONS.filter((av) => !av.creatorOnly || isCreator).map((av) => {
              const unlocked = profile.unlockedAvatars.includes(av.id);
              const clickablePro = !unlocked && Boolean(av.proOnly) && Boolean(onOpenProModal);
              return (
                <button
                  key={av.id}
                  type="button"
                  disabled={!unlocked && !clickablePro}
                  onClick={() => {
                    if (unlocked) onUpdateSettings({ avatarId: av.id });
                    else if (clickablePro) onOpenProModal?.();
                  }}
                  className={`min-h-[48px] rounded-xl border flex flex-col items-center justify-center gap-0.5 ${
                    s.avatarId === av.id
                      ? 'bg-emerald-500/20 border-emerald-400'
                      : unlocked
                      ? 'bg-black/40 border-white/10'
                      : clickablePro
                      ? 'bg-amber-500/10 border-amber-400/25'
                      : 'bg-black/30 border-white/5 opacity-50'
                  }`}
                >
                  <span className="text-lg">{unlocked ? av.symbol : av.proOnly ? '⚡' : '🔒'}</span>
                  <span className="text-[10px] text-stone-300 truncate max-w-full px-1">
                    {av.creatorOnly ? '👑 Criador' : av.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {profile.exclusiveRanks.length > 0 && (
          <div className="pt-2 border-t border-white/10">
            <label className="block text-xs text-amber-300 font-semibold mb-1.5">
              Patente Exclusiva de Campeão
            </label>
            <div className="flex flex-wrap gap-1.5">
              {profile.exclusiveRanks.map((rank) => {
                const active = profile.activeExclusiveRank === rank;
                return (
                  <button
                    key={rank}
                    type="button"
                    onClick={() => onSelectExclusiveRank(active ? null : rank)}
                    className={`min-h-[38px] px-3 rounded-xl text-xs font-bold border ${
                      active
                        ? 'bg-amber-500 text-stone-950 border-amber-300'
                        : 'bg-black/40 text-amber-200 border-amber-400/30'
                    }`}
                  >
                    {rank}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Ergonomics & Animation */}
      <div className="p-4 rounded-2xl bg-[#181b20] border border-white/10 space-y-3">
        <div>
          <div className="text-xs text-stone-400 mb-1.5">Posição dos Botões (Ergonomia)</div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onUpdateSettings({ leftHanded: false })}
              className={`min-h-[44px] rounded-xl text-xs font-bold border ${
                !s.leftHanded
                  ? 'bg-emerald-500 text-stone-950 border-emerald-400'
                  : 'bg-black/40 text-stone-300 border-white/10'
              }`}
            >
              Destro (Padrão)
            </button>
            <button
              type="button"
              onClick={() => onUpdateSettings({ leftHanded: true })}
              className={`min-h-[44px] rounded-xl text-xs font-bold border ${
                s.leftHanded
                  ? 'bg-emerald-500 text-stone-950 border-emerald-400'
                  : 'bg-black/40 text-stone-300 border-white/10'
              }`}
            >
              Canhoto
            </button>
          </div>
        </div>

        <div>
          <div className="text-xs text-stone-400 mb-1.5">Velocidade da Animação</div>
          <div className="grid grid-cols-3 gap-2">
            {(
              [
                { id: 'normal', label: 'Normal' },
                { id: 'rapida', label: 'Rápida' },
                { id: 'turbo', label: 'Turbo' },
              ] as { id: AnimSpeed; label: string }[]
            ).map((sp) => (
              <button
                key={sp.id}
                type="button"
                onClick={() => onUpdateSettings({ animSpeed: sp.id })}
                className={`min-h-[42px] rounded-xl text-xs font-bold border ${
                  s.animSpeed === sp.id
                    ? 'bg-emerald-500 text-stone-950 border-emerald-400'
                    : 'bg-black/40 text-stone-300 border-white/10'
                }`}
              >
                {sp.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Sound Pack & Battery */}
      <div className="p-4 rounded-2xl bg-[#181b20] border border-white/10 space-y-3">
        <div className="flex items-center gap-2 text-xs text-stone-400">
          <Volume2 className="w-4 h-4" />
          <span>Pacote Sonoro (Web Audio API)</span>
        </div>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { id: 'mesa_padrao', label: 'Mesa Padrão' },
              { id: 'boteco_classico', label: 'Boteco Clássico' },
              { id: 'cassino_suave', label: 'Cassino Suave' },
              { id: 'apenas_vibracao', label: 'Apenas Vibração' },
            ] as { id: SoundPackId; label: string }[]
          ).map((pack) => (
            <button
              key={pack.id}
              type="button"
              onClick={() => onUpdateSettings({ soundPack: pack.id })}
              className={`min-h-[42px] px-2 rounded-xl text-xs font-bold border ${
                s.soundPack === pack.id
                  ? 'bg-amber-500 text-stone-950 border-amber-400'
                  : 'bg-black/40 text-stone-300 border-white/10'
              }`}
            >
              {pack.label}
            </button>
          ))}
        </div>

        <label className="flex items-center justify-between pt-2 cursor-pointer">
          <span className="text-xs font-medium text-stone-200 flex items-center gap-2">
            <BatteryCharging className="w-4 h-4 text-emerald-400" />
            Economia de Bateria (menos efeitos)
          </span>
          <input
            type="checkbox"
            checked={s.batterySaver}
            onChange={(e) => onUpdateSettings({ batterySaver: e.target.checked })}
            className="w-5 h-5 accent-emerald-500"
          />
        </label>

        <label className="flex items-center justify-between pt-1 cursor-pointer">
          <span className="text-xs font-medium text-stone-200 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400" />
            Dica Inteligente de Jogada
          </span>
          <input
            type="checkbox"
            checked={s.smartHintEnabled}
            onChange={(e) => onUpdateSettings({ smartHintEnabled: e.target.checked })}
            className="w-5 h-5 accent-emerald-500"
          />
        </label>

        <div className="flex items-center justify-between pt-1">
          <span className="text-xs font-medium text-stone-200 flex items-center gap-2">
            <Zap className="w-4 h-4 text-amber-400" />
            Efeitos PRO no Grito de Truco
            {!isPro && <ProBadge compact />}
          </span>
          {isPro ? (
            <input
              type="checkbox"
              checked={s.proImpactEffects !== false}
              onChange={(e) => onUpdateSettings({ proImpactEffects: e.target.checked })}
              className="w-5 h-5 accent-amber-500"
            />
          ) : (
            <button
              type="button"
              onClick={onOpenProModal}
              className="px-2.5 py-1 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-bold flex items-center gap-1"
            >
              <Lock className="w-3 h-3" />
              <span>PRO</span>
            </button>
          )}
        </div>
      </div>

      {/* Account & Rules Shortcuts */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onOpenAuth}
          className="min-h-[46px] rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white"
        >
          {profile.isGuest ? 'Entrar / Criar Conta' : 'Gerenciar Conta'}
        </button>
        <button
          type="button"
          onClick={onOpenRules}
          className="min-h-[46px] rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white flex items-center justify-center gap-1.5"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Ver Regras</span>
        </button>
      </div>

      {/* Discreet Creator Test Panel (exclusivo para colturato.br@gmail.com) */}
      {isCreator && (
        <section className="p-4 rounded-2xl bg-black/55 border border-amber-400/40 space-y-3">
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
            <div className="flex items-center gap-2">
              <CreatorBadge fullLabel />
              <h3 className="font-display text-sm font-bold text-amber-200">
                Painel Rápido
              </h3>
            </div>
            <span className="text-[10px] font-mono-tab text-stone-400">Edição do Criador</span>
          </div>

          {/* 1. Testar Animação de Impacto + Áudio */}
          <button
            type="button"
            onClick={onCreatorTriggerImpact}
            className="min-h-[44px] w-full rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-display font-extrabold text-xs"
          >
            Testar Impacto (Mão + Som PRO + Vidro Trincado)
          </button>

          {/* 2. Alternar Paulista / Mineiro sem sair da tela */}
          <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/5 border border-white/10">
            <div className="text-xs text-stone-200">
              Modalidade ativa:{' '}
              <strong className="text-emerald-400">
                {activeModality === 'paulista' ? 'Truco Paulista' : 'Truco Mineiro'}
              </strong>
            </div>
            <button
              type="button"
              onClick={onCreatorToggleModality}
              className="min-h-[38px] px-3 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-300 text-xs font-bold whitespace-nowrap"
            >
              Alternar para {activeModality === 'paulista' ? 'Mineiro' : 'Paulista'}
            </button>
          </div>

          {/* 3. Ajustar Placar para Mão de 11/10 e Mão de Ferro */}
          <div className="space-y-2 pt-1">
            <div className="text-[11px] font-semibold text-stone-400">
              Simular Mão Especial na Mesa (abre partida teste pronta)
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onCreatorTestScorePreset('mao_especial')}
                className="min-h-[42px] px-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-amber-300"
              >
                Mão de 11 (11×5)
              </button>
              <button
                type="button"
                onClick={() => onCreatorTestScorePreset('mao_ferro')}
                className="min-h-[42px] px-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-rose-300"
              >
                Mão de Ferro (11×11)
              </button>
            </div>

            <div className="flex items-center gap-2">
              <label className="flex-1 text-[11px] text-stone-400">
                Nós
                <input
                  type="number"
                  min={0}
                  max={11}
                  value={testScore0}
                  onChange={(e) => setTestScore0(Math.max(0, Math.min(11, Number(e.target.value) || 0)))}
                  className="mt-0.5 w-full h-10 px-2.5 rounded-lg bg-black/60 border border-white/15 text-xs text-white font-mono-tab"
                />
              </label>
              <label className="flex-1 text-[11px] text-stone-400">
                Eles
                <input
                  type="number"
                  min={0}
                  max={11}
                  value={testScore1}
                  onChange={(e) => setTestScore1(Math.max(0, Math.min(11, Number(e.target.value) || 0)))}
                  className="mt-0.5 w-full h-10 px-2.5 rounded-lg bg-black/60 border border-white/15 text-xs text-white font-mono-tab"
                />
              </label>
              <button
                type="button"
                onClick={() => onCreatorTestScorePreset('custom', [testScore0, testScore1])}
                className="self-end min-h-[40px] px-3 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-bold whitespace-nowrap"
              >
                Aplicar Placar
              </button>
            </div>
          </div>

          {/* 4. Liberação PRO Vitalício (Pix CPF 384.134.308-28) */}
          <div className="pt-3 border-t border-white/10 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-emerald-300">
                <ShieldCheck className="w-4 h-4" />
                <span>Liberação PRO Vitalício (Pix)</span>
                {proRequests.filter((r) => r.status === 'pending').length > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-400 text-stone-950 text-[10px] font-extrabold">
                    {proRequests.filter((r) => r.status === 'pending').length}
                  </span>
                )}
              </div>
              <button
                type="button"
                disabled={proBusy}
                onClick={loadPendingProRequests}
                className="min-h-[32px] px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-stone-200 flex items-center gap-1"
              >
                <RefreshCw className={`w-3 h-3 ${proBusy ? 'animate-spin' : ''}`} />
                <span>Atualizar</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <input
                type="email"
                value={proTargetEmail}
                onChange={(e) => setProTargetEmail(e.target.value)}
                placeholder="E-mail da conta para tornar PRO Vitalício"
                className="flex-1 h-10 px-2.5 rounded-lg bg-black/60 border border-white/15 text-xs text-white"
              />
              <button
                type="button"
                disabled={proBusy || !proTargetEmail.trim()}
                onClick={() => handleApproveProForEmail(proTargetEmail)}
                className="min-h-[40px] px-3 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:bg-white/10 text-stone-950 disabled:text-stone-500 text-xs font-extrabold whitespace-nowrap flex items-center gap-1"
              >
                <Zap className="w-3.5 h-3.5" />
                <span>Tornar PRO</span>
              </button>
            </div>

            {issuedCodeMsg && (
              <div className="p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-400/40 text-xs text-emerald-200 flex items-center justify-between gap-2">
                <span className="break-words">{issuedCodeMsg}</span>
                {issuedCodeValue && (
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(issuedCodeValue)}
                    className="min-h-[32px] px-2 rounded-lg bg-emerald-500 text-stone-950 text-[11px] font-bold flex items-center gap-1 shrink-0"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Código</span>
                  </button>
                )}
              </div>
            )}

            {proRequests.length === 0 ? (
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-[11px] text-stone-400">
                Nenhuma notificação Pix pendente no momento.
              </div>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {proRequests.map((req) => {
                  const reg = req.registrationData;
                  return (
                    <div
                      key={req.id}
                      className={`p-2.5 rounded-xl border space-y-1.5 ${
                        req.status === 'pending'
                          ? 'bg-amber-500/10 border-amber-400/35'
                          : 'bg-white/5 border-white/10 opacity-85'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-white truncate">
                            {req.nickname} · {req.email}
                          </div>
                          <div className="text-[10px] text-stone-300 mt-0.5">
                            Comprovante: <strong className="text-emerald-300">{req.receiptRef || 'Não informado'}</strong>
                          </div>
                          {reg && (
                            <div className="text-[10px] text-stone-400 font-mono-tab mt-0.5">
                              UID: {reg.uid} · {reg.rankTitle} ({reg.xp} XP) · {reg.gamesPlayed}J/{reg.wins}V
                            </div>
                          )}
                          <div className="text-[10px] text-stone-400 mt-0.5">
                            {new Date(req.requestedAt).toLocaleString('pt-BR')} ·{' '}
                            {req.status === 'approved' ? (
                              <span className="text-emerald-300 font-bold">
                                Liberado Vitalício ({req.code})
                              </span>
                            ) : (
                              <span className="text-amber-300 font-bold">Aguardando liberação</span>
                            )}
                          </div>
                        </div>
                        {req.status === 'pending' && (
                          <button
                            type="button"
                            disabled={proBusy}
                            onClick={() => handleApproveProForEmail(req.email)}
                            className="min-h-[36px] px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-stone-950 text-[11px] font-extrabold shrink-0 flex items-center gap-1"
                          >
                            <Zap className="w-3.5 h-3.5" />
                            <span>Tornar PRO Vitalício</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 5. Liberação Moedas & Passe VIP (Pix) */}
          <div className="pt-3 border-t border-white/10 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-300">
                <Coins className="w-4 h-4" />
                <span>Liberação Moedas & Passe VIP (Pix)</span>
                {storeRequests.filter((r) => r.status === 'pending').length > 0 && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-400 text-stone-950 text-[10px] font-extrabold">
                    {storeRequests.filter((r) => r.status === 'pending').length}
                  </span>
                )}
              </div>
              <button
                type="button"
                disabled={storeBusy}
                onClick={loadPendingStoreRequests}
                className="min-h-[32px] px-2.5 rounded-lg bg-white/10 hover:bg-white/15 text-[11px] font-semibold text-stone-200 flex items-center gap-1"
              >
                <RefreshCw className={`w-3 h-3 ${storeBusy ? 'animate-spin' : ''}`} />
                <span>Atualizar</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="email"
                value={storeTargetEmail}
                onChange={(e) => setStoreTargetEmail(e.target.value)}
                placeholder="E-mail da conta"
                className="sm:col-span-2 h-10 px-2.5 rounded-lg bg-black/60 border border-white/15 text-xs text-white"
              />
              <select
                value={storeTargetPkg}
                onChange={(e) => setStoreTargetPkg(e.target.value as StorePackageId)}
                className="h-10 px-2 rounded-lg bg-black/60 border border-white/15 text-xs text-white"
              >
                {Object.values(STORE_PIX_PACKAGES).map((pkg) => (
                  <option key={pkg.id} value={pkg.id}>
                    {pkg.kind === 'season_vip' ? 'Passe VIP T1' : `${pkg.coinsAmount} Moedas`} (R$ {pkg.priceBrl})
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              disabled={storeBusy || !storeTargetEmail.trim()}
              onClick={() =>
                handleApproveStoreRequest({
                  targetEmail: storeTargetEmail.trim(),
                  packageId: storeTargetPkg,
                })
              }
              className="min-h-[38px] w-full rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-white/10 text-stone-950 disabled:text-stone-500 text-xs font-extrabold flex items-center justify-center gap-1.5"
            >
              <Coins className="w-3.5 h-3.5" />
              <span>Creditar Pacote Direto para E-mail</span>
            </button>

            {storeMsg && (
              <div className="p-2.5 rounded-xl bg-emerald-950/60 border border-emerald-400/40 text-xs text-emerald-200 flex items-center justify-between gap-2">
                <span className="break-words">{storeMsg}</span>
                {storeCodeValue && (
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(storeCodeValue)}
                    className="min-h-[32px] px-2 rounded-lg bg-emerald-500 text-stone-950 text-[11px] font-bold flex items-center gap-1 shrink-0"
                  >
                    <Copy className="w-3 h-3" />
                    <span>Código</span>
                  </button>
                )}
              </div>
            )}

            {storeRequests.length === 0 ? (
              <div className="p-2.5 rounded-xl bg-white/5 border border-white/10 text-[11px] text-stone-400">
                Nenhum pedido Pix de moedas ou Passe VIP no momento.
              </div>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {storeRequests.map((req) => (
                  <div
                    key={req.id}
                    className={`p-2.5 rounded-xl border space-y-1.5 ${
                      req.status === 'pending'
                        ? 'bg-amber-500/10 border-amber-400/35'
                        : 'bg-white/5 border-white/10 opacity-85'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold text-white truncate">
                          {req.packageName} · R$ {req.priceBrl}
                        </div>
                        <div className="text-[11px] text-stone-300 truncate">
                          {req.nickname} ({req.email})
                        </div>
                        <div className="text-[10px] text-stone-300 mt-0.5">
                          Comprovante: <strong className="text-emerald-300">{req.receiptRef || 'Não informado'}</strong>
                        </div>
                        <div className="text-[10px] text-stone-400 mt-0.5">
                          {new Date(req.requestedAt).toLocaleString('pt-BR')} ·{' '}
                          {req.status === 'approved' ? (
                            <span className="text-emerald-300 font-bold">
                              Liberado ({req.code})
                            </span>
                          ) : (
                            <span className="text-amber-300 font-bold">Aguardando liberação</span>
                          )}
                        </div>
                      </div>
                      {req.status === 'pending' && (
                        <button
                          type="button"
                          disabled={storeBusy}
                          onClick={() => handleApproveStoreRequest({ requestId: req.id })}
                          className="min-h-[36px] px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-stone-950 text-[11px] font-extrabold shrink-0 flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Liberar Pedido</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
};
