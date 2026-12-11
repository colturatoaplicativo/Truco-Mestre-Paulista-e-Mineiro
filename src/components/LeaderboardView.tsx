import React, { useEffect, useMemo, useState } from 'react';
import { Crown, RefreshCw, Trophy, Users } from 'lucide-react';
import { LeaderboardEntry, SocialUserDirectoryItem, UserProfileState } from '../types/truco.ts';
import { AVATAR_OPTIONS, getRankForXp, isCreatorEmail, isProAccount } from '../engine/progression.ts';
import { fetchLeaderboard } from '../services/accountService.ts';
import { CreatorBadge, ProBadge } from './CreatorBadge.tsx';

type SortMetric = 'xp' | 'wins' | 'bestStreak' | 'shutouts' | 'tournamentWins';
type ScopeFilter = 'all' | 'friends';

interface LeaderboardViewProps {
  profile: UserProfileState;
  playerId: string;
  friends: SocialUserDirectoryItem[];
}

export const LeaderboardView: React.FC<LeaderboardViewProps> = ({
  profile,
  playerId,
  friends,
}) => {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [metric, setMetric] = useState<SortMetric>('xp');
  const [scope, setScope] = useState<ScopeFilter>('all');

  const load = async () => {
    setLoading(true);
    const data = await fetchLeaderboard();
    setEntries(data);
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, []);

  const mergedAndSorted = useMemo(() => {
    const selfEntry: LeaderboardEntry = {
      playerId,
      nickname: profile.settings.nickname || 'Você',
      avatarId: profile.settings.avatarId,
      xp: profile.xp,
      rankTitle: profile.activeExclusiveRank || getRankForXp(profile.xp).current.title,
      wins: profile.stats.geral.wins,
      gamesPlayed: profile.stats.geral.gamesPlayed,
      bestStreak: profile.stats.geral.bestStreak,
      shutouts: profile.stats.geral.shutouts,
      tournamentWins: profile.tournamentWins + profile.onlineTournamentWins,
      isPro: isProAccount(profile),
      isCreator: !profile.isGuest && isCreatorEmail(profile.email),
      isSelf: true,
    };

    const friendIds = new Set(friends.map((f) => f.socialId));
    const friendNames = new Set(friends.map((f) => f.nickname.trim().toLowerCase()));

    const byId = new Map<string, LeaderboardEntry>();
    for (const item of entries) {
      const isSelf = item.playerId === playerId;
      const isFriend =
        friendIds.has(item.playerId) || friendNames.has(item.nickname.trim().toLowerCase());
      byId.set(item.playerId, isSelf ? { ...selfEntry, isSelf: true } : { ...item, isFriend });
    }
    if (!byId.has(playerId)) {
      byId.set(playerId, selfEntry);
    }

    let list = Array.from(byId.values());
    if (scope === 'friends') {
      list = list.filter((e) => e.isSelf || e.isFriend);
    }

    list.sort((a, b) => {
      const diff = b[metric] - a[metric];
      if (diff !== 0) return diff;
      return b.xp - a.xp || b.wins - a.wins;
    });

    return list;
  }, [entries, profile, playerId, friends, metric, scope]);

  const myPosition = mergedAndSorted.findIndex((e) => e.isSelf) + 1;
  const getAvatar = (id: string) => AVATAR_OPTIONS.find((a) => a.id === id)?.symbol || '♣️';

  const metricLabel = (e: LeaderboardEntry) => {
    switch (metric) {
      case 'xp':
        return `${e.xp} XP`;
      case 'wins':
        return `${e.wins} vitórias`;
      case 'bestStreak':
        return `Seq. ${e.bestStreak}`;
      case 'shutouts':
        return `${e.shutouts} lavadas`;
      case 'tournamentWins':
        return `${e.tournamentWins} títulos`;
    }
  };

  return (
    <div className="space-y-4">
      <section className="p-4 rounded-2xl bg-[#181b20] border border-amber-400/30 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-amber-400 font-display font-extrabold text-lg">
              <Trophy className="w-5 h-5" />
              <span>Ranking de Jogadores</span>
            </div>
            <p className="text-xs text-stone-400 mt-0.5">
              {myPosition > 0
                ? `Sua posição atual: #${myPosition} de ${mergedAndSorted.length}`
                : 'Classificação por XP, vitórias, sequência e lavadas 12x0.'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void load()}
            aria-label="Atualizar ranking"
            className="min-h-[40px] min-w-[40px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-stone-200 flex items-center justify-center"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        {/* Scope Filter (Global vs Friends) */}
        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-black/45">
          <button
            type="button"
            onClick={() => setScope('all')}
            className={`min-h-[38px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 ${
              scope === 'all' ? 'bg-amber-500 text-stone-950' : 'text-stone-300 hover:text-white'
            }`}
          >
            <Crown className="w-3.5 h-3.5" />
            <span>Global</span>
          </button>
          <button
            type="button"
            onClick={() => setScope('friends')}
            className={`min-h-[38px] rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 ${
              scope === 'friends' ? 'bg-emerald-500 text-stone-950' : 'text-stone-300 hover:text-white'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>Amigos ({friends.length})</span>
          </button>
        </div>

        {/* Metric Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(
            [
              { id: 'xp', label: 'XP Total' },
              { id: 'wins', label: 'Vitórias' },
              { id: 'bestStreak', label: 'Sequência' },
              { id: 'shutouts', label: 'Lavadas 12x0' },
              { id: 'tournamentWins', label: 'Torneios' },
            ] as { id: SortMetric; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMetric(tab.id)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                metric === tab.id
                  ? 'bg-white/15 text-white border border-white/25'
                  : 'bg-black/40 text-stone-400 hover:text-stone-200 border border-white/10'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      {/* Leaderboard List */}
      <section className="rounded-2xl bg-[#181b20] border border-white/10 divide-y divide-white/10 overflow-hidden">
        {loading && entries.length === 0 ? (
          <div className="p-6 text-center text-xs text-stone-400">Carregando ranking...</div>
        ) : mergedAndSorted.length === 0 ? (
          <div className="p-6 text-center text-xs text-stone-400">
            Nenhum jogador encontrado nesta visualização.
          </div>
        ) : (
          mergedAndSorted.slice(0, 50).map((item, idx) => {
            const pos = idx + 1;
            const winRate =
              item.gamesPlayed > 0 ? Math.round((item.wins / item.gamesPlayed) * 100) : 0;
            return (
              <div
                key={item.playerId}
                className={`px-4 py-3 flex items-center justify-between gap-3 ${
                  item.isSelf ? 'bg-emerald-950/35' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-8 h-8 rounded-xl font-mono-tab text-xs font-extrabold flex items-center justify-center shrink-0 ${
                      pos === 1
                        ? 'bg-amber-400 text-stone-950'
                        : pos === 2
                        ? 'bg-stone-300 text-stone-950'
                        : pos === 3
                        ? 'bg-amber-700 text-white'
                        : 'bg-black/45 text-stone-400'
                    }`}
                  >
                    #{pos}
                  </div>
                  <div className="w-10 h-10 rounded-xl bg-black/50 border border-white/10 flex items-center justify-center text-xl shrink-0">
                    {getAvatar(item.avatarId)}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                      <span className="text-sm font-bold text-white truncate">
                        {item.nickname}
                        {item.isSelf ? ' (Você)' : ''}
                      </span>
                      {item.isCreator && <CreatorBadge compact />}
                      {!item.isCreator && item.isPro && <ProBadge compact />}
                    </div>
                    <div className="text-[11px] text-stone-400 truncate">
                      {item.rankTitle} · {item.gamesPlayed} jogos ({winRate}% vit.)
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="font-mono-tab text-sm font-extrabold text-amber-300">
                    {metricLabel(item)}
                  </div>
                  <div className="font-mono-tab text-[10px] text-stone-400">
                    {item.wins}V · {item.shutouts}🧹
                  </div>
                </div>
              </div>
            );
          })
        )}
      </section>
    </div>
  );
};
