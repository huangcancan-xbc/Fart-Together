import { AnimalId, GameModeId, GameSnapshot, MatchOutcome, MatchSummary } from './game';
import { LevelDefinition } from '../game/level/LevelTypes';

export type ModeAvailability = 'playable' | 'reserved';

export interface ModeDescriptor {
  id: GameModeId;
  title: string;
  subtitle: string;
  playerBadge: string;
  availability: ModeAvailability;
  accentFrom: string;
  accentTo: string;
  tagText: string;
  plannedHighlights: string[];
}

export interface ModeLaunchOptions {
  animalId: AnimalId;
  /** Reserved for future multiplayer room join/host metadata. */
  roomCode?: string;
  maxPlayers?: number;
}

/**
 * Reserved network sync contract for upcoming multiplayer modes
 * (normal_multi & special_multi) without coupling solo physics to networking.
 */
export interface MultiplayerTransportStub {
  readonly connected: boolean;
  readonly roomCode: string | null;
  connect(roomCode: string): Promise<void>;
  disconnect(): void;
}

export interface IGameModeModule {
  readonly descriptor: ModeDescriptor;
  createLevel(): LevelDefinition;
  evaluateOutcome(snapshot: GameSnapshot): 'ongoing' | MatchOutcome;
  buildSummary(snapshot: GameSnapshot, outcome: MatchOutcome): MatchSummary;
  /** Optional future multiplayer transport hook. */
  createTransportStub?(): MultiplayerTransportStub;
}
