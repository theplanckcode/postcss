// packages/postcss/src/fluid/index.test.ts

import postcss, { CssSyntaxError } from "postcss";
import { describe, expect, it } from "vitest";
import fluidPlugin, { type FluidPluginOptions } from "./index.js";

const run = async (css: string, options?: FluidPluginOptions) => {
  const result = await postcss([fluidPlugin(options)]).process(css, {
    from: "test.css",
  });
  return result.css;
};

describe("@planckcode/postcss/fluid plugin", () => {
  it("exposes scoped postcssPlugin name", () => {
    expect(fluidPlugin()).toMatchObject({
      postcssPlugin: "@planckcode/postcss/fluid",
    });
  });

  it("transforms --fluid() to rem clamp() with built-in 400px–1400px defaults", async () => {
    const out = await run("h1 { font-size: --fluid(16, 32); }");
    expect(out).toBe("h1 { font-size: clamp(1rem, 0.6rem + 1.6vw, 2rem); }");
  });

  it("applies plugin-level outputUnit and viewport overrides", async () => {
    const pxOut = await run("h1 { font-size: --fluid(16, 32); }", {
      outputUnit: "px",
    });
    expect(pxOut).toBe("h1 { font-size: clamp(16px, 9.6px + 1.6vw, 32px); }");

    const customVwOut = await run("h1 { font-size: --fluid(16, 32); }", {
      minViewport: 360,
      maxViewport: 1160,
    });
    expect(customVwOut).toBe(
      "h1 { font-size: clamp(1rem, 0.55rem + 2vw, 2rem); }",
    );

    const partialVwOut = await run("h1 { font-size: --fluid(16, 32); }", {
      maxViewport: 1200,
    });
    expect(partialVwOut).toBe(
      "h1 { font-size: clamp(1rem, 0.5rem + 2vw, 2rem); }",
    );
  });

  it("supports 4-arg per-call viewport overrides while inheriting plugin outputUnit", async () => {
    const remOut = await run(
      ".hero { padding-inline: --fluid(16, 64, 600, 1200); }",
      { minViewport: 360, maxViewport: 1600 },
    );
    expect(remOut).toBe(
      ".hero { padding-inline: clamp(1rem, -2rem + 8vw, 4rem); }",
    );

    const pxOut = await run(
      ".hero { padding-inline: --fluid(16, 64, 600, 1200); }",
      { outputUnit: "px" },
    );
    expect(pxOut).toBe(
      ".hero { padding-inline: clamp(16px, -32px + 8vw, 64px); }",
    );
  });

  it("supports multiple calls, custom properties, @theme, calc(), comments, decimals, and scientific notation", async () => {
    const input = `
      @theme {
        --text-hero: --fluid( 16 /* min */ , 32 /* max */ );
      }
      .box {
        padding: --fluid(16, 32) --fluid(16, 48, 400, 1200);
        margin-top: calc(--fluid(.5, 1e2) * 2);
      }
    `;

    const out = await run(input);
    expect(out).toContain("--text-hero: clamp(1rem, 0.6rem + 1.6vw, 2rem);");
    expect(out).toContain(
      "padding: clamp(1rem, 0.6rem + 1.6vw, 2rem) clamp(1rem, 4vw, 3rem);",
    );
    expect(out).toContain(
      "margin-top: calc(clamp(0.0313rem, -2.4563rem + 9.95vw, 6.25rem) * 2);",
    );
  });

  it("leaves unrelated declarations, string literals, and differently cased --FLUID() untouched", async () => {
    const input = [
      "a { color: red; }",
      'b { content: "--fluid(16, 32)"; }',
      "c { font-size: --FLUID(16, 32); }",
    ].join("\n");

    expect(await run(input)).toBe(input);
  });

  it("fails fast at plugin creation on invalid options", () => {
    expect(() => fluidPlugin({ outputUnit: "em" as "rem" })).toThrow(
      RangeError,
    );
    expect(() => fluidPlugin({ minViewport: 1400, maxViewport: 1400 })).toThrow(
      RangeError,
    );
    expect(() => fluidPlugin({ minViewport: 0 })).toThrow(RangeError);
    expect(() =>
      fluidPlugin("px" as unknown as FluidPluginOptions),
    ).toThrow(TypeError);
  });

  it("throws CssSyntaxError on unclosed --fluid() calls", async () => {
    await expect(run("a { font-size: --fluid(16, 32; }")).rejects.toThrow(
      CssSyntaxError,
    );
  });

  it.each([
    "a { font-size: --fluid(); }",
    "a { font-size: --fluid(16); }",
    "a { font-size: --fluid(16, 32, 400); }",
    "a { font-size: --fluid(16, 32, 400, 1400, 1600); }",
    "a { font-size: --fluid(16 32); }",
    "a { font-size: --fluid(16, 32,); }",
    "a { font-size: --fluid(16, 32, 400, 1400,); }",
    "a { font-size: --fluid(16px, 32px); }",
    "a { font-size: --fluid(1rem, 2rem); }",
    "a { font-size: --fluid(16, 32, 400px, 1400px); }",
    "a { font-size: --fluid(auto, 32); }",
    "a { font-size: --fluid(1e500, 2e500); }",
  ])("throws CssSyntaxError for invalid syntax: %s", async (css) => {
    await expect(run(css)).rejects.toThrow(CssSyntaxError);
  });

  it.each([
    "a { font-size: --fluid(32, 16); }",
    "a { font-size: --fluid(16, 16); }",
    "a { font-size: --fluid(-10, 32); }",
    "a { font-size: --fluid(16, 32, 0, 1200); }",
    "a { font-size: --fluid(16, 32, -400, 1200); }",
    "a { font-size: --fluid(16, 32, 1200, 1200); }",
    "a { font-size: --fluid(16, 32, 1400, 600); }",
  ])("throws CssSyntaxError for invalid numeric bounds: %s", async (css) => {
    await expect(run(css)).rejects.toThrow(CssSyntaxError);
  });
});
