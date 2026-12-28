// packages/postcss/src/functions/fluid.ts

import { roundTo } from "./round-to.js";
import { assertCssUnit, pxToUnit, type CssUnit } from "./units.js";

export const DEFAULT_MIN_VIEWPORT = 400;
export const DEFAULT_MAX_VIEWPORT = 1400;
export const DEFAULT_OUTPUT_UNIT: CssUnit = "rem";

export interface FluidOptions {
  /** Output unit for `clamp()` bounds and intercept. Defaults to `"rem"`. */
  readonly outputUnit?: CssUnit;
  /** Minimum viewport width in `px`. Defaults to `400`. */
  readonly minViewport?: number;
  /** Maximum viewport width in `px`. Defaults to `1400`. */
  readonly maxViewport?: number;
}

export interface ResolvedFluidOptions {
  readonly outputUnit: CssUnit;
  readonly minViewport: number;
  readonly maxViewport: number;
}

export const resolveFluidOptions = (
  options: FluidOptions = {},
): ResolvedFluidOptions => {
  if (
    typeof options !== "object" ||
    options === null ||
    Array.isArray(options)
  ) {
    throw new TypeError("Fluid options must be a plain object.");
  }

  const {
    outputUnit = DEFAULT_OUTPUT_UNIT,
    minViewport = DEFAULT_MIN_VIEWPORT,
    maxViewport = DEFAULT_MAX_VIEWPORT,
  } = options;

  assertCssUnit(outputUnit);

  if (!Number.isFinite(minViewport) || minViewport <= 0) {
    throw new RangeError(
      `minViewport must be a positive finite number in px, received ${minViewport}.`,
    );
  }

  if (!Number.isFinite(maxViewport) || maxViewport <= 0) {
    throw new RangeError(
      `maxViewport must be a positive finite number in px, received ${maxViewport}.`,
    );
  }

  if (minViewport >= maxViewport) {
    throw new RangeError(
      `maxViewport (${maxViewport}) must be greater than minViewport (${minViewport}) in px.`,
    );
  }

  return { outputUnit, minViewport, maxViewport };
};

export const fluid = (
  minValuePx: number,
  maxValuePx: number,
  options?: FluidOptions,
): string => {
  const { outputUnit, minViewport, maxViewport } = resolveFluidOptions(options);

  if (!Number.isFinite(minValuePx) || minValuePx < 0) {
    throw new RangeError(
      `minValuePx must be a non-negative finite number in px, received ${minValuePx}.`,
    );
  }

  if (!Number.isFinite(maxValuePx) || maxValuePx < 0) {
    throw new RangeError(
      `maxValuePx must be a non-negative finite number in px, received ${maxValuePx}.`,
    );
  }

  if (minValuePx >= maxValuePx) {
    throw new RangeError(
      `maxValuePx (${maxValuePx}) must be greater than minValuePx (${minValuePx}) in px.`,
    );
  }

  const slope = (maxValuePx - minValuePx) / (maxViewport - minViewport);
  const intercept = minValuePx - slope * minViewport;

  const min = pxToUnit(minValuePx, outputUnit);
  const max = pxToUnit(maxValuePx, outputUnit);
  const vwPart = `${roundTo(slope * 100)}vw`;
  const interceptUnit = pxToUnit(intercept, outputUnit);
  const preferred =
    interceptUnit === `0${outputUnit}` ? vwPart : `${interceptUnit} + ${vwPart}`;

  return `clamp(${min}, ${preferred}, ${max})`;
};
