// src/postcss/light-dark/index.test.ts

import postcss, { type ProcessOptions } from "postcss";
import { describe, expect, it } from "vitest";
import { CSS_NAMED_COLORS } from "./css-colors.js";
import defaultLightDarkPlugin, {
  lightDarkPlugin,
  type LightDarkPluginOptions,
} from "./index.js";

async function run(
  input: string,
  opts?: LightDarkPluginOptions,
  processOpts: ProcessOptions = { from: undefined },
) {
  return postcss([lightDarkPlugin(opts)]).process(input, processOpts);
}

describe("lightDarkPlugin", () => {
  it("exports both named and default plugin creators with postcss = true", () => {
    expect(lightDarkPlugin).toBe(defaultLightDarkPlugin);
    expect(lightDarkPlugin.postcss).toBe(true);
  });

  it("includes all 148 standard W3C CSS Color 4 named colors", () => {
    expect(CSS_NAMED_COLORS.size).toBe(148);
  });

  describe("color resolution", () => {
    it("resolves theme tokens with the default --color- prefix", async () => {
      const input = `.card { color: --light-dark(slate-900, slate-100); }`;
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(
        `.card { color: light-dark(var(--color-slate-900), var(--color-slate-100)); }`,
      );
    });

    it("resolves black and white as theme tokens rather than CSS literals", async () => {
      const input = `.surface { background: --light-dark(white, black); }`;
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(
        `.surface { background: light-dark(var(--color-white), var(--color-black)); }`,
      );
    });

    it("preserves W3C named colors and special CSS color keywords as literals", async () => {
      const input = [
        ".a { color: --light-dark(rebeccapurple, CornflowerBlue); }",
        ".b { border-color: --light-dark(transparent, currentColor); }",
      ].join("\n");
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(
        [
          ".a { color: light-dark(rebeccapurple, CornflowerBlue); }",
          ".b { border-color: light-dark(transparent, currentColor); }",
        ].join("\n"),
      );
    });

    it("preserves valid 3, 4, 6, and 8-digit hex literals", async () => {
      const input = [
        ".a { color: --light-dark(#fff, #000f); }",
        ".b { color: --light-dark(#1a2b3c, #1a2b3c80); }",
      ].join("\n");
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(
        [
          ".a { color: light-dark(#fff, #000f); }",
          ".b { color: light-dark(#1a2b3c, #1a2b3c80); }",
        ].join("\n"),
      );
    });

    it("preserves CSS color functions including those with internal commas", async () => {
      const input = `.box { background: --light-dark(var(--bg-light, #fff), rgb(15, 23, 42)); }`;
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(
        `.box { background: light-dark(var(--bg-light, #fff), rgb(15, 23, 42)); }`,
      );
    });

    it("supports /opacity modifiers with unitless, percentage, decimal, and boundary values", async () => {
      const input = [
        ".a { background: --light-dark(blue-500/50, #000/12.5%); }",
        ".b { border-color: --light-dark(white / 0, oklch(0.5 0.2 240) / 100%); }",
      ].join("\n");
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(
        [
          ".a { background: light-dark(color-mix(in oklab, var(--color-blue-500) 50%, transparent), color-mix(in oklab, #000 12.5%, transparent)); }",
          ".b { border-color: light-dark(color-mix(in oklab, var(--color-white) 0%, transparent), color-mix(in oklab, oklch(0.5 0.2 240) 100%, transparent)); }",
        ].join("\n"),
      );
    });

    it("transforms multiple --light-dark() calls inside a single declaration", async () => {
      const input = `.hero { background: linear-gradient(--light-dark(white, slate-950), --light-dark(blue-50, blue-950)); }`;
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(
        `.hero { background: linear-gradient(light-dark(var(--color-white), var(--color-slate-950)), light-dark(var(--color-blue-50), var(--color-blue-950))); }`,
      );
    });

    it("allows whitespace and comments inside --light-dark()", async () => {
      const input = `.box { color: --light-dark( /* light */ blue-600 , /* dark */ blue-300 ); }`;
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(
        `.box { color: light-dark(var(--color-blue-600), var(--color-blue-300)); }`,
      );
    });

    it("preserves !important on transformed declarations", async () => {
      const input = `.box { color: --light-dark(white, black) !important; }`;
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(
        `.box { color: light-dark(var(--color-white), var(--color-black)) !important; }`,
      );
    });

    it("supports custom function name and custom varPrefix options", async () => {
      const input = `.box { color: --theme(brand-500, brand-200); }`;
      const result = await run(input, { name: "--theme", varPrefix: "--tw-" });

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(
        `.box { color: light-dark(var(--tw-brand-500), var(--tw-brand-200)); }`,
      );
    });

    it("preserves source map metadata", async () => {
      const input = `.box { color: --light-dark(blue-500, blue-300); }`;
      const result = await run(input, undefined, {
        from: "input.css",
        to: "output.css",
        map: { inline: false },
      });

      expect(result.warnings()).toHaveLength(0);
      expect(result.map).toBeDefined();
      expect(result.map.toJSON().sources).toContain("input.css");
    });
  });

  describe("ignored declarations", () => {
    it("leaves unrelated declarations and native light-dark() untouched", async () => {
      const input = `.box { color: light-dark(#000, #fff); background: var(--color-blue-500); }`;
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(input);
    });

    it("ignores --light-dark() inside CSS strings and comments", async () => {
      const input = [
        ".demo {",
        '  content: "--light-dark(white, black)";',
        "  color: /* --light-dark(red, blue) */ inherit;",
        "}",
      ].join("\n");
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(input);
    });

    it("is case-sensitive per CSS <dashed-ident> spec", async () => {
      const input = `.box { color: --Light-Dark(white, black); }`;
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(input);
    });
  });

  describe("CSS syntax errors", () => {
    it("throws CssSyntaxError when argument count is not 2", async () => {
      await expect(
        run(`.box { color: --light-dark(blue-500); }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-light-dark",
        reason: expect.stringMatching(/expects exactly 2 arguments/),
      });

      await expect(
        run(`.box { color: --light-dark(blue-500, blue-400, blue-300); }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-light-dark",
        reason: expect.stringMatching(/expects exactly 2 arguments/),
      });
    });

    it("throws CssSyntaxError on empty arguments around the comma", async () => {
      await expect(
        run(`.box { color: --light-dark(, black); }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-light-dark",
        reason: expect.stringMatching(/Invalid color argument/),
      });

      await expect(
        run(`.box { color: --light-dark(white, ); }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-light-dark",
        reason: expect.stringMatching(/Invalid color argument/),
      });
    });

    it("throws CssSyntaxError on nested --light-dark() calls", async () => {
      await expect(
        run(`.box { color: --light-dark(white, --light-dark(gray-800, black)); }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-light-dark",
        reason: expect.stringMatching(/Nested --light-dark\(\) calls are not allowed/),
      });

      await expect(
        run(
          `.box { color: --light-dark(white, color-mix(in oklab, --light-dark(red, blue) 50%, transparent)); }`,
        ),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-light-dark",
        reason: expect.stringMatching(/Nested --light-dark\(\) calls are not allowed/),
      });
    });

    it("throws CssSyntaxError on invalid hex colors", async () => {
      await expect(
        run(`.box { color: --light-dark(#12, #fff); }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-light-dark",
        reason: expect.stringMatching(/Invalid hex color "#12"/),
      });

      await expect(
        run(`.box { color: --light-dark(#fff, #zzzzzz); }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-light-dark",
        reason: expect.stringMatching(/Invalid hex color "#zzzzzz"/),
      });
    });

    it("throws CssSyntaxError on invalid color tokens or non-word arguments", async () => {
      await expect(
        run(`.box { color: --light-dark(123, white); }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-light-dark",
        reason: expect.stringMatching(/Invalid color token "123"/),
      });

      await expect(
        run(`.box { color: --light-dark("white", black); }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-light-dark",
        reason: expect.stringMatching(/Invalid color argument/),
      });

      await expect(
        run(`.box { color: --light-dark(blue-500 red-500, black); }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-light-dark",
        reason: expect.stringMatching(/Invalid color argument/),
      });
    });

    it("throws CssSyntaxError on missing or invalid opacity modifiers", async () => {
      await expect(
        run(`.box { color: --light-dark(blue-500/, black); }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-light-dark",
        reason: expect.stringMatching(/Missing or invalid opacity modifier/),
      });

      await expect(
        run(`.box { color: --light-dark(blue-500/var(--a), black); }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-light-dark",
        reason: expect.stringMatching(/Missing or invalid opacity modifier/),
      });

      await expect(
        run(`.box { color: --light-dark(blue-500/50/20, black); }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-light-dark",
        reason: expect.stringMatching(/Missing or invalid opacity modifier/),
      });

      await expect(
        run(`.box { color: --light-dark(blue-500/150, black); }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-light-dark",
        reason: expect.stringMatching(/must be a number between 0 and 100/),
      });

      await expect(
        run(`.box { color: --light-dark(blue-500/-10, black); }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-light-dark",
        reason: expect.stringMatching(/must be a number between 0 and 100/),
      });

      await expect(
        run(`.box { color: --light-dark(blue-500/50px, black); }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-light-dark",
        reason: expect.stringMatching(/must be a number between 0 and 100/),
      });

      await expect(
        run(`.box { color: --light-dark(blue-500/abc, black); }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-light-dark",
        reason: expect.stringMatching(/must be a number between 0 and 100/),
      });
    });

    it("throws CssSyntaxError on an unclosed --light-dark( call in AST", async () => {
      const root = postcss.root();
      const rule = postcss.rule({ selector: ".box" });
      rule.append(
        postcss.decl({ prop: "color", value: "--light-dark(white, black" }),
      );
      root.append(rule);

      await expect(
        postcss([lightDarkPlugin()]).process(root, { from: undefined }),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-light-dark",
        reason: expect.stringMatching(/Unclosed --light-dark\(\) function/),
      });
    });
  });

  describe("option validation", () => {
    it("throws on invalid name (preventing collision with native light-dark)", () => {
      expect(() => lightDarkPlugin({ name: "light-dark" })).toThrow(/"name"/);
      expect(() => lightDarkPlugin({ name: "--" })).toThrow(/"name"/);
      expect(() => lightDarkPlugin({ name: "--light dark" })).toThrow(/"name"/);
    });

    it("throws on invalid varPrefix", () => {
      expect(() => lightDarkPlugin({ varPrefix: "color-" })).toThrow(/varPrefix/);
      expect(() => lightDarkPlugin({ varPrefix: "--" })).toThrow(/varPrefix/);
      expect(() => lightDarkPlugin({ varPrefix: "--color " })).toThrow(/varPrefix/);
    });
  });
});
