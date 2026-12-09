import { GameSnapshot, MatchOutcome, MatchSummary } from '../../types/game';
import { IGameModeModule, ModeDescriptor } from '../../types/mode';
import { LevelDefinition } from '../level/LevelTypes';
import { buildNormalSoloLevel } from '../level/NormalSoloLevel';
import { buildMatchSummary } from '../physics/MatchStats';

export class NormalSoloMode implements IGameModeModule {
  readonly descriptor: ModeDescriptor = {
    id: 'normal_solo',
    title: '普通关卡 · 单人',
    subtitle: '起点圆湖启航 · 云霄陡坡大滑道 · 墙刺与睡觉海象群 · 检查点复活闯关',
    playerBadge: '1人闯关',
    availability: 'playable',
    accentFrom: '#0ea5e9',
    accentTo: '#10b981',
    tagText: '立即开滑',
    plannedHighlights: ['起点小圆湖', '陡坡大滑道', '一撞即碎检查点', '睡觉海象群'],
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
}
