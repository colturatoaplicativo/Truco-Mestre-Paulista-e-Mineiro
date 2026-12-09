import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall.ts';

interface PWAInstallGuideModalProps {
  open: boolean;
  isIOS: boolean;
  onClose: () => void;
}

export const PWAInstallGuideModal: React.FC<PWAInstallGuideModalProps> = ({
  open,
  isIOS,
  onClose,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-3xl bg-[#181b20] border border-emerald-400/40 p-5 shadow-2xl">
        <div className="flex items-center justify-between pb-3 border-b border-white/10">
          <div className="flex items-center gap-2 text-emerald-400">
            <Smartphone className="w-5 h-5" />
            <h3 className="font-display text-base font-extrabold text-white">
              {isIOS ? 'Instalar no iPhone / iPad' : 'Instalar no Celular'}
            </h3>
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

        {isIOS ? (
          <div className="mt-4 space-y-2.5 text-xs text-stone-200 leading-relaxed">
            <p className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold flex items-center justify-center shrink-0">
                1
              </span>
              <span>
                Toque no botão <strong className="inline-flex items-center gap-1 text-white"><Share className="w-3.5 h-3.5" /> Compartilhar</strong> na barra do Safari.
              </span>
            </p>
            <p className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold flex items-center justify-center shrink-0">
                2
              </span>
              <span>
                Role e toque em <strong className="text-white">Adicionar à Tela de Início</strong>.
              </span>
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-2.5 text-xs text-stone-200 leading-relaxed">
            <p>
              Para instalar direto na tela inicial do seu celular:
            </p>
            <p className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold flex items-center justify-center shrink-0">
                1
              </span>
              <span>
                Abra o menu do navegador (<strong className="text-white">⋮</strong> no canto superior direito).
              </span>
            </p>
            <p className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold flex items-center justify-center shrink-0">
                2
              </span>
              <span>
                Toque em <strong className="text-white">Instalar aplicativo</strong> ou{' '}
                <strong className="text-white">Adicionar à tela inicial</strong>.
              </span>
            </p>
          </div>
        )}

        <button
          type="button"
          onClick={onClose}
          className="mt-5 min-h-[44px] w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-display font-extrabold text-xs"
        >
          Entendi
        </button>
      </div>
    </div>
  );
};

export const PWAInstallHeaderButton: React.FC = () => {
  const { isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    const res = await install();
    if (res === 'unavailable') {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className="min-h-[40px] px-2.5 sm:px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 text-xs font-extrabold whitespace-nowrap inline-flex items-center gap-1.5 shadow-sm transition"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>Baixar App</span>
      </button>

      <PWAInstallGuideModal
        open={showGuide}
        isIOS={isIOS}
        onClose={() => setShowGuide(false)}
      />
    </>
  );
};

export const PWAInstallBannerCard: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    const res = await install();
    if (res === 'unavailable') {
      setShowGuide(true);
    }
  };

  return (
    <>
      <div
        className={`rounded-2xl bg-gradient-to-r from-emerald-950/75 via-emerald-900/45 to-[#181b20] border border-emerald-400/45 flex items-center justify-between gap-3 ${
          compact ? 'p-3.5' : 'p-4'
        }`}
      >
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0">
            <Smartphone className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-display font-extrabold text-white truncate">
              Baixar App no Celular
            </div>
            <div className="text-xs text-stone-300 leading-snug">
              Instale em 1 clique e jogue em tela cheia direto da tela inicial.
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleClick}
          className="min-h-[44px] px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-display font-extrabold text-xs flex items-center gap-1.5 shrink-0 whitespace-nowrap shadow-md transition"
        >
          <Download className="w-4 h-4" />
          <span>Baixar Agora</span>
        </button>
      </div>

      <PWAInstallGuideModal
        open={showGuide}
        isIOS={isIOS}
        onClose={() => setShowGuide(false)}
      />
    </>
  );
};
