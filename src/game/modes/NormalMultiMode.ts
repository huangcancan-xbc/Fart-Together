import { GameSnapshot, MatchOutcome, MatchSummary } from '../../types/game';
import { IGameModeModule, ModeDescriptor, MultiplayerTransportStub } from '../../types/mode';
import { LevelDefinition } from '../level/LevelTypes';
import { buildNormalSoloLevel } from '../level/NormalSoloLevel';
import { buildMatchSummary } from '../physics/MatchStats';
import { ReservedMultiplayerTransport } from './ModeContracts';

export class NormalMultiMode implements IGameModeModule {
  readonly descriptor: ModeDescriptor = {
    id: 'normal_multi',
    title: '普通关卡 · 多人',
    subtitle: '2-4只软胶动物同挤一块整冰，默契控气闯过陡坡大滑道',
    playerBadge: '2-4人合作',
    availability: 'reserved',
    accentFrom: '#f472b6',
    accentTo: '#fb923c',
    tagText: '即将开放',
    plannedHighlights: ['同船多点连续喷射', '好友联机房间同步', '结算背锅与拉粑粑榜'],
  };

  createLevel(): LevelDefinition {
    return buildNormalSoloLevel();
  }

  evaluateOutcome(snapshot: GameSnapshot): 'ongoing' | MatchOutcome {
    if (snapshot.raft.zone === 'finish' || snapshot.raft.progress >= 1) return 'victory';
    return 'ongoing';
  }

  buildSummary(snapshot: GameSnapshot, outcome: MatchOutcome): MatchSummary {
    return buildMatchSummary(snapshot, outcome);
  }

  createTransportStub(): MultiplayerTransportStub {
    return new ReservedMultiplayerTransport();
  }
}
