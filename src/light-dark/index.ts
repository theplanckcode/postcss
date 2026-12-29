// src/light-dark/index.ts

import type { Declaration, PluginCreator } from "postcss";
import valueParser, { type Node } from "postcss-value-parser";
import { CSS_COLOR_KEYWORDS, CSS_NAMED_COLORS } from "./css-colors.js";

export interface LightDarkPluginOptions {
  /**
   * Custom CSS function name to transform into native `light-dark()`.
   * Must be a valid CSS `<dashed-ident>` starting with `"--"`.
   * Defaults to `"--light-dark"`.
   */
  name?: string;

  /**
   * Prefix of the referenced CSS custom properties for theme tokens.
   * Defaults to `"--color-"` to match Tailwind CSS v4's built-in palette
   * (e.g., `blue-500` -> `var(--color-blue-500)`).
   */
  varPrefix?: string;
}

const PLUGIN_NAME = "postcss-light-dark";
const DEFAULT_FN_NAME = "--light-dark";
const DEFAULT_VAR_PREFIX = "--color-";

const VALID_DASHED_IDENT = /^--[a-zA-Z0-9_-]+$/;
const VALID_TOKEN_NAME = /^[a-zA-Z][a-zA-Z0-9_-]*$/;
const VALID_HEX_COLOR = /^#(?:[0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/**
 * Always resolve `black` and `white` to theme tokens (`--color-black`, `--color-white`)
 * so Tailwind v4 theme overrides apply consistently.
 */
const THEME_TOKENS: ReadonlySet<string> = new Set(["black", "white"]);

function isMeaningfulNode(node: Node): boolean {
  return node.type !== "space" && node.type !== "comment";
}

function containsNestedCall(node: Node, fnName: string): boolean {
  if (node.type !== "function") return false;
  if (node.value === fnName) return true;

  let found = false;
  valueParser.walk(node.nodes, (child) => {
    if (child.type === "function" && child.value === fnName) {
      found = true;
      return false;
    }
  });

  return found;
}

function resolveColorNode(
  node: Node,
  decl: Declaration,
  fnName: string,
  varPrefix: string,
): string {
  if (node.type === "function") {
    if (containsNestedCall(node, fnName)) {
      throw decl.error(`Nested ${fnName}() calls are not allowed.`, {
        word: valueParser.stringify(node),
      });
    }
    return valueParser.stringify(node);
  }

  if (node.type !== "word") {
    const raw = valueParser.stringify(node);
    throw decl.error(`Invalid color argument "${raw}" inside ${fnName}().`, {
      word: raw || fnName,
    });
  }

  const raw = node.value;

  if (raw.startsWith("#")) {
    if (!VALID_HEX_COLOR.test(raw)) {
      throw decl.error(`Invalid hex color "${raw}" inside ${fnName}().`, {
        word: raw,
      });
    }
    return raw;
  }

  const lower = raw.toLowerCase();
  if (
    !THEME_TOKENS.has(lower) &&
    (CSS_COLOR_KEYWORDS.has(lower) || CSS_NAMED_COLORS.has(lower))
  ) {
    return raw;
  }

  if (!VALID_TOKEN_NAME.test(raw)) {
    throw decl.error(`Invalid color token "${raw}" inside ${fnName}().`, {
      word: raw,
    });
  }

  return `var(${varPrefix}${raw})`;
}

function resolveArg(
  nodes: readonly Node[],
  decl: Declaration,
  fnName: string,
  varPrefix: string,
): string {
  const clean = nodes.filter(isMeaningfulNode);
  const slashIdx = clean.findIndex((n) => n.type === "div" && n.value === "/");

  const baseNodes = slashIdx === -1 ? clean : clean.slice(0, slashIdx);
  const alphaNodes = slashIdx === -1 ? [] : clean.slice(slashIdx + 1);
  const baseNode = baseNodes[0];

  if (baseNodes.length !== 1 || !baseNode) {
    const raw = valueParser.stringify([...nodes]).trim();
    throw decl.error(`Invalid color argument "${raw}" inside ${fnName}().`, {
      word: raw || fnName,
    });
  }

  const color = resolveColorNode(baseNode, decl, fnName, varPrefix);

  if (slashIdx === -1) return color;

  const alphaNode = alphaNodes[0];
  if (alphaNodes.length !== 1 || !alphaNode || alphaNode.type !== "word") {
    const raw = valueParser.stringify([...nodes]).trim();
    throw decl.error(`Missing or invalid opacity modifier in "${raw}".`, {
      word: raw,
    });
  }

  const parsed = valueParser.unit(alphaNode.value);
  const num = parsed ? Number(parsed.number) : Number.NaN;

  if (
    !parsed ||
    (parsed.unit !== "" && parsed.unit !== "%") ||
    !Number.isFinite(num) ||
    num < 0 ||
    num > 100
  ) {
    throw decl.error(
      `Opacity "/${alphaNode.value}" must be a number between 0 and 100.`,
      { word: alphaNode.value },
    );
  }

  return `color-mix(in oklab, ${color} ${parsed.number}%, transparent)`;
}

const lightDarkPlugin: PluginCreator<LightDarkPluginOptions> = (opts) => {
  const fnName = opts?.name ?? DEFAULT_FN_NAME;
  const varPrefix = opts?.varPrefix ?? DEFAULT_VAR_PREFIX;

  if (!VALID_DASHED_IDENT.test(fnName)) {
    throw new Error(
      `[${PLUGIN_NAME}] "name" must be a valid CSS custom function starting with "--", got "${fnName}".`,
    );
  }

  if (!VALID_DASHED_IDENT.test(varPrefix)) {
    throw new Error(
      `[${PLUGIN_NAME}] "varPrefix" must be a valid CSS custom property prefix starting with "--", got "${varPrefix}".`,
    );
  }

  const trigger = `${fnName}(`;

  return {
    postcssPlugin: PLUGIN_NAME,

    Declaration(decl) {
      if (!decl.value.includes(trigger)) return;

      const parsed = valueParser(decl.value);
      let changed = false;

      parsed.walk((node) => {
        if (node.type !== "function" || node.value !== fnName) return;

        if (node.unclosed) {
          throw decl.error(`Unclosed ${fnName}() function.`, { word: fnName });
        }

        const args: Node[][] = [[]];
        for (const child of node.nodes) {
          if (child.type === "div" && child.value === ",") {
            args.push([]);
          } else {
            const current = args[args.length - 1];
            if (current) current.push(child);
          }
        }

        const [lightNodes, darkNodes] = args;
        if (args.length !== 2 || !lightNodes || !darkNodes) {
          throw decl.error(
            `${fnName}() expects exactly 2 arguments (light, dark).`,
            { word: valueParser.stringify(node) },
          );
        }

        const light = resolveArg(lightNodes, decl, fnName, varPrefix);
        const dark = resolveArg(darkNodes, decl, fnName, varPrefix);

        node.value = "light-dark";
        node.before = "";
        node.after = "";
        node.nodes = valueParser(`${light}, ${dark}`).nodes;
        changed = true;

        return false;
      });

      if (changed) {
        decl.value = parsed.toString();
      }
    },
  };
};

lightDarkPlugin.postcss = true;

export { lightDarkPlugin };
export default lightDarkPlugin;
