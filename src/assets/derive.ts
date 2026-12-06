import type { IDerivedValues } from '../config/interfaces.ts';
import { DERIVED } from '../config/constants.ts';

export interface IDeriveInput {
  /** Bounding radii of every non-terrain object. */
  objectRadii: readonly number[];
  shipRadius: number;
  /** Bounding radii of everything the ship can collide with. */
  hazardRadii: readonly number[];
  /** Tail model's footprint length along its forward (x) axis. */
  tailLength: number;
}

/** Values that depend on the models' sizes, so changing a model updates them automatically. */
export function deriveGlobals(input: IDeriveInput, tuning: Record<keyof typeof DERIVED, number> = DERIVED): IDerivedValues {
  const maxObject = Math.max(0, ...input.objectRadii);
  const maxHazard = Math.max(0, ...input.hazardRadii);
  return {
    hiddenMargin: maxObject + tuning.shadowOffset + tuning.perspectiveSlack,
    snakeSpacing: input.tailLength * tuning.snakeSpacingFactor,
    respawnSafeDistance: input.shipRadius + maxHazard + tuning.respawnClearance,
  };
}
