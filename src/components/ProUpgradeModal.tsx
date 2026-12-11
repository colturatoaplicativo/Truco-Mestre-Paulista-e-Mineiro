import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  KeyRound,
  Lock,
  Mail,
  MessageCircle,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import { UserProfileState } from '../types/truco.ts';
import {
  generatePixCopiaECola,
  PIX_KEY_CPF_DISPLAY,
  PRO_ORIGINAL_PRICE_BRL,
  PRO_PROMO_PRICE_BRL,
} from '../engine/pix.ts';
import {
  CREATOR_EMAIL,
  getRankForXp,
  isCreatorEmail,
  isProAccount,
} from '../engine/progression.ts';
import { CreatorBadge, ProBadge } from './CreatorBadge.tsx';

interface ProUpgradeModalProps {
  open: boolean;
  profile: UserProfileState;
  onClose: () => void;
  onOpenAuth: () => void;
  onRequestActivation: (receiptRef: string) => Promise<{
    ok: boolean;
    emailDispatched?: boolean;
    mailtoHref?: string;
  } | void>;
  onRedeemCode: (code: string) => Promise<void>;
}

const PRO_BENEFITS = [
  'Zero anúncios + Passe VIP da Temporada 1 incluso grátis',
  'Salas privadas customizadas (nome, senha e regras para a turma)',
  'Mesas e baralhos PRO + efeitos extras ao pedir Truco',
  'Histórico de até 50 partidas, stats por dupla/blefe e cartão WhatsApp',
  'Copa dos Campeões (torneio solo estendido em 5 fases)',
  'Avatares exclusivos, frases extras e todos os futuros benefícios PRO inclusos',
];

export const ProUpgradeModal: React.FC<ProUpgradeModalProps> = ({
  open,
  profile,
  onClose,
  onOpenAuth,
  onRequestActivation,
  onRedeemCode,
}) => {
  const [receiptRef, setReceiptRef] = useState(profile.proPendingReceipt || '');
  const [activationCode, setActivationCode] = useState('');
  const [copiedType, setCopiedType] = useState<'pix' | 'cpf' | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [mailtoLink, setMailtoLink] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const isCreator = !profile.isGuest && isCreatorEmail(profile.email);
  const isPro = isProAccount(profile);
  const rank = getRankForXp(profile.xp);

  const pixPayload = useMemo(() => {
    const cleanTag = (profile.uid || profile.email || 'TRUCOPRO')
      .replace(/[^A-Za-z0-9]/g, '')
      .toUpperCase()
      .slice(0, 14);
    return generatePixCopiaECola({
      txid: `PRO${cleanTag || '1490'}`,
      description: 'Truco PRO Vitalicio',
    });
  }, [profile.uid, profile.email]);

  const fallbackMailtoHref = useMemo(() => {
    const subject = `[Truco Mestre PRO] Pix pago por ${profile.settings.nickname} (${profile.email || ''})`;
    const body = [
      `Olá! Realizei o pagamento do Truco PRO Vitalício (R$ ${PRO_PROMO_PRICE_BRL} - Pix CPF ${PIX_KEY_CPF_DISPLAY}).`,
      '',
      'DADOS DO MEU CADASTRO NO APP:',
      `• E-mail da conta: ${profile.email || 'Não informado'}`,
      `• Apelido: ${profile.settings.nickname}`,
      `• ID da conta (UID): ${profile.uid || 'N/D'}`,
      `• Patente / XP: ${rank.current.title} (${profile.xp} XP)`,
      `• Partidas / Vitórias: ${profile.stats.geral.gamesPlayed} / ${profile.stats.geral.wins}`,
      `• Comprovante / Nome no Pix: ${receiptRef.trim() || 'Não informado'}`,
      '',
      'Aguardo a liberação vitalícia pelo aplicativo!',
    ].join('\n');
    return `mailto:${CREATOR_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }, [profile, rank.current.title, receiptRef]);

  if (!open) return null;

  const copyValue = async (value: string, type: 'pix' | 'cpf') => {
    try {
      await navigator.clipboard?.writeText(value);
      setCopiedType(type);
      window.setTimeout(() => setCopiedType(null), 2200);
    } catch {
      setErrorMsg('Não foi possível copiar automaticamente. Selecione o texto manualmente.');
    }
  };

  const whatsappText = encodeURIComponent(
    `Olá! Realizei o pagamento do *Truco PRO Vitalício* (Oferta R$ ${PRO_PROMO_PRICE_BRL}).\n` +
      `• E-mail da conta: ${profile.email || 'Não informado'}\n` +
      `• Apelido: ${profile.settings.nickname}\n` +
      `• ID da conta: ${profile.uid || 'N/D'}\n` +
      `• Chave Pix CPF: ${PIX_KEY_CPF_DISPLAY}\n` +
      (receiptRef.trim() ? `• Comprovante/ID: ${receiptRef.trim()}\n` : '') +
      `Aguardo a liberação do acesso vitalício!`
  );
  const whatsappHref = `https://wa.me/?text=${whatsappText}`;

  const handleNotifyCreator = async () => {
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      const res = await onRequestActivation(receiptRef.trim());
      if (res?.mailtoHref && res.mailtoHref.startsWith(`mailto:${CREATOR_EMAIL}`)) {
        setMailtoLink(res.mailtoHref);
      } else {
        setMailtoLink(fallbackMailtoHref);
      }
      setStatusMsg(
        res?.emailDispatched
          ? `Notificação e dados do seu cadastro enviados para ${CREATOR_EMAIL}! Assim que o Criador confirmar, seu PRO Vitalício ativa automaticamente.`
          : `Pedido registrado no painel de ${CREATOR_EMAIL} com seus dados de cadastro! Clique abaixo em "Enviar E-mail" ou "WhatsApp" para avisar na hora.`
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível enviar a notificação.');
    } finally {
      setBusy(false);
    }
  };

  const handleNotifyWhatsappClick = async () => {
    setErrorMsg('');
    try {
      const res = await onRequestActivation(receiptRef.trim());
      if (res?.mailtoHref && res.mailtoHref.startsWith(`mailto:${CREATOR_EMAIL}`)) {
        setMailtoLink(res.mailtoHref);
      }
      setStatusMsg(
        'Solicitação registrada com os dados do seu cadastro! Envie a mensagem no WhatsApp ou por e-mail para concluir.'
      );
    } catch {
      // Ainda permite abrir o WhatsApp mesmo offline
    }
  };

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activationCode.trim()) return;
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      await onRedeemCode(activationCode.trim());
      setStatusMsg('Truco PRO Vitalício ativado com sucesso na sua conta!');
      setActivationCode('');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Código de liberação inválido.');
    } finally {
      setBusy(false);
    }
  };

  const effectiveMailtoHref = mailtoLink || fallbackMailtoHref;

  return (
    <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
      <div className="w-full max-w-md rounded-3xl bg-[#181b20] border border-amber-400/50 p-5 shadow-2xl max-h-[92dvh] overflow-y-auto space-y-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2">
              <Zap className="w-5 h-5 text-amber-400" />
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-white">
                Truco PRO Vitalício
              </h2>
            </div>
            <p className="text-xs text-stone-400 mt-0.5">
              Pagamento único · Sem mensalidade · Todos os upgrades futuros inclusos
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center text-stone-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Promo Price Banner (only when not PRO/Creator) */}
        {!isPro && (
          <div className="p-4 rounded-2xl bg-gradient-to-br from-amber-500/20 via-amber-900/15 to-black/50 border border-amber-400/45 flex items-center justify-between gap-3">
            <div>
              <span className="inline-block px-2 py-0.5 rounded bg-amber-400 text-stone-950 text-[10px] font-extrabold uppercase tracking-wide">
                Aproveite esta oferta
              </span>
              <div className="mt-1.5 flex items-baseline gap-2">
                <span className="text-xs text-stone-400 line-through font-mono-tab">
                  R$ {PRO_ORIGINAL_PRICE_BRL}
                </span>
                <span className="font-display text-2xl sm:text-3xl font-extrabold text-amber-300 font-mono-tab">
                  R$ {PRO_PROMO_PRICE_BRL}
                </span>
              </div>
              <div className="text-[11px] text-emerald-300 font-semibold">
                Vitalício: novos benefícios futuros entram direto na conta
              </div>
            </div>
            <Crown className="w-10 h-10 text-amber-400/80 shrink-0" />
          </div>
        )}

        {/* Benefits */}
        <div className="p-3.5 rounded-2xl bg-black/35 border border-white/10 space-y-2">
          <div className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>O que o Jogador PRO ganha para sempre:</span>
          </div>
          <ul className="space-y-1.5">
            {PRO_BENEFITS.map((b) => (
              <li key={b} className="flex items-start gap-2 text-xs text-stone-200 leading-snug">
                <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                <span>{b}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Active PRO / Creator View */}
        {isPro ? (
          <div className="p-4 rounded-2xl bg-emerald-950/50 border border-emerald-400/50 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-emerald-300 font-bold text-sm">
                <ShieldCheck className="w-5 h-5" />
                <span>Acesso Vitalício Ativo!</span>
              </div>
              {isCreator ? <CreatorBadge fullLabel /> : <ProBadge />}
            </div>
            <p className="text-xs text-stone-300 leading-relaxed">
              {isCreator
                ? 'Conta do Criador reconhecida automaticamente com acesso ilimitado e gratuito a todos os recursos PRO Vitalício, itens da Loja, brindes na mesa, Passe VIP e Edição do Criador.'
                : `Conta ${profile.email} com acesso PRO Vitalício ativo. Qualquer novo recurso ou benefício PRO adicionado em atualizações futuras será liberado automaticamente para você.`}
            </p>
          </div>
        ) : profile.isGuest ? (
          /* Guest Must Log In First */
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/40 space-y-3">
            <div className="flex items-start gap-2.5">
              <Lock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-bold text-white">
                  Entre com E-mail e Senha para Ativar
                </div>
                <p className="text-xs text-stone-300 mt-1 leading-relaxed">
                  No modo visitante seus dados não ficam salvos ao fechar o app. Crie ou acesse sua
                  conta com e-mail e senha para vincular o <strong>Truco PRO Vitalício</strong> para sempre.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenAuth();
              }}
              className="min-h-[46px] w-full rounded-xl bg-amber-500 hover:bg-amber-400 text-stone-950 font-display font-extrabold text-sm flex items-center justify-center gap-2"
            >
              <UserCheck className="w-4 h-4" />
              <span>Entrar / Cadastrar E-mail e Senha</span>
            </button>
          </div>
        ) : (
          /* Authenticated Non-PRO Pix Payment Flow */
          <div className="space-y-3.5">
            <div className="p-3.5 rounded-2xl bg-black/45 border border-emerald-500/35 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-300">
                  Pagamento via Pix (Oferta R$ {PRO_PROMO_PRICE_BRL})
                </span>
                <span className="text-[10px] font-mono-tab text-stone-400 truncate max-w-[160px]">
                  {profile.email}
                </span>
              </div>

              {/* CPF Key */}
              <div className="p-2.5 rounded-xl bg-[#121417] border border-white/10 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10px] uppercase tracking-wider text-stone-400">
                    Chave Pix (CPF)
                  </div>
                  <div className="font-mono-tab text-sm font-extrabold text-white">
                    {PIX_KEY_CPF_DISPLAY}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => copyValue(PIX_KEY_CPF_DISPLAY, 'cpf')}
                  className="min-h-[38px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold text-white flex items-center gap-1.5 shrink-0"
                >
                  {copiedType === 'cpf' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedType === 'cpf' ? 'CPF Copiado!' : 'Copiar CPF'}</span>
                </button>
              </div>

              {/* EMV Pix Copia e Cola */}
              <div className="space-y-1.5">
                <div className="text-[10px] uppercase tracking-wider text-stone-400">
                  Pix Copia e Cola (EMV Oficial)
                </div>
                <div className="p-2.5 rounded-xl bg-[#121417] border border-white/10 text-[11px] font-mono-tab text-stone-300 break-all select-all max-h-20 overflow-y-auto">
                  {pixPayload}
                </div>
                <button
                  type="button"
                  onClick={() => copyValue(pixPayload, 'pix')}
                  className="min-h-[44px] w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-display font-extrabold text-xs flex items-center justify-center gap-1.5"
                >
                  {copiedType === 'pix' ? (
                    <Check className="w-4 h-4" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                  <span>{copiedType === 'pix' ? 'Código Pix Copiado!' : 'Copiar Código Pix'}</span>
                </button>
              </div>

              {/* Optional Receipt Reference */}
              <div>
                <label className="block text-[11px] text-stone-300 mb-1">
                  Identificação ou código do comprovante (opcional)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={receiptRef}
                  onChange={(e) => setReceiptRef(e.target.value)}
                  placeholder="Ex: Nome no Pix ou ID da transação"
                  className="w-full h-10 px-3 rounded-xl bg-[#121417] border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              {/* Registration Data Preview Sent to Creator */}
              <div className="p-2.5 rounded-xl bg-black/45 border border-white/10 text-[11px] text-stone-300 space-y-0.5">
                <div className="font-bold text-amber-200">
                  Dados enviados para liberação por {CREATOR_EMAIL}:
                </div>
                <div className="truncate">
                  • Cadastro: {profile.settings.nickname} ({profile.email})
                </div>
                <div className="truncate font-mono-tab text-[10px] text-stone-400">
                  • ID: {profile.uid || 'Sessão ativa'} · {rank.current.title}
                </div>
              </div>

              {/* Primary In-App + E-mail Notification Button */}
              <button
                type="button"
                disabled={busy}
                onClick={handleNotifyCreator}
                className="min-h-[46px] w-full rounded-xl bg-amber-400 hover:bg-amber-300 disabled:bg-white/10 text-stone-950 font-display font-extrabold text-xs flex items-center justify-center gap-2"
              >
                <Send className="w-4 h-4" />
                <span>{busy ? 'Enviando...' : 'Já Paguei o Pix — Notificar Criador'}</span>
              </button>

              {/* Direct E-mail & WhatsApp Actions */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <a
                  href={effectiveMailtoHref}
                  onClick={() => {
                    void onRequestActivation(receiptRef.trim()).catch(() => {});
                  }}
                  className="min-h-[42px] px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <Mail className="w-4 h-4 shrink-0" />
                  <span>Enviar por E-mail</span>
                </a>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={handleNotifyWhatsappClick}
                  className="min-h-[42px] px-3 rounded-xl bg-[#25D366]/20 hover:bg-[#25D366]/30 border border-[#25D366]/50 text-[#4ade80] font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>Avisar no WhatsApp</span>
                </a>
              </div>
            </div>

            {profile.proPendingReceipt && !statusMsg && (
              <div className="p-2.5 rounded-xl bg-amber-500/15 border border-amber-400/40 text-xs text-amber-200 leading-relaxed">
                Aviso registrado ({profile.proPendingReceipt}). Assim que {CREATOR_EMAIL} confirmar
                no aplicativo, sua conta vira PRO Vitalício automaticamente.
              </div>
            )}

            {statusMsg && (
              <div className="p-2.5 rounded-xl bg-emerald-950/70 border border-emerald-400/40 text-xs text-emerald-200 leading-relaxed">
                {statusMsg}
              </div>
            )}
            {errorMsg && (
              <div className="p-2.5 rounded-xl bg-rose-950/70 border border-rose-400/40 text-xs text-rose-200">
                {errorMsg}
              </div>
            )}

            {/* Optional Fallback Activation Code */}
            <form
              onSubmit={handleRedeem}
              className="p-3.5 rounded-2xl bg-black/35 border border-white/10 space-y-2"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-200">
                <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                <span>Código de Liberação (opcional)</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={activationCode}
                  onChange={(e) => setActivationCode(e.target.value.toUpperCase())}
                  placeholder="PRO-XXXX-XXXX"
                  className="flex-1 h-10 px-3 rounded-xl bg-[#121417] border border-white/15 text-xs font-mono-tab text-white uppercase"
                />
                <button
                  type="submit"
                  disabled={busy || !activationCode.trim()}
                  className="min-h-[40px] px-3.5 rounded-xl bg-amber-500 disabled:bg-white/10 text-stone-950 disabled:text-stone-500 font-bold text-xs whitespace-nowrap"
                >
                  {busy ? 'Validando...' : 'Ativar PRO'}
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};

