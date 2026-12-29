// src/design-tokens/index.ts

import type { Node, PluginCreator } from "postcss";
import valueParser from "postcss-value-parser";

export interface DesignTokensPluginOptions {
  /**
   * Nested object of design tokens whose leaf values are non-empty strings
   * or finite numbers.
   */
  tokens: Readonly<Record<string, unknown>>;

  /**
   * Custom CSS function name to resolve design tokens.
   * Must be a valid CSS `<dashed-ident>` starting with `"--"`.
   * Defaults to `"--token"`.
   */
  name?: string;
}

const PLUGIN_NAME = "postcss-design-tokens";
const DEFAULT_FN_NAME = "--token";

const VALID_DASHED_IDENT = /^--[a-zA-Z0-9_-]+$/;
const VALID_TOKEN_PATH = /^[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isMeaningfulNode(node: valueParser.Node): boolean {
  return node.type !== "space" && node.type !== "comment";
}

function resolveToken(
  tokens: Readonly<Record<string, unknown>>,
  path: string,
): string | undefined {
  let current: unknown = tokens;

  for (const segment of path.split(".")) {
    if (!isPlainObject(current) || !Object.hasOwn(current, segment)) {
      return undefined;
    }
    current = current[segment];
  }

  if (typeof current === "string" && current.trim().length > 0) {
    return current;
  }

  if (typeof current === "number" && Number.isFinite(current)) {
    return String(current);
  }

  return undefined;
}

function replaceTokens(
  node: Node,
  input: string,
  tokens: Readonly<Record<string, unknown>>,
  fnName: string,
  trigger: string,
): string {
  if (!input.includes(trigger)) return input;

  const parsed = valueParser(input);
  let changed = false;

  parsed.walk((fnNode, index, nodes) => {
    if (fnNode.type !== "function" || fnNode.value !== fnName) {
      return;
    }

    if (fnNode.unclosed) {
      throw node.error(`Unclosed ${fnName}() function.`, { word: fnName });
    }

    const args = fnNode.nodes.filter(isMeaningfulNode);
    const arg = args[0];

    if (
      args.length !== 1 ||
      !arg ||
      arg.type !== "word" ||
      !VALID_TOKEN_PATH.test(arg.value)
    ) {
      const original = valueParser.stringify(fnNode);
      throw node.error(
        `${fnName}() expects a single dot-separated token path, got "${original}".`,
        { word: original },
      );
    }

    const resolved = resolveToken(tokens, arg.value);

    if (resolved === undefined) {
      const original = valueParser.stringify(fnNode);
      throw node.error(`Missing or invalid design token "${arg.value}".`, {
        word: original,
      });
    }

    nodes[index] = {
      type: "word",
      value: resolved,
      sourceIndex: fnNode.sourceIndex,
      sourceEndIndex: fnNode.sourceEndIndex,
    };
    changed = true;

    return false;
  });

  return changed ? parsed.toString() : input;
}

const designTokensPlugin: PluginCreator<DesignTokensPluginOptions> = (opts) => {
  const tokens = opts?.tokens;

  if (!isPlainObject(tokens)) {
    throw new Error(`[${PLUGIN_NAME}] Plugin requires a "tokens" object.`);
  }

  const fnName = opts?.name ?? DEFAULT_FN_NAME;

  if (!VALID_DASHED_IDENT.test(fnName)) {
    throw new Error(
      `[${PLUGIN_NAME}] "name" must be a valid CSS custom function starting with "--", got "${fnName}".`,
    );
  }

  const trigger = `${fnName}(`;

  return {
    postcssPlugin: PLUGIN_NAME,

    prepare() {
      const processed = new WeakSet<Node>();

      return {
        Declaration(decl) {
          if (processed.has(decl)) return;
          processed.add(decl);

          const next = replaceTokens(decl, decl.value, tokens, fnName, trigger);
          if (next !== decl.value) decl.value = next;
        },

        AtRule(atRule) {
          if (!atRule.params || processed.has(atRule)) return;
          processed.add(atRule);

          const next = replaceTokens(
            atRule,
            atRule.params,
            tokens,
            fnName,
            trigger,
          );
          if (next !== atRule.params) atRule.params = next;
        },
      };
    },
  };
};

designTokensPlugin.postcss = true;

export { designTokensPlugin };
export default designTokensPlugin;
