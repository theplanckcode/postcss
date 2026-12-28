// packages/postcss/src/functions/functions.test.ts

import { describe, expect, it } from "vitest";
import {
  fluid,
  pxToUnit,
  roundTo,
  type CssUnit,
  type FluidOptions,
} from "./index.js";

describe("roundTo", () => {
  it("rounds numbers to default (4) and custom precisions", () => {
    expect(roundTo(1.23456)).toBe(1.2346);
    expect(roundTo(1.23454)).toBe(1.2345);
    expect(roundTo(1.23456, 2)).toBe(1.23);
    expect(roundTo(1.6, 0)).toBe(2);
    expect(roundTo(1.5, 4)).toBe(1.5);
  });

  it("normalizes -0 to 0", () => {
    expect(Object.is(roundTo(-0), 0)).toBe(true);
    expect(Object.is(roundTo(-0.00001, 4), 0)).toBe(true);
  });

  it.each([Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])(
    "throws RangeError for non-finite value %s",
    (value) => {
      expect(() => roundTo(value)).toThrow(RangeError);
    },
  );

  it.each([-1, 101, 1.5, Number.NaN, Number.POSITIVE_INFINITY])(
    "throws RangeError for invalid precision %s",
    (precision) => {
      expect(() => roundTo(1.23, precision)).toThrow(RangeError);
    },
  );
});

describe("pxToUnit", () => {
  it("converts px to rem by default (16px base) and supports px output", () => {
    expect(pxToUnit(16)).toBe("1rem");
    expect(pxToUnit(24)).toBe("1.5rem");
    expect(pxToUnit(10)).toBe("0.625rem");
    expect(pxToUnit(16, "px")).toBe("16px");
    expect(pxToUnit(16.12345, "px", 2)).toBe("16.12px");
    expect(pxToUnit(-0.00001, "rem")).toBe("0rem");
  });

  it("throws RangeError for invalid outputUnit", () => {
    expect(() => pxToUnit(16, "em" as CssUnit)).toThrow(RangeError);
  });
});

describe("fluid", () => {
  it("generates clamp() in rem by default across 400px–1400px", () => {
    expect(fluid(16, 32)).toBe("clamp(1rem, 0.6rem + 1.6vw, 2rem)");
  });

  it("generates clamp() in px when outputUnit is 'px'", () => {
    expect(fluid(16, 32, { outputUnit: "px" })).toBe(
      "clamp(16px, 9.6px + 1.6vw, 32px)",
    );
  });

  it("supports full and partial viewport overrides", () => {
    expect(fluid(16, 64, { minViewport: 600, maxViewport: 1200 })).toBe(
      "clamp(1rem, -2rem + 8vw, 4rem)",
    );
    expect(
      fluid(16, 64, { outputUnit: "px", minViewport: 600, maxViewport: 1200 }),
    ).toBe("clamp(16px, -32px + 8vw, 64px)");
    expect(fluid(16, 32, { maxViewport: 1200 })).toBe(
      "clamp(1rem, 0.5rem + 2vw, 2rem)",
    );
    expect(fluid(16, 32, { minViewport: 360, maxViewport: 1160 })).toBe(
      "clamp(1rem, 0.55rem + 2vw, 2rem)",
    );
  });

  it("omits zero intercept term in both rem and px", () => {
    expect(fluid(16, 56)).toBe("clamp(1rem, 4vw, 3.5rem)");
    expect(fluid(16, 56, { outputUnit: "px" })).toBe(
      "clamp(16px, 4vw, 56px)",
    );
    expect(fluid(16, 48, { minViewport: 400, maxViewport: 1200 })).toBe(
      "clamp(1rem, 4vw, 3rem)",
    );
  });

  it("handles negative intercepts and minValuePx = 0 cleanly", () => {
    expect(fluid(16, 100)).toBe("clamp(1rem, -1.1rem + 8.4vw, 6.25rem)");
    expect(fluid(16, 100, { outputUnit: "px" })).toBe(
      "clamp(16px, -17.6px + 8.4vw, 100px)",
    );
    expect(fluid(0, 100)).toBe("clamp(0rem, -2.5rem + 10vw, 6.25rem)");
  });

  it.each([
    [-1, 32],
    [16, -32],
    [32, 32],
    [40, 20],
    [Number.NaN, 32],
    [16, Number.POSITIVE_INFINITY],
  ])("throws RangeError for invalid value bounds (%s, %s)", (min, max) => {
    expect(() => fluid(min, max)).toThrow(RangeError);
  });

  it.each<FluidOptions>([
    { outputUnit: "em" as CssUnit },
    { minViewport: 0 },
    { minViewport: -400 },
    { maxViewport: 0 },
    { minViewport: 1400, maxViewport: 1400 },
    { minViewport: 1500, maxViewport: 1400 },
    { minViewport: Number.NaN },
    { maxViewport: Number.POSITIVE_INFINITY },
  ])("throws RangeError for invalid options %j", (options) => {
    expect(() => fluid(16, 32, options)).toThrow(RangeError);
  });

  it.each(["px", null, [], 123])(
    "throws TypeError for non-object options %j",
    (badOptions) => {
      expect(() =>
        fluid(16, 32, badOptions as unknown as FluidOptions),
      ).toThrow(TypeError);
    },
  );
});
