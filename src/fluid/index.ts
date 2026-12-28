// packages/postcss/src/fluid/index.ts

import type { PluginCreator } from "postcss";
import valueParser, { type Node } from "postcss-value-parser";
import {
  fluid,
  resolveFluidOptions,
  type FluidOptions,
  type ResolvedFluidOptions,
} from "../functions/fluid.js";

const FLUID_FN = "--fluid";

export type FluidPluginOptions = FluidOptions;

type ParsedFluidArgs =
  | readonly [minValuePx: number, maxValuePx: number]
  | readonly [
      minValuePx: number,
      maxValuePx: number,
      minViewport: number,
      maxViewport: number,
    ];

const parseUnitlessNumber = (raw: string): number | null => {
  const parsed = valueParser.unit(raw);
  if (!parsed || parsed.unit !== "") return null;

  const num = Number(parsed.number);
  return Number.isFinite(num) ? num : null;
};

const parseFluidArgs = (nodes: Node[]): ParsedFluidArgs | null => {
  const significant = nodes.filter(
    (node) => node.type !== "space" && node.type !== "comment",
  );

  // 2 args => 3 tokens (a, b); 4 args => 7 tokens (a, b, minVw, maxVw)
  if (significant.length !== 3 && significant.length !== 7) {
    return null;
  }

  const values: number[] = [];

  for (let i = 0; i < significant.length; i++) {
    const node = significant[i];
    if (!node) return null;

    if (i % 2 === 1) {
      if (node.type !== "div" || node.value !== ",") return null;
      continue;
    }

    if (node.type !== "word") return null;
    const num = parseUnitlessNumber(node.value);
    if (num === null) return null;
    values.push(num);
  }

  const [minVal, maxVal, minVw, maxVw] = values;
  if (minVal === undefined || maxVal === undefined) return null;
  if (values.length === 2) return [minVal, maxVal];
  if (minVw === undefined || maxVw === undefined) return null;
  return [minVal, maxVal, minVw, maxVw];
};

const fluidPlugin: PluginCreator<FluidPluginOptions> = (options = {}) => {
  const resolved = resolveFluidOptions(options);

  return {
    postcssPlugin: "@planckcode/postcss/fluid",
    Declaration(decl) {
      if (!decl.value.includes(`${FLUID_FN}(`)) return;

      const parsed = valueParser(decl.value);
      let didReplace = false;

      parsed.walk((node, index, nodes) => {
        if (node.type !== "function" || node.value !== FLUID_FN) {
          return;
        }

        const rawCall = valueParser.stringify(node);

        if (node.unclosed) {
          throw decl.error(`Unclosed \`${FLUID_FN}()\` function call.`, {
            word: rawCall,
          });
        }

        const args = parseFluidArgs(node.nodes);
        if (!args) {
          throw decl.error(
            `\`${FLUID_FN}()\` expects 2 or 4 comma-separated unitless numbers in px, e.g. \`${FLUID_FN}(16, 32)\` or \`${FLUID_FN}(16, 32, 400, 1400)\`.`,
            { word: rawCall },
          );
        }

        const callOptions: ResolvedFluidOptions =
          args.length === 4
            ? {
                outputUnit: resolved.outputUnit,
                minViewport: args[2],
                maxViewport: args[3],
              }
            : resolved;

        let result: string;
        try {
          result = fluid(args[0], args[1], callOptions);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          throw decl.error(message, { word: rawCall });
        }

        nodes[index] = {
          type: "word",
          value: result,
          sourceIndex: node.sourceIndex,
          sourceEndIndex: node.sourceEndIndex,
        };
        didReplace = true;

        return false;
      });

      if (didReplace) {
        decl.value = parsed.toString();
      }
    },
  };
};

fluidPlugin.postcss = true;

export default fluidPlugin;
