import React from 'react';
import { Flame, Home, RotateCcw, ShieldAlert, Snowflake, Trophy } from 'lucide-react';
import { ANIMAL_PROFILES } from '../game/config/animals';
import { MatchOutcome, MatchSummary } from '../types/game';

interface ResultModalProps {
  summary: MatchSummary;
  onReplay: () => void;
  onGoHome: () => void;
}

const OUTCOME_THEME: Record<
  MatchOutcome,
  {
    gradient: string;
    eyebrow: string;
    heading: string;
    iconEmoji: string;
    badge: string;
    cardTint: string;
  }
> = {
  victory: {
    gradient: 'bg-gradient-to-br from-amber-400 via-orange-400 to-pink-500',
    eyebrow: 'STAGE CLEAR',
    heading: '成功冲过终点！',
    iconEmoji: '🏆',
    badge: 'S',
    cardTint: 'bg-amber-50/90 border-amber-200 text-amber-950',
  },
  exploded: {
    gradient: 'bg-gradient-to-br from-rose-600 via-orange-500 to-amber-500',
    eyebrow: 'BOOM! MINE HIT',
    heading: '踩到水雷炸飞啦！',
    iconEmoji: '💥',
    badge: '💣',
    cardTint: 'bg-rose-50/90 border-rose-200 text-rose-950',
  },
  shattered_on_ice: {
    gradient: 'bg-gradient-to-br from-indigo-600 via-sky-600 to-cyan-500',
    eyebrow: 'ICE SHATTERED',
    heading: '冰块彻底散架啦！',
    iconEmoji: '🧊',
    badge: '💔',
    cardTint: 'bg-indigo-50/90 border-indigo-200 text-indigo-950',
  },
  frozen: {
    gradient: 'bg-gradient-to-br from-sky-500 via-cyan-500 to-blue-700',
    eyebrow: 'FROZEN GAME OVER',
    heading: '冻成大冰块啦！',
    iconEmoji: '❄️',
    badge: '❄️',
    cardTint: 'bg-sky-50/90 border-sky-200 text-sky-950',
  },
};

export const ResultModal: React.FC<ResultModalProps> = ({ summary, onReplay, onGoHome }) => {
  const isVictory = summary.outcome === 'victory';
  const profile = ANIMAL_PROFILES[summary.animalId];
  const theme = OUTCOME_THEME[summary.outcome];

  const renderEyebrowIcon = () => {
    if (summary.outcome === 'victory') return <Trophy className="w-3.5 h-3.5" />;
    if (summary.outcome === 'exploded') return <Flame className="w-3.5 h-3.5" />;
    if (summary.outcome === 'shattered_on_ice') return <ShieldAlert className="w-3.5 h-3.5" />;
    return <Snowflake className="w-3.5 h-3.5" />;
  };

  return (
    <div className="fixed inset-0 z-30 bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-white/95 rounded-[2rem] border-4 border-white shadow-2xl overflow-hidden">
        <div className={`px-6 py-5 text-white relative ${theme.gradient}`}>
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-14 h-14 rounded-2xl bg-white/25 backdrop-blur flex items-center justify-center text-3xl border-2 border-white/60 shadow-inner">
                {isVictory ? profile.emoji : theme.iconEmoji}
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-wider text-white/90">
                  {renderEyebrowIcon()}
                  {theme.eyebrow}
                </div>
                <h2 className="text-2xl font-black drop-shadow-sm">{theme.heading}</h2>
              </div>
            </div>

            <div className="w-14 h-14 rounded-2xl bg-white text-slate-900 font-black text-3xl flex items-center justify-center shadow-lg border-2 border-amber-200">
              {isVictory ? summary.rating : theme.badge}
            </div>
          </div>
        </div>

        <div className="p-6 space-y-5">
          <div className={`rounded-2xl border px-4 py-3 text-center ${theme.cardTint}`}>
            <div className="font-black text-base">
              {profile.emoji} {summary.titleBadge}
            </div>
            <p className="text-xs font-semibold opacity-80 mt-1">{summary.flavorText}</p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-center">
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3">
              <div className="text-[11px] font-bold text-slate-500">本局用时</div>
              <div className="text-lg font-black text-slate-900 font-mono">
                {summary.elapsedTime.toFixed(2)}s
              </div>
            </div>
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3">
              <div className="text-[11px] font-bold text-slate-500">检查点复活次数</div>
              <div className="text-lg font-black text-sky-600">{summary.stats.respawnCount} 次</div>
            </div>
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3">
              <div className="text-[11px] font-bold text-slate-500">极速 / 海象连弹</div>
              <div className="text-lg font-black text-cyan-600">
                {summary.stats.peakSpeedKmh} km/h
                {summary.stats.walrusComboBest >= 2 && (
                  <span className="text-amber-500 text-sm"> · 🦭×{summary.stats.walrusComboBest}</span>
                )}
              </div>
            </div>
            <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-3">
              <div className="text-[11px] font-bold text-slate-500">放屁 / 诞生便便</div>
              <div className="text-lg font-black text-emerald-600">
                {summary.stats.fartCount} /{' '}
                <span className="text-amber-700">💩{summary.stats.poopCount}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onGoHome}
              className="flex-1 py-3.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-black text-sm border-2 border-slate-200 shadow-[0_4px_0_#cbd5e1] active:translate-y-0.5 flex items-center justify-center gap-1.5 transition"
            >
              <Home className="w-4 h-4" /> 返回首页
            </button>
            <button
              type="button"
              onClick={onReplay}
              className="jelly-btn flex-[1.5] py-3.5 rounded-2xl bg-gradient-to-b from-lime-300 via-emerald-400 to-teal-500 hover:brightness-105 active:translate-y-0.5 text-slate-950 font-black text-base border-[2.5px] border-white shadow-[0_5px_0_#047857] flex items-center justify-center gap-1.5 transition"
            >
              <RotateCcw className="w-4 h-4" /> 再来一局
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
