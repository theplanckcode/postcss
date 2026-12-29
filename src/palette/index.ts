// src/palette/index.ts

import type { Declaration, PluginCreator } from "postcss";
import valueParser from "postcss-value-parser";

export interface PalettePluginOptions {
  /**
   * Prefix of the referenced CSS custom properties.
   * Defaults to `"--color-"` to match Tailwind CSS v4's built-in palette
   * (e.g., `var(--color-blue-500)`).
   */
  varPrefix?: string;

  /**
   * Shade scale to generate for each `--palette()` declaration.
   * Defaults to Tailwind CSS's 11-step scale (`50` through `950`).
   */
  shades?: readonly (number | string)[];
}

const PLUGIN_NAME = "postcss-palette";
const FUNCTION_NAME = "--palette";
const FUNCTION_PREFIX = `${FUNCTION_NAME}(`;
const DEFAULT_VAR_PREFIX = "--color-";

const DEFAULT_SHADES = [
  50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950,
] as const;

const VALID_CUSTOM_PROP = /^--[a-zA-Z0-9_-]+$/;
const VALID_COLOR_NAME = /^[a-zA-Z][a-zA-Z0-9_-]*$/;
const VALID_SHADE = /^[a-zA-Z0-9_-]+$/;

type PaletteCallResult =
  | { status: "ignore" }
  | { status: "ok"; colorName: string }
  | { status: "error"; message: string };

function isMeaningfulNode(node: valueParser.Node): boolean {
  return node.type !== "space" && node.type !== "comment";
}

function normalizeShades(
  shades: readonly (number | string)[] | undefined,
): readonly string[] {
  const rawShades = shades ?? DEFAULT_SHADES;

  if (rawShades.length === 0) {
    throw new Error(`[${PLUGIN_NAME}] "shades" must not be empty.`);
  }

  const seen = new Set<string>();
  const normalized: string[] = [];

  for (const shade of rawShades) {
    const key = String(shade);

    if (!VALID_SHADE.test(key)) {
      throw new Error(
        `[${PLUGIN_NAME}] Invalid shade "${key}". Expected alphanumeric, "-", or "_" characters.`,
      );
    }

    if (seen.has(key)) {
      throw new Error(`[${PLUGIN_NAME}] Duplicate shade "${key}" in "shades".`);
    }

    seen.add(key);
    normalized.push(key);
  }

  return normalized;
}

function readPaletteCall(value: string): PaletteCallResult {
  const parsed = valueParser(value);

  let hasPaletteFn = false;
  parsed.walk((node) => {
    if (node.type === "function" && node.value === FUNCTION_NAME) {
      hasPaletteFn = true;
      return false;
    }
  });

  if (!hasPaletteFn) return { status: "ignore" };

  const topLevelNodes = parsed.nodes.filter(isMeaningfulNode);
  const first = topLevelNodes[0];

  if (
    topLevelNodes.length !== 1 ||
    !first ||
    first.type !== "function" ||
    first.value !== FUNCTION_NAME ||
    first.unclosed
  ) {
    return {
      status: "error",
      message: `Expected a single ${FUNCTION_NAME}(...) call, got "${value}".`,
    };
  }

  const args = first.nodes.filter(isMeaningfulNode);
  const arg = args[0];

  if (
    args.length !== 1 ||
    !arg ||
    arg.type !== "word" ||
    !VALID_COLOR_NAME.test(arg.value)
  ) {
    return {
      status: "error",
      message:
        `${FUNCTION_NAME}() expects one valid color name, ` +
        `got "${valueParser.stringify(first.nodes)}".`,
    };
  }

  return { status: "ok", colorName: arg.value };
}

function buildShadeDeclarations(
  decl: Declaration,
  colorName: string,
  varPrefix: string,
  shades: readonly string[],
): Declaration[] {
  const originalBefore = decl.raws.before ?? "";
  const lastNewline = originalBefore.lastIndexOf("\n");
  const indentOnly =
    lastNewline === -1 ? originalBefore : originalBefore.slice(lastNewline);

  return shades.map((shade, index) =>
    decl.clone({
      prop: `${decl.prop}-${shade}`,
      value: `var(${varPrefix}${colorName}-${shade})`,
      raws: {
        ...decl.raws,
        before: index === 0 ? originalBefore : indentOnly,
      },
    }),
  );
}

const palettePlugin: PluginCreator<PalettePluginOptions> = (opts) => {
  const varPrefix = opts?.varPrefix ?? DEFAULT_VAR_PREFIX;

  if (!VALID_CUSTOM_PROP.test(varPrefix)) {
    throw new Error(
      `[${PLUGIN_NAME}] "varPrefix" must be a valid CSS custom property prefix starting with "--", got "${varPrefix}".`,
    );
  }

  const shades = normalizeShades(opts?.shades);

  return {
    postcssPlugin: PLUGIN_NAME,

    Declaration(decl) {
      if (!decl.value.includes(FUNCTION_PREFIX)) return;

      const parsed = readPaletteCall(decl.value);
      if (parsed.status === "ignore") return;

      if (!VALID_CUSTOM_PROP.test(decl.prop)) {
        throw decl.error(
          `${FUNCTION_NAME}() can only be used on a valid custom property, found "${decl.prop}".`,
          { word: decl.prop },
        );
      }

      if (parsed.status === "error") {
        throw decl.error(parsed.message, { word: decl.value });
      }

      decl.replaceWith(
        ...buildShadeDeclarations(decl, parsed.colorName, varPrefix, shades),
      );
    },
  };
};

palettePlugin.postcss = true;

export { palettePlugin };
export default palettePlugin;
