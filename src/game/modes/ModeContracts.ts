import { MultiplayerTransportStub } from '../../types/mode';

/**
 * Base reserved transport scaffold for upcoming multiplayer modes.
 * Keeps single-player runtime completely free of networking dependencies
 * while providing a clean, stable extension point for future WebRTC / WebSocket sync.
 */
export class ReservedMultiplayerTransport implements MultiplayerTransportStub {
  readonly connected = false;
  readonly roomCode: string | null = null;

  async connect(_roomCode: string): Promise<void> {
    throw new Error('Multiplayer mode is reserved for upcoming release.');
  }

  disconnect(): void {
    // No-op stub
  }
}
