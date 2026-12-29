// src/palette/index.test.ts

import postcss, { type ProcessOptions } from "postcss";
import { describe, expect, it } from "vitest";
import defaultPalettePlugin, {
  palettePlugin,
  type PalettePluginOptions,
} from "./index.js";

async function run(
  input: string,
  opts?: PalettePluginOptions,
  processOpts: ProcessOptions = { from: undefined },
) {
  return postcss([palettePlugin(opts)]).process(input, processOpts);
}

describe("palettePlugin", () => {
  it("exports both named and default plugin creators with postcss = true", () => {
    expect(palettePlugin).toBe(defaultPalettePlugin);
    expect(palettePlugin.postcss).toBe(true);
  });

  describe("expansion", () => {
    it("expands --palette() into all 11 Tailwind shades with default --color- prefix", async () => {
      const input = `:root {\n  --color-brand: --palette(blue);\n}`;
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(
        [
          ":root {",
          "  --color-brand-50: var(--color-blue-50);",
          "  --color-brand-100: var(--color-blue-100);",
          "  --color-brand-200: var(--color-blue-200);",
          "  --color-brand-300: var(--color-blue-300);",
          "  --color-brand-400: var(--color-blue-400);",
          "  --color-brand-500: var(--color-blue-500);",
          "  --color-brand-600: var(--color-blue-600);",
          "  --color-brand-700: var(--color-blue-700);",
          "  --color-brand-800: var(--color-blue-800);",
          "  --color-brand-900: var(--color-blue-900);",
          "  --color-brand-950: var(--color-blue-950);",
          "}",
        ].join("\n"),
      );
    });

    it("works inside Tailwind v4 @theme inline blocks", async () => {
      const input = `@theme inline {\n  --color-accent: --palette(emerald);\n}`;
      const result = await run(input, { shades: [400, 500, 600] });

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(
        [
          "@theme inline {",
          "  --color-accent-400: var(--color-emerald-400);",
          "  --color-accent-500: var(--color-emerald-500);",
          "  --color-accent-600: var(--color-emerald-600);",
          "}",
        ].join("\n"),
      );
    });

    it("supports custom varPrefix and custom string/number shades", async () => {
      const input = `:root {\n  --surface: --palette(slate_dark);\n}`;
      const result = await run(input, {
        varPrefix: "--tw-",
        shades: [100, "500", "dark"],
      });

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(
        [
          ":root {",
          "  --surface-100: var(--tw-slate_dark-100);",
          "  --surface-500: var(--tw-slate_dark-500);",
          "  --surface-dark: var(--tw-slate_dark-dark);",
          "}",
        ].join("\n"),
      );
    });

    it("allows whitespace and comments inside and around --palette()", async () => {
      const input = `:root {\n  --color-brand: /* primary */ --palette( /* sky */ sky-blue ) /* end */;\n}`;
      const result = await run(input, { shades: [500] });

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(
        `:root {\n  --color-brand-500: /* primary */ var(--color-sky-blue-500);\n}`,
      );
    });

    it("preserves leading blank lines, indentation, between spacing, and !important", async () => {
      const input = `:root {\n  --other: 1;\n\n  --color-brand  :  --palette(indigo) !important;\n}`;
      const result = await run(input, { shades: [500, 600] });

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(
        [
          ":root {",
          "  --other: 1;",
          "",
          "  --color-brand-500  :  var(--color-indigo-500) !important;",
          "  --color-brand-600  :  var(--color-indigo-600) !important;",
          "}",
        ].join("\n"),
      );
    });

    it("handles single-line CSS without newlines", async () => {
      const input = `:root{--a:--palette(blue);}`;
      const result = await run(input, { shades: [500, 600] });

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(
        `:root{--a-500:var(--color-blue-500);--a-600:var(--color-blue-600);}`,
      );
    });

    it("expands multiple declarations and nested @media rules independently", async () => {
      const input = [
        ":root {",
        "  --primary: --palette(blue);",
        "  --danger: --palette(red);",
        "}",
        "@media (prefers-color-scheme: dark) {",
        "  :root {",
        "    --primary: --palette(sky);",
        "  }",
        "}",
      ].join("\n");
      const result = await run(input, { shades: [500, 600] });

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(
        [
          ":root {",
          "  --primary-500: var(--color-blue-500);",
          "  --primary-600: var(--color-blue-600);",
          "  --danger-500: var(--color-red-500);",
          "  --danger-600: var(--color-red-600);",
          "}",
          "@media (prefers-color-scheme: dark) {",
          "  :root {",
          "    --primary-500: var(--color-sky-500);",
          "    --primary-600: var(--color-sky-600);",
          "  }",
          "}",
        ].join("\n"),
      );
    });

    it("preserves source map metadata on expanded declarations", async () => {
      const input = `:root {\n  --color-brand: --palette(blue);\n}`;
      const result = await run(
        input,
        { shades: [500, 600] },
        { from: "input.css", to: "output.css", map: { inline: false } },
      );

      expect(result.warnings()).toHaveLength(0);
      expect(result.map).toBeDefined();
      expect(result.map.toJSON().sources).toContain("input.css");
    });
  });

  describe("ignored declarations", () => {
    it("leaves unrelated declarations untouched", async () => {
      const input = `:root {\n  --color-brand: #3b82f6;\n  color: var(--color-brand);\n}`;
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(input);
    });

    it("ignores --palette() inside CSS strings and comments", async () => {
      const input = [
        ".demo {",
        '  content: "--palette(blue)";',
        "  --note: /* --palette(red) */ 1;",
        "}",
      ].join("\n");
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(input);
    });

    it("is case-sensitive per CSS <dashed-ident> spec", async () => {
      const input = `:root {\n  --color-brand: --Palette(blue);\n}`;
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(input);
    });
  });

  describe("CSS syntax errors", () => {
    it("throws CssSyntaxError when used on a non-custom property", async () => {
      await expect(run(`.box { color: --palette(blue); }`)).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-palette",
        reason: expect.stringMatching(
          /can only be used on a valid custom property/,
        ),
      });
    });

    it("throws CssSyntaxError when used on a bare -- property", async () => {
      await expect(run(`:root { --: --palette(blue); }`)).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-palette",
        reason: expect.stringMatching(
          /can only be used on a valid custom property/,
        ),
      });
    });

    it("throws CssSyntaxError when extra tokens appear alongside --palette()", async () => {
      await expect(
        run(`:root { --color-brand: --palette(blue) red; }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-palette",
        reason: expect.stringMatching(
          /Expected a single --palette\(\.\.\.\) call/,
        ),
      });
    });

    it("throws CssSyntaxError when --palette() is nested inside another function", async () => {
      await expect(
        run(`:root { --color-brand: var(--palette(blue)); }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-palette",
        reason: expect.stringMatching(
          /Expected a single --palette\(\.\.\.\) call/,
        ),
      });
    });

    it("throws CssSyntaxError on an unclosed --palette( call", async () => {
      const root = postcss.root();
      const rule = postcss.rule({ selector: ":root" });
      rule.append(
        postcss.decl({ prop: "--color-brand", value: "--palette(blue" }),
      );
      root.append(rule);

      await expect(
        postcss([palettePlugin()]).process(root, { from: undefined }),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-palette",
        reason: expect.stringMatching(
          /Expected a single --palette\(\.\.\.\) call/,
        ),
      });
    });

    it("throws CssSyntaxError on empty arguments", async () => {
      await expect(
        run(`:root { --color-brand: --palette(); }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-palette",
        reason: expect.stringMatching(/expects one valid color name/),
      });
    });

    it("throws CssSyntaxError on multiple arguments", async () => {
      await expect(
        run(`:root { --color-brand: --palette(blue, red); }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-palette",
        reason: expect.stringMatching(/expects one valid color name/),
      });
    });

    it("throws CssSyntaxError on invalid color names", async () => {
      await expect(
        run(`:root { --color-brand: --palette(123); }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-palette",
        reason: expect.stringMatching(/expects one valid color name/),
      });

      await expect(
        run(`:root { --color-brand: --palette("blue"); }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-palette",
        reason: expect.stringMatching(/expects one valid color name/),
      });
    });
  });

  describe("option validation", () => {
    it("throws on invalid varPrefix", () => {
      expect(() => palettePlugin({ varPrefix: "color-" })).toThrow(/varPrefix/);
      expect(() => palettePlugin({ varPrefix: "--" })).toThrow(/varPrefix/);
      expect(() => palettePlugin({ varPrefix: "--color " })).toThrow(/varPrefix/);
    });

    it("throws on empty, invalid, or duplicate shades", () => {
      expect(() => palettePlugin({ shades: [] })).toThrow(/must not be empty/);
      expect(() => palettePlugin({ shades: ["500 "] })).toThrow(/Invalid shade/);
      expect(() => palettePlugin({ shades: [500, 500] })).toThrow(/Duplicate shade/);
      expect(() => palettePlugin({ shades: [500, "500"] })).toThrow(/Duplicate shade/);
    });
  });
});
