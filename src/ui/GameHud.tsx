import React from 'react';
import { Flag, Home, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { ANIMAL_PROFILES } from '../game/config/animals';
import { ZONE_PHYSICS } from '../game/config/constants';
import { GameSnapshot } from '../types/game';

interface GameHudProps {
  snapshot: GameSnapshot | null;
  callout: string | null;
  muted: boolean;
  onToggleMute: () => void;
  onRestart: () => void;
  onGoHome: () => void;
}

function formatClock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  const cs = Math.floor((seconds % 1) * 100);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}

export const GameHud: React.FC<GameHudProps> = ({
  snapshot,
  callout,
  muted,
  onToggleMute,
  onRestart,
  onGoHome,
}) => {
  if (!snapshot) return null;

  const {
    raft,
    player,
    phase,
    elapsedTime,
    countdown,
    stats,
    activeCheckpointIndex,
    checkpointCount,
    checkpointProgresses,
  } = snapshot;
  const profile = ANIMAL_PROFILES[player.animalId];
  const zoneInfo = ZONE_PHYSICS[raft.zone];
  const sectionText = raft.sectionLabel || zoneInfo.label;
  const progressPct = Math.max(0, Math.min(100, raft.progress * 100));
  const gasPct = Math.max(0, Math.min(100, player.gasEnergy * 100));
  const lowGas = player.gasEnergy <= 0.28 || player.exhausted;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3 sm:p-4">
      {/* Top Bar: Progress Track with Sparse Checkpoint Tick Marks + Status Pills */}
      <div className="space-y-2">
        <div className="relative w-full max-w-3xl mx-auto h-4 rounded-full bg-slate-900/65 border-2 border-white/90 shadow-lg overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-sky-400 via-cyan-300 to-lime-300 transition-all duration-75"
            style={{ width: `${progressPct}%` }}
          />
          {/* Checkpoint tick markers along progress track */}
          {checkpointProgresses.map((cpProg, idx) => {
            const reached = activeCheckpointIndex >= idx + 1;
            return (
              <span
                key={idx}
                className={`absolute top-0 bottom-0 w-1 -translate-x-1/2 ${
                  reached ? 'bg-amber-300 shadow-[0_0_6px_#fde047]' : 'bg-white/70'
                }`}
                style={{ left: `${cpProg * 100}%` }}
              />
            );
          })}
          <div
            className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 text-sm drop-shadow"
            style={{ left: `clamp(14px, ${progressPct}%, calc(100% - 14px))` }}
          >
            {profile.emoji}
          </div>
          <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px]">🏁</span>
        </div>

        <div className="flex items-start justify-between gap-1.5 sm:gap-2 max-w-5xl mx-auto w-full">
          {/* Left: Single Ice Block Status + Remaining Gas Energy Tank (drains on fart, regens over time!) */}
          <div className="candy-glass rounded-2xl px-2.5 sm:px-3 py-1.5 sm:py-2 space-y-1.5 shrink-0 min-w-[152px] sm:min-w-[184px]">
            <div className="flex items-center justify-between gap-1.5">
              <span
                className={`inline-flex items-center gap-1 text-[10px] sm:text-[11px] font-black px-2 py-0.5 rounded-full border ${
                  raft.shattered
                    ? 'bg-rose-500/20 text-rose-700 border-rose-400 animate-pulse'
                    : player.invulnTimer > 0
                      ? 'bg-amber-400/25 text-amber-800 border-amber-400'
                      : 'bg-cyan-400/20 text-sky-900 border-cyan-400/70'
                }`}
              >
                {raft.shattered ? '💥 冰块碎裂' : player.invulnTimer > 0 ? '✨ 复活保护' : '🧊 整冰完好'}
              </span>

              <span className="inline-flex items-center gap-0.5 text-[10px] sm:text-[11px] font-black text-amber-700 bg-amber-100/90 px-1.5 py-0.5 rounded-full border border-amber-300/80">
                <Flag className="w-2.5 h-2.5" />
                {activeCheckpointIndex}/{checkpointCount}
              </span>
            </div>

            {/* Remaining Gas Energy Tank */}
            <div className="space-y-0.5">
              <div className="flex items-center justify-between text-[10px] font-black">
                <span
                  className={
                    player.exhausted
                      ? 'text-rose-600 animate-pulse'
                      : player.thrustTier === 3
                        ? 'text-fuchsia-600'
                        : 'text-slate-700'
                  }
                >
                  {player.exhausted
                    ? '😮‍💨 气量恢复中...'
                    : player.isFarting
                      ? player.thrustTier === 3
                        ? '🔥 大喷冲刺!'
                        : player.thrustTier === 2
                          ? '💨 中喷巡航'
                          : '💨 轻喷微调'
                      : `💨 气量 ${Math.round(gasPct)}%`}
                </span>
                <div className="flex items-center gap-1">
                  {stats.poopCount > 0 && (
                    <span className="px-1.5 rounded-full bg-amber-900/15 text-amber-900 font-black">
                      💩×{stats.poopCount}
                    </span>
                  )}
                  {stats.respawnCount > 0 && (
                    <span className="px-1.5 rounded-full bg-sky-900/10 text-sky-900 font-black">
                      🔄{stats.respawnCount}
                    </span>
                  )}
                </div>
              </div>
              <div className="relative w-full h-2.5 sm:h-3 rounded-full bg-slate-900/20 overflow-hidden border border-white/75">
                <div
                  className={`h-full rounded-full transition-all duration-75 ${
                    player.exhausted
                      ? 'bg-gradient-to-r from-rose-500 to-orange-400 animate-pulse'
                      : player.thrustTier === 3
                        ? 'bg-gradient-to-r from-amber-400 via-pink-500 to-fuchsia-500'
                        : lowGas
                          ? 'bg-gradient-to-r from-amber-400 to-orange-500'
                          : 'bg-gradient-to-r from-emerald-500 via-lime-400 to-green-300'
                  }`}
                  style={{ width: `${gasPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Center: Clean Stopwatch + Live Dynamic Course Section Pill */}
          <div className="flex flex-col items-center gap-1 min-w-0">
            <div className="bg-slate-900/80 text-white px-3 sm:px-4 py-1 rounded-full border-2 border-white/85 shadow-lg font-mono font-black text-xs sm:text-sm tracking-wider whitespace-nowrap">
              {formatClock(elapsedTime)}
            </div>
            <span
              className="text-[10px] sm:text-[11px] font-black px-2.5 py-0.5 rounded-full text-white border border-white/75 shadow whitespace-nowrap max-w-[170px] sm:max-w-none truncate"
              style={{ backgroundColor: zoneInfo.accentHex }}
            >
              {sectionText} · {Math.round(raft.speed * 5.6)} km/h
            </span>
          </div>

          {/* Right: 3 Crisp Icon Buttons */}
          <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onToggleMute}
              title={muted ? '开启声音' : '静音'}
              className="candy-glass w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center text-slate-800 hover:scale-105 active:scale-95 transition"
            >
              {muted ? <VolumeX className="w-4 h-4 text-rose-500" /> : <Volume2 className="w-4 h-4 text-sky-600" />}
            </button>
            <button
              type="button"
              onClick={onRestart}
              title="重新开始 (R)"
              className="candy-glass w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center text-slate-800 hover:scale-105 active:scale-95 transition"
            >
              <RotateCcw className="w-4 h-4 text-emerald-600" />
            </button>
            <button
              type="button"
              onClick={onGoHome}
              title="返回首页"
              className="candy-glass w-8 h-8 sm:w-9 sm:h-9 rounded-xl flex items-center justify-center text-slate-800 hover:scale-105 active:scale-95 transition"
            >
              <Home className="w-4 h-4 text-slate-700" />
            </button>
          </div>
        </div>
      </div>

      {/* Center: Countdown / Transient Feedback Callout / Pre-Respawn Banner */}
      <div className="flex flex-col items-center justify-center gap-3">
        {phase === 'countdown' && countdown > 0 && (
          <div className="text-7xl sm:text-8xl font-black text-amber-300 drop-shadow-[0_6px_0_rgba(12,74,110,0.95)] animate-bounce">
            {Math.ceil(countdown)}
          </div>
        )}

        {callout && (
          <div className="px-5 py-2 rounded-full bg-slate-900/85 text-white font-black text-sm sm:text-base border-2 border-amber-300 shadow-xl text-center max-w-[90vw]">
            {callout}
          </div>
        )}

        {phase === 'playing' && player.failureReason === 'exploded' && (
          <div className="px-6 py-2.5 rounded-full bg-gradient-to-r from-rose-600 to-orange-500 text-white font-black text-base sm:text-lg border-2 border-amber-200 shadow-2xl animate-pulse">
            💥 踩到深水炸弹炸飞！马上从最近检查点复活...
          </div>
        )}

        {phase === 'playing' && player.failureReason === 'shattered_on_ice' && (
          <div className="px-6 py-2.5 rounded-full bg-gradient-to-r from-indigo-600 to-sky-500 text-white font-black text-base sm:text-lg border-2 border-white shadow-2xl animate-pulse">
            🧊 整块冰在冰面碎光啦！马上从最近检查点复活...
          </div>
        )}

        {phase === 'playing' && player.failureReason === 'frozen' && (
          <div className="px-6 py-2.5 rounded-full bg-sky-500/95 text-white font-black text-base sm:text-lg border-2 border-white shadow-2xl animate-pulse">
            ❄️ 掉进冰水冻成冰块！马上从最近检查点复活...
          </div>
        )}
      </div>

      {/* Bottom: Compact Auto-Fading Controls Tip (Desktop) */}
      <div className="hidden md:flex justify-center">
        <div
          className={`bg-slate-900/70 backdrop-blur-md text-white/95 rounded-full px-4 py-1.5 text-xs font-bold border border-white/25 transition-opacity duration-500 ${
            stats.fartCount >= 4 ? 'opacity-45 hover:opacity-95' : 'opacity-95'
          }`}
        >
          <span className="text-sky-300 font-black">WASD / 方向键</span> 转向 ·{' '}
          <span className="text-lime-300 font-black">单点 / 长按 空格或左键</span> 消耗气量喷屁（随时间恢复，用尽生便便 💩）·{' '}
          <span className="text-amber-300 font-black">R</span> 重开
        </div>
      </div>
    </div>
  );
};
