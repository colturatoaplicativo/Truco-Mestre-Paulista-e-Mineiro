import React, { useMemo, useState } from 'react';
import {
  Check,
  Coins,
  Copy,
  Crown,
  KeyRound,
  Lock,
  Mail,
  MessageCircle,
  Send,
  Sparkles,
  UserCheck,
  X,
} from 'lucide-react';
import { StorePackageId, UserProfileState } from '../types/truco.ts';
import { generatePixCopiaECola, PIX_KEY_CPF_DISPLAY } from '../engine/pix.ts';
import {
  CREATOR_EMAIL,
  isCreatorAccount,
  isProAccount,
  STORE_PIX_PACKAGES,
} from '../engine/progression.ts';

interface StorePixModalProps {
  open: boolean;
  packageId: StorePackageId;
  profile: UserProfileState;
  onClose: () => void;
  onOpenAuth: () => void;
  onSelectPackage: (pkgId: StorePackageId) => void;
  onRequestPix: (
    packageId: StorePackageId,
    receiptRef: string
  ) => Promise<{ ok: boolean; emailDispatched?: boolean; mailtoHref?: string } | void>;
  onRedeemCode: (
    code: string
  ) => Promise<{ grantedCoins: number; grantedSeasonVip: boolean; packageName: string }>;
}

const ORDERED_PACKAGES: StorePackageId[] = [
  'coins_350',
  'coins_1000',
  'coins_2500',
  'season_vip_1',
];

export const StorePixModal: React.FC<StorePixModalProps> = ({
  open,
  packageId,
  profile,
  onClose,
  onOpenAuth,
  onSelectPackage,
  onRequestPix,
  onRedeemCode,
}) => {
  const [receiptRef, setReceiptRef] = useState('');
  const [activationCode, setActivationCode] = useState('');
  const [copiedType, setCopiedType] = useState<'pix' | 'cpf' | null>(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [mailtoLink, setMailtoLink] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const pkg = STORE_PIX_PACKAGES[packageId] || STORE_PIX_PACKAGES.coins_1000;
  const isCreator = isCreatorAccount(profile);
  const isPro = isProAccount(profile);
  const hasVipPass = isCreator || isPro || Boolean(profile.seasonPass?.vipActive);

  const pixPayload = useMemo(() => {
    const cleanTag = (profile.uid || profile.email || 'STORE')
      .replace(/[^A-Za-z0-9]/g, '')
      .toUpperCase()
      .slice(0, 10);
    const shortPkg = pkg.id.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 8);
    return generatePixCopiaECola({
      amount: pkg.priceNum,
      txid: `${shortPkg}${cleanTag}`.slice(0, 20),
      description: pkg.name,
    });
  }, [pkg.id, pkg.name, pkg.priceNum, profile.uid, profile.email]);

  const fallbackMailtoHref = useMemo(() => {
    const subject = `[Truco Mestre Loja] Pix ${pkg.name} - ${profile.settings.nickname}`;
    const body = [
      `Olá! Realizei o pagamento via Pix para:`,
      `• Pacote: ${pkg.name} (R$ ${pkg.priceBrl})`,
      `• Chave Pix CPF: ${PIX_KEY_CPF_DISPLAY}`,
      `• E-mail da conta: ${profile.email || 'Não informado'}`,
      `• Apelido: ${profile.settings.nickname}`,
      `• ID da conta: ${profile.uid || 'N/D'}`,
      `• Comprovante / Nome no Pix: ${receiptRef.trim() || 'Não informado'}`,
      '',
      'Aguardo a liberação pelo painel do Criador!',
    ].join('\n');
    return `mailto:${CREATOR_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }, [pkg, profile.email, profile.settings.nickname, profile.uid, receiptRef]);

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
    `Olá! Realizei o Pix de *R$ ${pkg.priceBrl}* para *${pkg.name}*.\n` +
      `• E-mail da conta: ${profile.email || 'Não informado'}\n` +
      `• Apelido: ${profile.settings.nickname}\n` +
      `• Chave Pix CPF: ${PIX_KEY_CPF_DISPLAY}\n` +
      (receiptRef.trim() ? `• Comprovante/ID: ${receiptRef.trim()}\n` : '') +
      `Aguardo a liberação no aplicativo!`
  );
  const whatsappHref = `https://wa.me/?text=${whatsappText}`;

  const handleNotifyCreator = async () => {
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      const res = await onRequestPix(pkg.id, receiptRef.trim());
      if (res?.mailtoHref && res.mailtoHref.startsWith(`mailto:${CREATOR_EMAIL}`)) {
        setMailtoLink(res.mailtoHref);
      } else {
        setMailtoLink(fallbackMailtoHref);
      }
      setStatusMsg(
        res?.emailDispatched
          ? `Pedido enviado para ${CREATOR_EMAIL}! Assim que o Criador confirmar o Pix, suas moedas/benefícios entram automaticamente.`
          : `Pedido registrado no painel de ${CREATOR_EMAIL}! Você também pode avisar por E-mail ou WhatsApp abaixo.`
      );
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Não foi possível enviar a notificação.');
    } finally {
      setBusy(false);
    }
  };

  const handleRedeem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activationCode.trim()) return;
    setErrorMsg('');
    setStatusMsg('');
    setBusy(true);
    try {
      const res = await onRedeemCode(activationCode.trim());
      const parts: string[] = [];
      if (res.grantedCoins > 0) parts.push(`+${res.grantedCoins} moedas`);
      if (res.grantedSeasonVip) parts.push('Passe VIP Temporada 1 ativado');
      setStatusMsg(
        `${res.packageName} liberado! ${parts.join(' e ') || 'Benefício creditado na conta!'}`
      );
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
        <div className="flex items-start justify-between gap-2 pb-3 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2">
              {pkg.kind === 'season_vip' ? (
                <Crown className="w-5 h-5 text-amber-400" />
              ) : (
                <Coins className="w-5 h-5 text-amber-400" />
              )}
              <h2 className="font-display text-lg font-extrabold text-white">
                Loja Pix · Moedas & Passe VIP
              </h2>
            </div>
            <p className="text-xs text-stone-400 mt-0.5">
              Escolha o pacote e pague via Pix Copia e Cola oficial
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

        {!isCreator && (
          <>
            {/* Package Selector */}
            <div className="grid grid-cols-2 gap-2">
              {ORDERED_PACKAGES.map((id) => {
                const p = STORE_PIX_PACKAGES[id];
                const selected = p.id === pkg.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onSelectPackage(p.id);
                      setStatusMsg('');
                      setErrorMsg('');
                    }}
                    className={`p-2.5 rounded-2xl border text-left transition ${
                      selected
                        ? 'bg-amber-500/20 border-amber-400 shadow-sm'
                        : 'bg-black/35 border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-extrabold text-white truncate">
                        {p.kind === 'season_vip' ? 'Passe VIP T1' : `${p.coinsAmount} Moedas`}
                      </span>
                      {p.badge && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-400/90 text-stone-950 text-[9px] font-extrabold shrink-0">
                          {p.badge}
                        </span>
                      )}
                    </div>
                    <div className="font-mono-tab text-sm font-extrabold text-amber-300 mt-1">
                      R$ {p.priceBrl}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Selected Package Summary */}
            <div className="p-3.5 rounded-2xl bg-gradient-to-br from-amber-500/15 via-black/40 to-emerald-950/25 border border-amber-400/35 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-sm font-extrabold text-white truncate">{pkg.name}</div>
                <div className="text-xs text-stone-300 mt-0.5 leading-snug">{pkg.subtitle}</div>
              </div>
              <div className="font-mono-tab text-xl font-extrabold text-amber-300 shrink-0">
                R$ {pkg.priceBrl}
              </div>
            </div>

            {pkg.kind === 'season_vip' && hasVipPass && (
              <div className="p-3 rounded-2xl bg-emerald-950/55 border border-emerald-400/45 text-xs text-emerald-200 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-300 shrink-0" />
                <span>
                  {isPro
                    ? 'Você já é Jogador PRO Vitalício: seu Passe VIP Temporada 1 já está liberado!'
                    : 'Seu Passe VIP da Temporada 1 já está ativo na conta!'}
                </span>
              </div>
            )}
          </>
        )}

        {profile.isGuest ? (
          <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-400/40 space-y-3">
            <div className="flex items-start gap-2.5">
              <Lock className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-bold text-white">
                  Entre na sua conta para receber na hora
                </div>
                <p className="text-xs text-stone-300 mt-1 leading-relaxed">
                  Visitantes não sincronizam compras entre dispositivos. Faça login com e-mail e
                  senha para creditar suas moedas e benefícios com segurança.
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
              <span>Entrar / Cadastrar Conta</span>
            </button>
          </div>
        ) : isCreator ? (
          <div className="p-4 rounded-2xl bg-emerald-950/50 border border-amber-400/50 space-y-3">
            <div className="flex items-center gap-2 text-amber-300 font-display font-extrabold text-sm">
              <Crown className="w-5 h-5 text-amber-400 shrink-0" />
              <span>Acesso Total do Criador Ativo!</span>
            </div>
            <p className="text-xs text-stone-200 leading-relaxed">
              A conta <strong className="text-white">{profile.email}</strong> possui acesso ilimitado
              e gratuito a todas as moedas, itens da loja, brindes na mesa, Passe VIP e recursos
              Truco PRO Vitalício — você não precisa pagar nada via Pix.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] w-full rounded-xl bg-amber-400 hover:bg-amber-300 text-stone-950 font-display font-extrabold text-xs"
            >
              Continuar no App
            </button>
          </div>
        ) : (
          <div className="space-y-3.5">
            <div className="p-3.5 rounded-2xl bg-black/45 border border-emerald-500/35 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-emerald-300">
                  Pix Oficial · Valor R$ {pkg.priceBrl}
                </span>
                <span className="text-[10px] font-mono-tab text-stone-400 truncate max-w-[160px]">
                  {profile.email}
                </span>
              </div>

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
                  <span>
                    {copiedType === 'pix' ? 'Código Pix Copiado!' : `Copiar Pix R$ ${pkg.priceBrl}`}
                  </span>
                </button>
              </div>

              <div>
                <label className="block text-[11px] text-stone-300 mb-1">
                  Nome no Pix ou comprovante (opcional)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={receiptRef}
                  onChange={(e) => setReceiptRef(e.target.value)}
                  placeholder="Ex: João Silva / ID transação"
                  className="w-full h-10 px-3 rounded-xl bg-[#121417] border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
                />
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={handleNotifyCreator}
                className="min-h-[46px] w-full rounded-xl bg-amber-400 hover:bg-amber-300 disabled:bg-white/10 text-stone-950 font-display font-extrabold text-xs flex items-center justify-center gap-2"
              >
                <Send className="w-4 h-4" />
                <span>{busy ? 'Registrando...' : 'Já Paguei o Pix — Notificar Criador'}</span>
              </button>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <a
                  href={effectiveMailtoHref}
                  onClick={() => {
                    void onRequestPix(pkg.id, receiptRef.trim()).catch(() => {});
                  }}
                  className="min-h-[40px] px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <Mail className="w-4 h-4 shrink-0" />
                  <span>Enviar E-mail</span>
                </a>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    void onRequestPix(pkg.id, receiptRef.trim()).catch(() => {});
                  }}
                  className="min-h-[40px] px-3 rounded-xl bg-[#25D366]/20 hover:bg-[#25D366]/30 border border-[#25D366]/50 text-[#4ade80] font-bold text-xs flex items-center justify-center gap-1.5"
                >
                  <MessageCircle className="w-4 h-4 shrink-0" />
                  <span>Avisar WhatsApp</span>
                </a>
              </div>
            </div>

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

            <form
              onSubmit={handleRedeem}
              className="p-3.5 rounded-2xl bg-black/35 border border-white/10 space-y-2"
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-200">
                <KeyRound className="w-3.5 h-3.5 text-amber-400" />
                <span>Resgatar Código de Pacote (opcional)</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={activationCode}
                  onChange={(e) => setActivationCode(e.target.value.toUpperCase())}
                  placeholder="PK-XXXX-XXXX"
                  className="flex-1 h-10 px-3 rounded-xl bg-[#121417] border border-white/15 text-xs font-mono-tab text-white uppercase"
                />
                <button
                  type="submit"
                  disabled={busy || !activationCode.trim()}
                  className="min-h-[40px] px-3.5 rounded-xl bg-amber-500 disabled:bg-white/10 text-stone-950 disabled:text-stone-500 font-bold text-xs whitespace-nowrap"
                >
                  Resgatar
                </button>
              </div>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
