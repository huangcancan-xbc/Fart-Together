import { GameSnapshot, MatchOutcome, MatchSummary } from '../../types/game';

export function computeSoloRating(
  outcome: MatchOutcome,
  elapsedTime: number,
  respawnCount: number
): 'S' | 'A' | 'B' | 'C' | 'F' {
  if (outcome !== 'victory') return 'F';
  const timeScore = elapsedTime <= 78 ? 3 : elapsedTime <= 108 ? 2 : elapsedTime <= 145 ? 1 : 0;
  const cleanBonus = respawnCount === 0 ? 1 : 0;
  const total = timeScore + cleanBonus;
  if (total >= 4) return 'S';
  if (total === 3) return 'A';
  if (total === 2) return 'B';
  return 'C';
}

export function buildMatchSummary(snapshot: GameSnapshot, outcome: MatchOutcome): MatchSummary {
  const rating = computeSoloRating(outcome, snapshot.elapsedTime, snapshot.stats.respawnCount);
  const progressPercent = Math.round(snapshot.raft.progress * 100);

  let titleBadge = '极地放屁漂流手';
  let flavorText = '稳稳控气穿过水上冰道！';

  if (outcome === 'exploded') {
    titleBadge = '深水爆破艺术家';
    flavorText = '一屁崩到了漂浮深水炸弹上，整块冰原地烟花开花！';
  } else if (outcome === 'shattered_on_ice') {
    titleBadge = '碎冰光脚滑倒王';
    flavorText = '冰块在冰面上撞得稀碎，光脚原地打转！';
  } else if (outcome === 'frozen') {
    titleBadge = '极品冰棍雕塑';
    flavorText = '整块冰散架扑通落水，瞬间冻成软胶水晶冰棍！';
  } else if (rating === 'S') {
    titleBadge = '零碎冰极地车神';
    flavorText = '一滴未碎丝滑漂移，云霄大滑道与刺墙都拦不住你！';
  } else if (rating === 'A') {
    titleBadge = '控气漂流达人';
    flavorText = '气量与惯性拿捏到位，又稳又快冲过终点！';
  } else if (snapshot.stats.poopCount >= 2) {
    titleBadge = '一路留痕大便王';
    flavorText = `虽然冲过了终点，但赛道上留下了 ${snapshot.stats.poopCount} 坨令人难忘的便便！`;
  } else if (snapshot.stats.respawnCount >= 4) {
    titleBadge = '检查点复活铁人';
    flavorText = `靠着检查点复活了 ${snapshot.stats.respawnCount} 次，终于凭毅力冲过终点！`;
  }

  return {
    modeId: snapshot.modeId,
    animalId: snapshot.player.animalId,
    outcome,
    rating,
    elapsedTime: snapshot.elapsedTime,
    progressPercent,
    activeCheckpointIndex: snapshot.activeCheckpointIndex,
    checkpointCount: snapshot.checkpointCount,
    stats: { ...snapshot.stats },
    titleBadge,
    flavorText,
  };
}
