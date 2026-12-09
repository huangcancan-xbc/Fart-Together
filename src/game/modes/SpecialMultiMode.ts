import { GameSnapshot, MatchOutcome, MatchSummary } from '../../types/game';
import { IGameModeModule, ModeDescriptor, MultiplayerTransportStub } from '../../types/mode';
import { LevelDefinition } from '../level/LevelTypes';
import { buildNormalSoloLevel } from '../level/NormalSoloLevel';
import { buildMatchSummary } from '../physics/MatchStats';
import { ReservedMultiplayerTransport } from './ModeContracts';

export class SpecialMultiMode implements IGameModeModule {
  readonly descriptor: ModeDescriptor = {
    id: 'special_multi',
    title: '非普通关卡 · 多人',
    subtitle: '特殊机关地图与多船乱斗派对，把对手撞向深水炸弹和尖刺墙',
    playerBadge: '4-8人派对',
    availability: 'reserved',
    accentFrom: '#a855f7',
    accentTo: '#ec4899',
    tagText: '敬请期待',
    plannedHighlights: ['多艘冰筏同台碰撞', '极夜极光与特殊天气', '趣味派对随机机关'],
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
