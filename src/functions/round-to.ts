// packages/postcss/src/functions/round-to.ts

/**
 * Rounds a finite number to the specified number of decimal places.
 * Normalizes `-0` to `0` for clean CSS serialization.
 */
export const roundTo = (value: number, precision = 4): number => {
  if (!Number.isFinite(value)) {
    throw new RangeError(`Expected a finite number, received ${value}.`);
  }
  if (!Number.isInteger(precision) || precision < 0 || precision > 100) {
    throw new RangeError(
      `Precision must be an integer between 0 and 100, received ${precision}.`,
    );
  }

  const rounded = Number(value.toFixed(precision));
  return Object.is(rounded, -0) ? 0 : rounded;
};
