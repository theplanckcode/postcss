// src/design-tokens/index.test.ts

import postcss, { type ProcessOptions } from "postcss";
import { describe, expect, it } from "vitest";
import defaultDesignTokensPlugin, {
  designTokensPlugin,
  type DesignTokensPluginOptions,
} from "./index.js";

const BASE_TOKENS = {
  colors: {
    primary: "#3b82f6",
    brand: {
      500: "#2563eb",
    },
  },
  spacing: {
    sm: "0.5rem",
    md: "1rem",
    lg: "2rem",
  },
  breakpoints: {
    sm: "40rem",
    md: "48rem",
  },
  zIndex: {
    base: 0,
    modal: 50,
  },
  lineHeight: {
    tight: 1.25,
  },
  invalid: {
    empty: "",
    blank: "   ",
    nan: Number.NaN,
    inf: Number.POSITIVE_INFINITY,
    bool: true,
    nil: null,
    list: ["1px", "2px"],
  },
  selfRef: "--token(colors.primary)",
} as const;

async function run(
  input: string,
  opts: DesignTokensPluginOptions = { tokens: BASE_TOKENS },
  processOpts: ProcessOptions = { from: undefined },
) {
  return postcss([designTokensPlugin(opts)]).process(input, processOpts);
}

describe("designTokensPlugin", () => {
  it("exports both named and default plugin creators with postcss = true", () => {
    expect(designTokensPlugin).toBe(defaultDesignTokensPlugin);
    expect(designTokensPlugin.postcss).toBe(true);
  });

  describe("token resolution", () => {
    it("resolves nested string tokens in declarations", async () => {
      const input = `.btn { color: --token(colors.primary); background: --token(colors.brand.500); }`;
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(
        `.btn { color: #3b82f6; background: #2563eb; }`,
      );
    });

    it("resolves finite numeric tokens including 0 and decimals", async () => {
      const input = `.modal { z-index: --token(zIndex.modal); opacity: --token(zIndex.base); line-height: --token(lineHeight.tight); }`;
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(
        `.modal { z-index: 50; opacity: 0; line-height: 1.25; }`,
      );
    });

    it("resolves tokens inside AtRule params including multiple calls in a single @media rule", async () => {
      const input = [
        "@media (min-width: --token(breakpoints.sm)) and (max-width: --token(breakpoints.md)) {",
        "  .box { padding: --token(spacing.lg); }",
        "}",
        "@container (min-width: --token(breakpoints.sm)) {",
        "  .box { gap: --token(spacing.sm); }",
        "}",
      ].join("\n");
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(
        [
          "@media (min-width: 40rem) and (max-width: 48rem) {",
          "  .box { padding: 2rem; }",
          "}",
          "@container (min-width: 40rem) {",
          "  .box { gap: 0.5rem; }",
          "}",
        ].join("\n"),
      );
    });

    it("resolves multiple --token() calls and calls nested inside CSS functions", async () => {
      const input = `.box { padding: --token(spacing.sm) --token(spacing.lg); width: calc(--token(spacing.md) * 2); }`;
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(
        `.box { padding: 0.5rem 2rem; width: calc(1rem * 2); }`,
      );
    });

    it("allows whitespace and comments inside --token()", async () => {
      const input = `.box { color: --token( /* brand */ colors.primary ); }`;
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(`.box { color: #3b82f6; }`);
    });

    it("preserves !important on transformed declarations", async () => {
      const input = `.box { color: --token(colors.primary) !important; }`;
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(`.box { color: #3b82f6 !important; }`);
    });

    it("supports a custom function name option", async () => {
      const input = `.box { color: --dt(colors.primary); }`;
      const result = await run(input, { tokens: BASE_TOKENS, name: "--dt" });

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(`.box { color: #3b82f6; }`);
    });

    it("processes each node only once even if a resolved value contains --token()", async () => {
      const input = `.box { content: --token(selfRef); }`;
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(`.box { content: --token(colors.primary); }`);
    });

    it("isolates per-run state via prepare() when reusing a plugin instance", async () => {
      const processor = postcss([designTokensPlugin({ tokens: BASE_TOKENS })]);

      const first = await processor.process(
        `.a { color: --token(colors.primary); }`,
        { from: undefined },
      );
      const second = await processor.process(
        `.b { padding: --token(spacing.md); }`,
        { from: undefined },
      );

      expect(first.warnings()).toHaveLength(0);
      expect(second.warnings()).toHaveLength(0);
      expect(first.css).toBe(`.a { color: #3b82f6; }`);
      expect(second.css).toBe(`.b { padding: 1rem; }`);
    });

    it("preserves source map metadata", async () => {
      const input = `.box { color: --token(colors.primary); }`;
      const result = await run(
        input,
        { tokens: BASE_TOKENS },
        { from: "input.css", to: "output.css", map: { inline: false } },
      );

      expect(result.warnings()).toHaveLength(0);
      expect(result.map).toBeDefined();
      expect(result.map.toJSON().sources).toContain("input.css");
    });
  });

  describe("ignored declarations and at-rules", () => {
    it("leaves unrelated declarations and param-less at-rules untouched", async () => {
      const input = [
        `@font-face { font-family: "Sora"; }`,
        `.box { color: var(--color-blue-500); }`,
      ].join("\n");
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(input);
    });

    it("ignores --token() inside CSS strings and comments", async () => {
      const input = [
        ".demo {",
        '  content: "--token(colors.primary)";',
        "  color: /* --token(colors.primary) */ inherit;",
        "}",
      ].join("\n");
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(input);
    });

    it("is case-sensitive per CSS <dashed-ident> spec", async () => {
      const input = `.box { color: --Token(colors.primary); }`;
      const result = await run(input);

      expect(result.warnings()).toHaveLength(0);
      expect(result.css).toBe(input);
    });
  });

  describe("CSS syntax errors", () => {
    it("throws CssSyntaxError on missing tokens in declarations and at-rules", async () => {
      await expect(
        run(`.box { color: --token(colors.missing); }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-design-tokens",
        reason: expect.stringMatching(/Missing or invalid design token "colors\.missing"/),
      });

      await expect(
        run(`@media (min-width: --token(breakpoints.xl)) { .box { color: red; } }`),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-design-tokens",
        reason: expect.stringMatching(/Missing or invalid design token "breakpoints\.xl"/),
      });
    });

    it("throws CssSyntaxError when path resolves to a non-leaf, primitive traversal, or invalid value", async () => {
      const badPaths = [
        "colors.brand",
        "colors.primary.nested",
        "invalid.empty",
        "invalid.blank",
        "invalid.nan",
        "invalid.inf",
        "invalid.bool",
        "invalid.nil",
        "invalid.list",
      ];

      for (const path of badPaths) {
        await expect(
          run(`.box { color: --token(${path}); }`),
        ).rejects.toMatchObject({
          name: "CssSyntaxError",
          plugin: "postcss-design-tokens",
          reason: expect.stringMatching(/Missing or invalid design token/),
        });
      }
    });

    it("blocks prototype-pollution lookups such as __proto__, constructor, and toString", async () => {
      const protoPaths = [
        "__proto__",
        "constructor",
        "toString",
        "colors.constructor",
      ];

      for (const path of protoPaths) {
        await expect(
          run(`.box { color: --token(${path}); }`),
        ).rejects.toMatchObject({
          name: "CssSyntaxError",
          plugin: "postcss-design-tokens",
          reason: expect.stringMatching(/Missing or invalid design token/),
        });
      }
    });

    it("throws CssSyntaxError on empty, malformed, quoted, extra, or nested arguments", async () => {
      const malformedInputs = [
        `.box { color: --token(); }`,
        `.box { color: --token(colors.primary spacing.sm); }`,
        `.box { color: --token("colors.primary"); }`,
        `.box { color: --token(--token(colors.primary)); }`,
        `.box { color: --token(.colors.primary); }`,
        `.box { color: --token(colors..primary); }`,
        `.box { color: --token(colors.primary.); }`,
      ];

      for (const input of malformedInputs) {
        await expect(run(input)).rejects.toMatchObject({
          name: "CssSyntaxError",
          plugin: "postcss-design-tokens",
          reason: expect.stringMatching(/expects a single dot-separated token path/),
        });
      }
    });

    it("throws CssSyntaxError on an unclosed --token( call in AST", async () => {
      const root = postcss.root();
      const rule = postcss.rule({ selector: ".box" });
      rule.append(
        postcss.decl({ prop: "color", value: "--token(colors.primary" }),
      );
      root.append(rule);

      await expect(
        postcss([designTokensPlugin({ tokens: BASE_TOKENS })]).process(root, {
          from: undefined,
        }),
      ).rejects.toMatchObject({
        name: "CssSyntaxError",
        plugin: "postcss-design-tokens",
        reason: expect.stringMatching(/Unclosed --token\(\) function/),
      });
    });
  });

  describe("option validation", () => {
    it("throws when tokens is missing or not a plain object", () => {
      expect(() =>
        designTokensPlugin(undefined as unknown as DesignTokensPluginOptions),
      ).toThrow(/requires a "tokens" object/);
      expect(() =>
        designTokensPlugin({
          tokens: null as unknown as Record<string, unknown>,
        }),
      ).toThrow(/requires a "tokens" object/);
      expect(() =>
        designTokensPlugin({
          tokens: [] as unknown as Record<string, unknown>,
        }),
      ).toThrow(/requires a "tokens" object/);
    });

    it("throws on invalid name option", () => {
      expect(() =>
        designTokensPlugin({ tokens: BASE_TOKENS, name: "token" }),
      ).toThrow(/"name"/);
      expect(() =>
        designTokensPlugin({ tokens: BASE_TOKENS, name: "--" }),
      ).toThrow(/"name"/);
      expect(() =>
        designTokensPlugin({ tokens: BASE_TOKENS, name: "--my token" }),
      ).toThrow(/"name"/);
    });
  });
});
