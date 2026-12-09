import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { GameEngine } from './game/GameEngine';
import { AnimalId, GameModeId, GamePhase, GameSnapshot, MatchSummary } from './types/game';
import { GameHud } from './ui/GameHud';
import { StartScreen } from './ui/StartScreen';

// Lazy-load secondary modal & touch overlay chunks so initial Lobby startup stays ultra-fast!
const ResultModal = lazy(() => import('./ui/ResultModal').then((m) => ({ default: m.ResultModal })));
const TouchControls = lazy(() => import('./ui/TouchControls').then((m) => ({ default: m.TouchControls })));

export const App: React.FC = () => {
  const [phase, setPhase] = useState<GamePhase>('lobby');
  const [selectedMode, setSelectedMode] = useState<GameModeId>('normal_solo');
  const [selectedAnimal, setSelectedAnimal] = useState<AnimalId>('penguin');
  const [muted, setMuted] = useState(false);
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const [callout, setCallout] = useState<string | null>(null);
  const [summary, setSummary] = useState<MatchSummary | null>(null);

  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  useEffect(() => {
    if (!canvasHostRef.current) return;

    const engine = new GameEngine(canvasHostRef.current, {
      onPhaseChange: (nextPhase) => {
        setPhase(nextPhase);
        if (nextPhase === 'lobby' || nextPhase === 'countdown') {
          setSummary(null);
        }
      },
      onHudUpdate: (snap, msg) => {
        setSnapshot(snap);
        setCallout(msg);
      },
      onMatchEnd: (res) => {
        setSummary(res);
      },
    });
    engineRef.current = engine;
    void engine.mount('penguin');

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleSelectAnimal = (animalId: AnimalId) => {
    setSelectedAnimal(animalId);
    engineRef.current?.setAnimal(animalId);
  };

  const handleStart = () => {
    engineRef.current?.playUiPop();
    setSummary(null);
    void engineRef.current?.startMatch(selectedMode, selectedAnimal);
  };

  const handleToggleMute = () => {
    if (engineRef.current) {
      setMuted(engineRef.current.toggleMute());
    }
  };

  const handleGoHome = () => {
    engineRef.current?.playUiPop();
    setSummary(null);
    engineRef.current?.returnToLobby();
  };

  const handleUiClick = () => {
    engineRef.current?.playUiPop();
  };

  const isRunActive = phase === 'countdown' || phase === 'playing';

  return (
    <div className="w-full h-full relative overflow-hidden bg-sky-300">
      {/* Persistent Full-Bleed 3D Candy Waterpark Stage */}
      <div ref={canvasHostRef} className="w-full h-full" />

      {phase === 'lobby' && (
        <StartScreen
          selectedMode={selectedMode}
          selectedAnimal={selectedAnimal}
          muted={muted}
          onSelectMode={setSelectedMode}
          onSelectAnimal={handleSelectAnimal}
          onToggleMute={handleToggleMute}
          onUiClick={handleUiClick}
          onStart={handleStart}
        />
      )}

      {phase !== 'lobby' && (
        <GameHud
          snapshot={snapshot}
          callout={callout}
          muted={muted}
          onToggleMute={handleToggleMute}
          onRestart={handleStart}
          onGoHome={handleGoHome}
        />
      )}

      <Suspense fallback={null}>
        {isRunActive && (
          <TouchControls
            onStickChange={(x, z) => engineRef.current?.setVirtualStick(x, z)}
            onFartChange={(farting) => engineRef.current?.setVirtualFarting(farting)}
          />
        )}

        {(phase === 'victory' || phase === 'frozen_gameover') && summary && (
          <ResultModal summary={summary} onReplay={handleStart} onGoHome={handleGoHome} />
        )}
      </Suspense>
    </div>
  );
};

export default App;
