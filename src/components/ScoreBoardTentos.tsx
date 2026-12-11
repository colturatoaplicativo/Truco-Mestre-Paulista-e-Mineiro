import React from 'react';
import { Modality } from '../types/truco.ts';
import { getMaoEspecialThreshold } from '../engine/trucoRules.ts';

interface ScoreBoardTentosProps {
  scores: [number, number];
  modality: Modality;
  handStake: number;
  team0Label?: string;
  team1Label?: string;
  isMaoDeFerro: boolean;
  activeTeamIndex?: 0 | 1 | null;
}

const BeanCluster: React.FC<{ count: number; colorClass: string }> = ({ count, colorClass }) => {
  const groupsOfFive = Math.floor(count / 5);
  const remainder = count % 5;

  return (
    <div className="flex items-center gap-1.5 flex-wrap" aria-label={`${count} tentos`}>
      {Array.from({ length: groupsOfFive }).map((_, gIdx) => (
        <div
          key={`g_${gIdx}`}
          className="relative flex items-center gap-0.5 px-1 py-0.5 rounded bg-black/30 border border-white/10"
        >
          {Array.from({ length: 4 }).map((__, bIdx) => (
            <span key={bIdx} className={`w-1.5 h-3 rounded-sm ${colorClass}`} />
          ))}
          <span
            className={`absolute left-0.5 right-0.5 top-1/2 h-0.5 -rotate-12 ${colorClass}`}
          />
        </div>
      ))}
      {remainder > 0 && (
        <div className="flex items-center gap-0.5 px-1 py-0.5">
          {Array.from({ length: remainder }).map((_, rIdx) => (
            <span key={rIdx} className={`w-1.5 h-3 rounded-sm ${colorClass}`} />
          ))}
        </div>
      )}
      {count === 0 && <span className="text-[11px] text-stone-500">0</span>}
    </div>
  );
};

export const ScoreBoardTentos: React.FC<ScoreBoardTentosProps> = ({
  scores,
  modality,
  handStake,
  team0Label = 'Nós',
  team1Label = 'Eles',
  isMaoDeFerro,
  activeTeamIndex = null,
}) => {
  const threshold = getMaoEspecialThreshold(modality);
  const t0Special = scores[0] >= threshold && scores[0] < 12 && scores[1] < threshold;
  const t1Special = scores[1] >= threshold && scores[1] < 12 && scores[0] < threshold;

  return (
    <div className="w-full rounded-2xl bg-black/55 backdrop-blur-md border border-white/10 px-3 py-2 flex items-center justify-between gap-2">
      {/* Team 0 */}
      <div
        className={`flex-1 min-w-0 rounded-xl px-1.5 py-0.5 transition-colors ${
          activeTeamIndex === 0 ? 'bg-emerald-500/15 ring-1 ring-emerald-400/40' : ''
        }`}
      >
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-emerald-300 truncate">{team0Label}</span>
          <span className="font-mono-tab text-lg font-bold text-white leading-none">{scores[0]}</span>
          {t0Special && (
            <span className="text-[10px] font-bold text-amber-300 whitespace-nowrap">
              Mão de {threshold}
            </span>
          )}
        </div>
        <div className="mt-1">
          <BeanCluster count={scores[0]} colorClass="bg-emerald-400" />
        </div>
      </div>

      {/* Center Stake */}
      <div className="shrink-0 flex flex-col items-center px-2 border-x border-white/10">
        <span className="text-[10px] text-stone-400 whitespace-nowrap">
          {modality === 'paulista' ? 'Paulista' : 'Mineiro'}
        </span>
        <span className="font-mono-tab text-base font-extrabold text-amber-400 leading-tight whitespace-nowrap">
          {isMaoDeFerro ? 'FERRO' : `${handStake} ${handStake === 1 ? 'tento' : 'tentos'}`}
        </span>
      </div>

      {/* Team 1 */}
      <div
        className={`flex-1 min-w-0 flex flex-col items-end rounded-xl px-1.5 py-0.5 transition-colors ${
          activeTeamIndex === 1 ? 'bg-rose-500/15 ring-1 ring-rose-400/40' : ''
        }`}
      >
        <div className="flex items-center gap-2">
          {t1Special && (
            <span className="text-[10px] font-bold text-amber-300 whitespace-nowrap">
              Mão de {threshold}
            </span>
          )}
          <span className="font-mono-tab text-lg font-bold text-white leading-none">{scores[1]}</span>
          <span className="text-xs font-semibold text-rose-300 truncate">{team1Label}</span>
        </div>
        <div className="mt-1 flex justify-end">
          <BeanCluster count={scores[1]} colorClass="bg-rose-400" />
        </div>
      </div>
    </div>
  );
};
