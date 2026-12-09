import React, { useState } from 'react';
import { Lock, MoveHorizontal, Play, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { ANIMAL_LIST, ANIMAL_PROFILES } from '../game/config/animals';
import { MODE_LIST } from '../game/config/modes';
import { AnimalId, GameModeId } from '../types/game';

interface StartScreenProps {
  selectedMode: GameModeId;
  selectedAnimal: AnimalId;
  muted: boolean;
  onSelectMode: (modeId: GameModeId) => void;
  onSelectAnimal: (animalId: AnimalId) => void;
  onToggleMute: () => void;
  onUiClick?: () => void;
  onStart: () => void;
}

export const StartScreen: React.FC<StartScreenProps> = ({
  selectedMode,
  selectedAnimal,
  muted,
  onSelectMode,
  onSelectAnimal,
  onToggleMute,
  onUiClick,
  onStart,
}) => {
  const [reservedHint, setReservedHint] = useState<string | null>(null);
  const activeAnimal = ANIMAL_PROFILES[selectedAnimal];

  const handleModeClick = (modeId: GameModeId, playable: boolean, title: string) => {
    onUiClick?.();
    if (playable) {
      setReservedHint(null);
      onSelectMode(modeId);
    } else {
      setReservedHint(`「${title}」已预留关卡接口，后续版本开放联机派对！`);
      window.setTimeout(() => setReservedHint(null), 2600);
    }
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3.5 sm:p-6">
      {/* Top Hero Header: Floating Chunky 3D Candy-Sticker Title + Interactive Stage Controls */}
      <div className="flex items-start justify-between gap-3">
        {/* Chunky Toy Logo — floats freely over the sunlit sky without bulky boxes */}
        <div className="pointer-events-auto select-none animate-float origin-top-left">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-gradient-to-r from-sky-500 via-cyan-400 to-emerald-400 border-2 border-white shadow-[0_4px_0_#0369a1,0_8px_16px_rgba(2,132,199,0.35)] mb-1.5">
            <Sparkles className="w-3.5 h-3.5 text-yellow-200 fill-yellow-200" />
            <span className="text-[11px] sm:text-xs font-black tracking-widest text-white candy-logo-sub">
              FARTCTIC · 糖果极地水上乐园
            </span>
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-[1.15rem] bg-gradient-to-br from-cyan-200 via-sky-400 to-blue-600 border-[3px] border-white shadow-[0_5px_0_#075985,0_10px_20px_rgba(7,89,133,0.35)] flex items-center justify-center text-3xl sm:text-4xl animate-sticker shrink-0">
              🧊
            </div>
            <div>
              <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-none candy-logo-text">
                冰块别散架!
              </h1>
              <div className="mt-1.5 inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-900/55 backdrop-blur-md border border-white/60 text-[11px] sm:text-xs font-black text-amber-200 shadow">
                <span>💨 控气喷屁冲刺</span>
                <span className="text-white/50">·</span>
                <span>🧊 整冰一撞即碎 · 检查点复活</span>
              </div>
            </div>
          </div>
        </div>

        {/* Top-Right: Interactive 3D Turntable Hint + Chunky Glossy Mute Toy Button */}
        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-slate-900/45 backdrop-blur-md border-2 border-white/65 text-white text-xs font-black shadow-lg">
            <MoveHorizontal className="w-4 h-4 text-cyan-300" />
            <span>拖动旋转软胶宠物</span>
          </div>

          <button
            type="button"
            onClick={() => {
              onUiClick?.();
              onToggleMute();
            }}
            aria-label={muted ? '开启声音' : '静音'}
            className={`pointer-events-auto jelly-btn w-11 h-11 sm:w-12 sm:h-12 rounded-full flex items-center justify-center border-[3px] border-white transition-transform hover:scale-105 active:translate-y-0.5 ${
              muted
                ? 'bg-gradient-to-b from-rose-400 to-rose-600 shadow-[0_4px_0_#9f1239,0_8px_18px_rgba(225,29,72,0.35)] text-white'
                : 'bg-gradient-to-b from-sky-300 via-cyan-400 to-sky-600 shadow-[0_4px_0_#0369a1,0_8px_18px_rgba(2,132,199,0.35)] text-white'
            }`}
          >
            {muted ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Transient Candy Toast for Reserved Multiplayer Tickets */}
      {reservedHint && (
        <div className="self-center px-5 py-2 rounded-full bg-gradient-to-r from-indigo-600 via-sky-600 to-cyan-500 text-white text-xs sm:text-sm font-black shadow-[0_6px_0_#1e3a8a,0_12px_24px_rgba(15,23,42,0.35)] border-2 border-white animate-bounce">
          ✨ {reservedHint}
        </div>
      )}

      {/* Bottom Waterpark Party Dock (compact on mobile so center 3D hero showcase stays wide open!) */}
      <div className="pointer-events-auto mx-auto w-full max-w-4xl space-y-2 sm:space-y-3">
        {/* Row 1: 3 Waterpark Admission Tickets (Active Hero + 2 Compact Reserved Multiplayer) */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 sm:gap-2.5">
          {MODE_LIST.map((mode) => {
            const isPlayable = mode.availability === 'playable';
            const isSelected = selectedMode === mode.id;

            if (isPlayable) {
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => handleModeClick(mode.id, true, mode.title)}
                  className={`col-span-2 sm:col-span-1 relative text-left rounded-[1.35rem] sm:rounded-[1.5rem] p-2.5 sm:p-3.5 transition-all border-[3px] overflow-hidden ${
                    isSelected
                      ? 'bg-gradient-to-br from-white via-cyan-50 to-emerald-50 border-white shadow-[0_5px_0_#0284c7,0_12px_24px_rgba(2,132,199,0.38)] -translate-y-0.5 ring-2 ring-cyan-300'
                      : 'bg-white/90 border-white/85 hover:bg-white shadow-[0_4px_0_#0369a1]'
                  }`}
                >
                  <div
                    className="absolute top-0 left-0 right-0 h-1.5"
                    style={{
                      background: `linear-gradient(90deg, ${mode.accentFrom}, ${mode.accentTo})`,
                    }}
                  />
                  <div className="flex items-center justify-between gap-2 mb-0.5 sm:mb-1 mt-0.5">
                    <span
                      className="text-[10px] sm:text-[11px] font-black px-2 sm:px-2.5 py-0.5 rounded-full text-white shadow-sm"
                      style={{
                        background: `linear-gradient(135deg, ${mode.accentFrom}, ${mode.accentTo})`,
                      }}
                    >
                      🎢 {mode.playerBadge}
                    </span>
                    <span className="text-[10px] sm:text-[11px] font-black px-2 py-0.5 rounded-full bg-emerald-500 text-white shadow-sm flex items-center gap-1">
                      <Sparkles className="w-3 h-3" />
                      {mode.tagText}
                    </span>
                  </div>
                  <div className="font-black text-slate-900 text-sm sm:text-lg leading-tight">
                    {mode.title}
                  </div>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {mode.plannedHighlights.slice(0, 4).map((tag) => (
                      <span
                        key={tag}
                        className="text-[10px] font-black px-1.5 sm:px-2 py-0.5 rounded-full bg-sky-100/95 text-sky-800 border border-sky-200/80"
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </button>
              );
            }

            return (
              <button
                key={mode.id}
                type="button"
                onClick={() => handleModeClick(mode.id, false, mode.title)}
                className="relative text-left rounded-[1.25rem] sm:rounded-[1.5rem] p-2.5 sm:p-3.5 transition-all border-2 border-white/80 ice-locked-pattern shadow-[0_4px_0_rgba(14,116,144,0.32)] hover:brightness-105 active:translate-y-0.5"
              >
                <div className="flex items-center justify-between gap-1 mb-0.5 sm:mb-1">
                  <span
                    className="text-[10px] sm:text-[11px] font-black px-2 py-0.5 rounded-full text-white/95 shadow-sm truncate"
                    style={{
                      background: `linear-gradient(135deg, ${mode.accentFrom}, ${mode.accentTo})`,
                    }}
                  >
                    {mode.playerBadge}
                  </span>
                  <span className="text-[9px] sm:text-[10px] font-black px-1.5 sm:px-2 py-0.5 rounded-full bg-slate-800/75 text-amber-200 flex items-center gap-0.5 shrink-0">
                    <Lock className="w-2.5 h-2.5 sm:w-3 sm:h-3" />
                    {mode.tagText}
                  </span>
                </div>
                <div className="font-black text-slate-800 text-xs sm:text-base truncate">{mode.title}</div>
                <div className="hidden sm:line-clamp-2 text-[11px] font-bold text-slate-600 leading-snug mt-0.5">
                  {mode.subtitle}
                </div>
              </button>
            );
          })}
        </div>

        {/* Row 2: Soft-Vinyl Animal Selector + Active Personality Pill + Giant Bouncy Jelly CTA */}
        <div className="candy-glass rounded-[1.55rem] sm:rounded-[1.85rem] p-2 sm:p-3 flex flex-col md:flex-row items-center justify-between gap-2 sm:gap-3">
          <div className="flex flex-col items-center md:items-start gap-1 w-full md:w-auto">
            <div className="grid grid-cols-4 sm:flex sm:items-center gap-1.5 sm:gap-2 w-full sm:w-auto">
              {ANIMAL_LIST.map((animal) => {
                const active = selectedAnimal === animal.id;
                return (
                  <button
                    key={animal.id}
                    type="button"
                    onClick={() => onSelectAnimal(animal.id)}
                    className={`relative px-1.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl sm:rounded-2xl flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1.5 font-black text-[11px] sm:text-sm transition-all border-[2.5px] ${
                      active
                        ? 'text-slate-950 scale-[1.03] -translate-y-0.5 bg-white'
                        : 'bg-white/65 text-slate-700 border-white/75 hover:bg-white/95'
                    }`}
                    style={
                      active
                        ? {
                            borderColor: animal.cardColor,
                            boxShadow: `0 4px 0 ${animal.cardColor}, 0 8px 16px rgba(15,23,42,0.14)`,
                          }
                        : undefined
                    }
                  >
                    <span className="text-lg sm:text-xl leading-none">{animal.emoji}</span>
                    <span className="truncate max-w-full">{animal.name}</span>
                  </button>
                );
              })}
            </div>

            <div className="text-[11px] sm:text-xs font-extrabold text-sky-900/85 px-2 flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-full shrink-0"
                style={{ backgroundColor: activeAnimal.cardColor }}
              />
              <span className="truncate">
                {activeAnimal.nickname} · {activeAnimal.tagline}
              </span>
            </div>
          </div>

          <button
            id="start"
            type="button"
            onClick={() => {
              onUiClick?.();
              onStart();
            }}
            className="jelly-btn w-full md:w-auto px-8 sm:px-10 py-3 sm:py-4 rounded-[1.35rem] sm:rounded-[1.45rem] bg-gradient-to-b from-lime-300 via-emerald-400 to-teal-500 hover:brightness-105 active:translate-y-1 text-slate-950 font-black text-base sm:text-xl border-[3px] border-white shadow-[0_6px_0_#047857,0_14px_28px_rgba(16,185,129,0.48)] flex items-center justify-center gap-2 transition shrink-0"
          >
            <Play className="w-5 h-5 sm:w-6 sm:h-6 fill-slate-950" />
            <span>出发！放屁滑冰</span>
          </button>
        </div>
      </div>
    </div>
  );
};
