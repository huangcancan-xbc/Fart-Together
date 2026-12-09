import React, { useState } from 'react';

interface TouchControlsProps {
  onStickChange: (x: number, z: number) => void;
  onFartChange: (farting: boolean) => void;
}

export const TouchControls: React.FC<TouchControlsProps> = ({
  onStickChange,
  onFartChange,
}) => {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [holding, setHolding] = useState(false);

  const handleStickMove = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width / 2 - 20;
    let dx = touch.clientX - cx;
    let dy = touch.clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy });
    onStickChange(dx / maxR, dy / maxR);
  };

  const resetStick = () => {
    setKnob({ x: 0, y: 0 });
    onStickChange(0, 0);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-20 flex items-end justify-between px-5 md:hidden">
      {/* Left Candy Thumbstick */}
      <div
        onTouchStart={handleStickMove}
        onTouchMove={handleStickMove}
        onTouchEnd={resetStick}
        onTouchCancel={resetStick}
        className="pointer-events-auto w-28 h-28 rounded-full candy-glass flex items-center justify-center touch-none shadow-xl"
      >
        <div
          className="w-12 h-12 rounded-full bg-gradient-to-br from-sky-300 to-blue-500 border-2 border-white shadow-lg"
          style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
        />
      </div>

      {/* Right Instant-Tap & Continuous-Hold Fart Button */}
      <button
        type="button"
        onTouchStart={(e) => {
          e.preventDefault();
          setHolding(true);
          onFartChange(true);
        }}
        onTouchEnd={(e) => {
          e.preventDefault();
          setHolding(false);
          onFartChange(false);
        }}
        onTouchCancel={() => {
          setHolding(false);
          onFartChange(false);
        }}
        className={`pointer-events-auto w-28 h-28 rounded-full border-4 border-white font-black text-sm shadow-2xl flex flex-col items-center justify-center transition ${
          holding
            ? 'bg-gradient-to-br from-amber-300 to-lime-500 text-slate-950 scale-95'
            : 'bg-gradient-to-br from-lime-300 to-emerald-500 text-slate-950'
        }`}
      >
        <span className="text-3xl leading-none mb-1">{holding ? '💨' : '🍑'}</span>
        <span>{holding ? '持续喷屁!' : '点/按放屁'}</span>
      </button>
    </div>
  );
};
