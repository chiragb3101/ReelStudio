/** Longest side a cut-out is kept at: larger than it ever stands in a reel. */
export const MAX_CUT = 1400;

/**
 * Takes away the plain ground a thing was photographed on, from the edges inwards, in place.
 * Returns the box around what is left, or null when the ground is not plain and the picture should stay whole.
 */
export function isolate(data: Uint8ClampedArray, w: number, h: number): { x: number; y: number; w: number; h: number } | null {
  const edge: number[] = [];
  for (let x = 0; x < w; x++) edge.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) edge.push(y * w, y * w + w - 1);
  const middle = (n: number) => {
    const all = edge.map((i) => data[i * 4 + n]).sort((a, b) => a - b);
    return all[Math.floor(all.length / 2)];
  };
  const ground = [middle(0), middle(1), middle(2)];
  const off = (i: number) => Math.max(...ground.map((g, n) => Math.abs(data[i * 4 + n] - g)));
  // The thing may touch an edge, such as an arm that comes from below, but not most of them.
  if (edge.filter((i) => off(i) < 26).length < edge.length * 0.72) return null;

  const NEAR = 30;
  const gone = new Uint8Array(w * h);
  const queue = edge.filter((i) => off(i) < NEAR);
  for (const i of queue) gone[i] = 1;
  for (let i = queue.pop(); i !== undefined; i = queue.pop()) {
    const x = i % w;
    for (const k of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
      if (k < 0 || k >= gone.length || gone[k] || off(k) >= NEAR) continue;
      gone[k] = 1;
      queue.push(k);
    }
  }
  let left = 0;
  const box = { l: w, t: h, r: -1, b: -1 };
  for (let i = 0; i < gone.length; i++) {
    if (gone[i]) {
      data[i * 4 + 3] = 0;
      continue;
    }
    left++;
    const [x, y] = [i % w, Math.floor(i / w)];
    box.l = Math.min(box.l, x);
    box.r = Math.max(box.r, x);
    box.t = Math.min(box.t, y);
    box.b = Math.max(box.b, y);
    // Beside the ground a pixel is part of both. Fading it hides the halo.
    const beside = (x > 0 && gone[i - 1]) || (x < w - 1 && gone[i + 1]) || (y > 0 && gone[i - w]) || (y < h - 1 && gone[i + w]);
    if (beside) data[i * 4 + 3] = Math.min(255, Math.max(70, off(i) * 2.2));
  }
  const share = left / gone.length;
  if (share < 0.03 || share > 0.9) return null;
  return { x: box.l, y: box.t, w: box.r - box.l + 1, h: box.b - box.t + 1 };
}
