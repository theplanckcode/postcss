# @planckcode/postcss

Minimal-byte PostCSS 8 plugins for modern CSS pipelines.

## Installation

```bash
pnpm add -D @planckcode/postcss postcss
```

## Usage

Compile `--fluid(min, max)` declarations into responsive CSS `clamp()` values (defaulting to a `400px`–`1400px` viewport range, with optional inline viewport overrides):

```css
/* Input */
h1 {
  font-size: --fluid(24, 48);
  margin-block: --fluid(16, 64, 600, 1200);
}
```

## Requirements

* Node.js `>=22.12.0`
* PostCSS `^8.0.0`

## License

MIT © [Planckcode](https://planckcode.com)
