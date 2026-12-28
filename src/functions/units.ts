// packages/postcss/src/functions/units.ts

import { roundTo } from "./round-to.js";

export type CssUnit = "px" | "rem";

const PX_PER_REM = 16;

export function assertCssUnit(unit: unknown): asserts unit is CssUnit {
  if (unit !== "px" && unit !== "rem") {
    throw new RangeError(
      `Invalid outputUnit "${String(unit)}". Expected "px" or "rem".`,
    );
  }
}

export const pxToUnit = (
  pxValue: number,
  outputUnit: CssUnit = "rem",
  precision?: number,
): string => {
  assertCssUnit(outputUnit);
  const converted = outputUnit === "rem" ? pxValue / PX_PER_REM : pxValue;
  return `${roundTo(converted, precision)}${outputUnit}`;
};
