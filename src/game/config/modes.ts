import { GameModeId } from '../../types/game';
import { IGameModeModule, ModeDescriptor } from '../../types/mode';
import { NormalSoloMode } from '../modes/NormalSoloMode';
import { NormalMultiMode } from '../modes/NormalMultiMode';
import { SpecialMultiMode } from '../modes/SpecialMultiMode';

const modeModules: Record<GameModeId, IGameModeModule> = {
  normal_solo: new NormalSoloMode(),
  normal_multi: new NormalMultiMode(),
  special_multi: new SpecialMultiMode(),
};

export const MODE_LIST: readonly ModeDescriptor[] = [
  modeModules.normal_solo.descriptor,
  modeModules.normal_multi.descriptor,
  modeModules.special_multi.descriptor,
];

export function getModeModule(modeId: GameModeId): IGameModeModule {
  return modeModules[modeId];
}
