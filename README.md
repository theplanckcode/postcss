# @planckcode/postcss

Minimal-byte PostCSS 8 plugins for modern CSS pipelines, built with strict fail-fast validation, full TypeScript types, and Tailwind CSS v4 compatibility.

- **PostCSS 8 native** — `Declaration` / `AtRule` visitors with `O(1)` fast-path skipping
- **Fail-fast diagnostics** — invalid syntax throws `CssSyntaxError` with exact file/line context
- **Tree-shakable subpath exports** — import only the plugins you use
- **ESM-only** — Node `>=22.12.0`, zero runtime `postcss` imports

## Installation

```bash
pnpm add -D @planckcode/postcss postcss
```

## Plugins Overview

| Plugin | CSS Function | Subpath Export | Purpose |
| :--- | :--- | :--- | :--- |
| `fluidPlugin` | `--fluid()` | `@planckcode/postcss/fluid` | Compiles fluid values into CSS `clamp()` |
| `palettePlugin` | `--palette()` | `@planckcode/postcss/palette` | Resolves palette tokens to Tailwind v4 `--color-*` variables |
| `lightDarkPlugin` | `--light-dark()` | `@planckcode/postcss/light-dark` | Compiles to native `light-dark()` with `color-mix()` opacity |
| `designTokensPlugin` | `--token()` | `@planckcode/postcss/design-tokens` | Resolves dot-path design tokens in declarations and at-rules |

## Quick Setup (`postcss.config.mjs`)

```js
import {
  designTokensPlugin,
  fluidPlugin,
  lightDarkPlugin,
  palettePlugin,
} from "@planckcode/postcss";

export default {
  plugins: [
    fluidPlugin(),
    palettePlugin(),
    lightDarkPlugin(),
    designTokensPlugin({
      tokens: {
        breakpoints: { sm: "40rem", md: "48rem" },
        spacing: { md: "1rem", lg: "2rem" },
      },
    }),
  ],
};
```

You can also import any plugin individually via its subpath export:

```js
import fluidPlugin from "@planckcode/postcss/fluid";
import palettePlugin from "@planckcode/postcss/palette";
import lightDarkPlugin from "@planckcode/postcss/light-dark";
import designTokensPlugin from "@planckcode/postcss/design-tokens";
```

---

## 1. `fluidPlugin` (`--fluid()`)

Compiles `--fluid(min, max)` into a responsive CSS `clamp()` expression. Default viewport bounds are `400px` to `1400px`, with optional inline overrides: `--fluid(min, max, minViewport, maxViewport)`.

```css
/* Input */
.heading {
  font-size: --fluid(24, 48);
  padding-inline: --fluid(16, 64, 600, 1200);
}

/* Output */
.heading {
  font-size: clamp(1.5rem, 0.9rem + 2.4vw, 3rem);
  padding-inline: clamp(1rem, -2rem + 8vw, 4rem);
}
```

### Standalone Utilities

`fluid`, `pxToUnit`, and `roundTo` are also exported for TypeScript/JavaScript usage outside CSS:

```ts
import { fluid, pxToUnit, roundTo } from "@planckcode/postcss";

fluid(16, 32); // "clamp(1rem, 0.6rem + 1.6vw, 2rem)"
pxToUnit(24, "rem"); // "1.5rem"
roundTo(1.23456, 3); // 1.235
```

---

## 2. `palettePlugin` (`--palette()`)

Resolves theme color tokens against Tailwind CSS v4 `--color-*` custom properties, keeping component CSS concise while preserving full theme compatibility.

```css
/* Input */
.card {
  color: --palette(slate-900);
  background: --palette(blue-500/15);
}

/* Output */
.card {
  color: var(--color-slate-900);
  background: color-mix(in oklab, var(--color-blue-500) 15%, transparent);
}
```

---

## 3. `lightDarkPlugin` (`--light-dark()`)

Compiles `--light-dark(light, dark)` into native CSS `light-dark()` with zero runtime JavaScript. Supports Tailwind CSS v4 theme tokens (`--color-*`), all 148 W3C CSS Color 4 named colors, hex literals (`#rgb`, `#rgba`, `#rrggbb`, `#rrggbbaa`), CSS color functions (`rgb()`, `oklch()`, `var()`), and `/opacity` modifiers via `color-mix(in oklab, ...)`.

> **Browser requirement:** Native CSS `light-dark()` requires `color-scheme: light dark;` on `:root` or a parent element to switch themes.

```css
/* Input */
:root {
  color-scheme: light dark;
}

.card {
  color: --light-dark(slate-900, slate-100);
  background: --light-dark(white, slate-950);
  border-color: --light-dark(blue-500/20, blue-400/30);
}

/* Output */
:root {
  color-scheme: light dark;
}

.card {
  color: light-dark(var(--color-slate-900), var(--color-slate-100));
  background: light-dark(var(--color-white), var(--color-slate-950));
  border-color: light-dark(
    color-mix(in oklab, var(--color-blue-500) 20%, transparent),
    color-mix(in oklab, var(--color-blue-400) 30%, transparent)
  );
}
```

### Options (`LightDarkPluginOptions`)

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `name` | `string` | `"--light-dark"` | Custom `<dashed-ident>` function name |
| `varPrefix` | `string` | `"--color-"` | CSS custom property prefix for theme tokens |

---

## 4. `designTokensPlugin` (`--token()`)

Resolves dot-separated paths from a nested JavaScript/JSON tokens object inside both `Declaration` values and `AtRule` params (`@media`, `@container`). Prototype keys (`__proto__`, `constructor`, `toString`) are blocked via `Object.hasOwn()`.

```css
/* Input */
@media (min-width: --token(breakpoints.md)) {
  .box {
    padding: --token(spacing.lg);
    width: calc(--token(spacing.md) * 2);
  }
}

/* Output */
@media (min-width: 48rem) {
  .box {
    padding: 2rem;
    width: calc(1rem * 2);
  }
}
```

### Options (`DesignTokensPluginOptions`)

| Option | Type | Default | Description |
| :--- | :--- | :--- | :--- |
| `tokens` | `Readonly<Record<string, unknown>>` | *(required)* | Nested object of non-empty string or finite number leaf values |
| `name` | `string` | `"--token"` | Custom `<dashed-ident>` function name |

---

## Error Handling

All plugins validate options at startup and fail fast during CSS processing by throwing a PostCSS `CssSyntaxError` with the offending token, file, and line number—preventing broken custom functions, invalid hex codes, out-of-range opacity modifiers, or missing design tokens from shipping to production.

## Requirements

- **Node.js:** `>=22.12.0`
- **PostCSS:** `^8.0.0` (peer dependency)

## License

MIT © [PlanckCode](https://planckcode.com)
