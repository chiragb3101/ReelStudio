/** Copies what the browser fetches by address out of the packages it ships in. Runs before dev and build. */
import { cp, mkdir } from "node:fs/promises";

const from = (path) => new URL(`../node_modules/${path}`, import.meta.url);
const files = {
  "fonts/condensed.woff2": "@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2",
  "fonts/condensed-ext.woff2": "@fontsource/barlow-condensed/files/barlow-condensed-latin-ext-700-normal.woff2",
  "fonts/khand.woff2": "@fontsource/khand/files/khand-devanagari-700-normal.woff2",
  "fonts/round.woff2": "@fontsource/baloo-2/files/baloo-2-latin-800-normal.woff2",
  "fonts/round-hi.woff2": "@fontsource/baloo-2/files/baloo-2-devanagari-800-normal.woff2",
  "fonts/serif.woff2": "@fontsource/rozha-one/files/rozha-one-latin-400-normal.woff2",
  "fonts/serif-hi.woff2": "@fontsource/rozha-one/files/rozha-one-devanagari-400-normal.woff2",
  "fonts/poster.woff2": "@fontsource/anton/files/anton-latin-400-normal.woff2",
  "fonts/accent.woff2": "@fontsource/playfair-display/files/playfair-display-latin-800-italic.woff2",
  "fonts/body.woff2": "@fontsource-variable/dm-sans/files/dm-sans-latin-wght-normal.woff2",
  "vision/vision_wasm_internal.js": "@mediapipe/tasks-vision/wasm/vision_wasm_internal.js",
  "vision/vision_wasm_internal.wasm": "@mediapipe/tasks-vision/wasm/vision_wasm_internal.wasm",
};
for (const [to, path] of Object.entries(files)) {
  const target = new URL(`../public/${to}`, import.meta.url);
  await mkdir(new URL(".", target), { recursive: true });
  await cp(from(path), target);
}
