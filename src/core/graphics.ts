import { normal, tokenize } from "./captions";
import { display, fitText, INK, markerSpan, pill, type Ctx } from "./paint";
import type { Graphic, Word } from "./types";

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Colours for one ground, so the same graphic reads on a photo, on ink and on the accent. */
export interface Palette {
  text: string;
  soft: string;
  mark: string;
  onMark: string;
}
export const onDark = (accent: string): Palette => ({
  text: "#FFFFFF",
  soft: "rgba(255,255,255,0.18)",
  mark: accent,
  onMark: INK,
});
export const onAccent = (accent: string): Palette => ({
  text: INK,
  soft: "rgba(18,23,25,0.14)",
  mark: INK,
  onMark: accent,
});

const clamp = (n: number) => Math.min(1, Math.max(0, n));
/** 0 to 1 over `length` seconds from `at`: fast, then settling. */
export const settle = (t: number, at: number, length: number) => 1 - (1 - clamp((t - at) / length)) ** 4;
/** The same, going slightly past and coming back. */
const spring = (t: number, at: number, length: number) => {
  const p = clamp((t - at) / length) - 1;
  return 1 + 2.4 * p ** 3 + 1.4 * p ** 2;
};

/**
 * When each part should appear, in seconds from the start of the scene: as it is said, where the
 * voice says it, and evenly between its neighbours where it does not.
 */
export function cues(parts: readonly string[], words: readonly Word[], seconds: number): number[] {
  const last = Math.max(0.2, seconds * 0.72);
  const at: (number | null)[] = [];
  let from = 0;
  for (const part of parts) {
    const wanted = tokenize(part).map(normal).filter((t) => t.length > 2 || /\d/.test(t));
    const hit = words.findIndex((w, i) => {
      const said = normal(w.text);
      return i >= from && wanted.some((t) => t === said || (t.length > 4 && said.length > 4 && t.slice(0, 5) === said.slice(0, 5)));
    });
    at.push(hit < 0 ? null : Math.max(0, words[hit].start - 0.12));
    if (hit >= 0) from = hit + 1;
  }
  const out: number[] = [];
  for (let i = 0; i < at.length; i++) {
    const before = out[i - 1] ?? -0.15;
    let time = at[i];
    if (time === null) {
      let j = i;
      while (j < at.length && at[j] === null) j++;
      const next = at[j] ?? last;
      time = before + (Math.max(next, before) - before) / (j - i + 1);
    }
    // A heading alone is a dull picture, so the first part never waits long for its word.
    if (i === 0) time = Math.min(time, at[0] === null ? 0.3 : 0.8);
    out.push(Math.min(Math.max(time, before + 0.15), last + i * 0.1));
  }
  return out;
}

const formatted = (value: number, target: number) => {
  const digits = Number.isInteger(target) ? 0 : Math.min(2, String(target).split(".")[1]?.length ?? 0);
  // Written the same way whoever's phone renders it, so preview and file agree everywhere.
  return value.toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: digits });
};

interface Scene {
  ctx: Ctx;
  graphic: Graphic;
  /** Seconds since the scene began, and how long it lasts. */
  t: number;
  seconds: number;
  words: readonly Word[];
  emphasis: readonly string[];
  box: Box;
  colours: Palette;
  /** Lettering is all there from the first frame, and only the marker moves. */
  ready?: boolean;
}

/** Draw `paint` faded and lifted into place. */
function enter(ctx: Ctx, p: number, dx: number, dy: number, paint: () => void) {
  if (p <= 0) return;
  ctx.save();
  ctx.globalAlpha *= Math.min(1, p * 1.4);
  ctx.translate(dx * (1 - p), dy * (1 - p));
  paint();
  ctx.restore();
}

function heading({ ctx, graphic, t, box, colours }: Scene, y: number, room: number): number {
  const title = graphic.title.trim().toLocaleUpperCase();
  if (!title) return y;
  const { size, lines } = fitText(ctx, title, box.w, room, 96, 1.05);
  enter(ctx, settle(t, 0.05, 0.5), 0, 40, () => {
    ctx.font = display(size);
    ctx.fillStyle = colours.text;
    ctx.textAlign = "left";
    lines.forEach((l, i) => ctx.fillText(l, box.x, y + size * 0.85 + i * size * 1.05));
  });
  return y + lines.length * size * 1.05 + 56;
}

function drawWords({ ctx, graphic, t, seconds, words, emphasis, box, colours, ready }: Scene) {
  const leading = 1.08;
  const { size, lines } = fitText(ctx, graphic.title.toLocaleUpperCase(), box.w - 30, box.h, 230, leading);
  const stressed = new Set(emphasis.flatMap((e) => tokenize(e).map(normal)));
  const tokens = lines.flatMap((l, row) => l.split(" ").map((text) => ({ text, row })));
  const said = tokenize(graphic.title);
  // Follow the voice word by word when it says exactly this; otherwise keep a steady beat.
  const same = said.length === words.length && said.every((w, i) => normal(w) === normal(words[i].text));
  const beat = Math.min(0.16, (seconds * 0.4) / tokens.length);
  const top = box.y + (box.h - lines.length * size * leading) / 2;
  ctx.font = display(size);
  ctx.textAlign = "left";
  const space = ctx.measureText(" ").width;
  let x = box.x;
  let row = 0;
  tokens.forEach(({ text, row: r }, i) => {
    if (r !== row) {
      row = r;
      x = box.x;
    }
    const at = same && said.length === tokens.length ? Math.max(0, words[i].start - 0.08) : 0.05 + i * beat;
    const width = ctx.measureText(text).width;
    const left = x;
    const base = top + r * size * leading + size * 0.86;
    const marked = stressed.has(normal(text));
    enter(ctx, ready ? 1 : settle(t, at, 0.32), 0, size * 0.45, () => {
      ctx.fillStyle = colours.text;
      ctx.fillText(text, left, base);
      const drawn = marked ? (width + size * 0.18) * settle(t, at + 0.06, 0.35) : 0;
      if (drawn <= 0) return;
      ctx.fillStyle = colours.mark;
      const { up, tall } = markerSpan(ctx, text, size);
      pill(ctx, left - size * 0.09, base - up, drawn, tall, size * 0.16);
      // Letters turn as the marker passes them, so the word can be read throughout.
      ctx.beginPath();
      ctx.rect(left - size * 0.09, base - up, drawn, tall);
      ctx.clip();
      ctx.fillStyle = colours.onMark;
      ctx.fillText(text, left, base);
    });
    x += width + space;
  });
}

function drawNumber(scene: Scene) {
  const { ctx, graphic, t, box, colours, words, seconds } = scene;
  const { prefix, suffix } = graphic;
  const { text = "", value = 0 } = graphic.items[0] ?? {};
  const [at] = cues([`${prefix}${value}${suffix}`], words, seconds);
  const start = Math.min(at, 0.5);
  const label = fitText(ctx, (text || graphic.title).toLocaleUpperCase(), box.w, box.h * 0.32, 104, 1.05);
  const big = fitText(ctx, `${prefix}${formatted(value, value)}${suffix}`.replaceAll(" ", "\u00a0"), box.w, box.h * 0.56, 480);
  const share = suffix.trim() === "%" && value >= 0 && value <= 100;
  const height = big.size * 0.86 + 90 + label.lines.length * label.size * 1.05;
  const top = box.y + (box.h - height) / 2;
  const middle = box.x + box.w / 2;
  const p = settle(t, start, 1.1);
  enter(ctx, spring(t, start, 0.5), 0, 90, () => {
    ctx.font = display(big.size);
    ctx.textAlign = "center";
    ctx.fillStyle = colours.mark;
    ctx.fillText(`${prefix}${formatted(value * p, value)}${suffix}`, middle, top + big.size * 0.78);
  });
  const y = top + big.size * 0.86 + 20;
  ctx.fillStyle = colours.soft;
  pill(ctx, box.x + 60, y, (box.w - 120) * settle(t, start, 0.5), 18, 9);
  ctx.fillStyle = colours.mark;
  pill(ctx, box.x + 60, y, (box.w - 120) * p * (share ? value / 100 : 1), 18, 9);
  enter(ctx, settle(t, start + 0.25, 0.45), 0, 40, () => {
    ctx.font = display(label.size);
    ctx.textAlign = "center";
    ctx.fillStyle = colours.text;
    label.lines.forEach((l, i) => ctx.fillText(l, middle, y + 70 + label.size * 0.85 + i * label.size * 1.05));
  });
}

function drawList(scene: Scene) {
  const { ctx, graphic, t, seconds, words, box, colours } = scene;
  const { items } = graphic;
  const at = cues(items.map((i) => i.text), words, seconds);
  const row = Math.min(240, (box.h - (graphic.title ? 170 : 0)) / items.length);
  const used = row * items.length + (graphic.title ? 170 : 0);
  let y = heading(scene, box.y + (box.h - used) / 2, 120);
  items.forEach((item, i) => {
    const mid = y + row / 2;
    const disc = Math.min(96, row * 0.7);
    enter(ctx, settle(t, at[i], 0.45), -140, 0, () => {
      ctx.fillStyle = colours.mark;
      const pop = spring(t, at[i], 0.45) * disc;
      pill(ctx, box.x + (disc - pop) / 2, mid - pop / 2, pop, pop, pop / 2);
      ctx.textAlign = "center";
      ctx.fillStyle = colours.onMark;
      ctx.font = display(disc * 0.66);
      ctx.fillText(String(i + 1), box.x + disc / 2, mid + disc * 0.23);
      const text = fitText(ctx, item.text, box.w - disc - 40, row * 0.86, 112, 1.02);
      ctx.textAlign = "left";
      ctx.fillStyle = colours.text;
      const first = mid - (text.lines.length * text.size * 1.02) / 2 + text.size * 0.84;
      text.lines.forEach((l, k) => ctx.fillText(l, box.x + disc + 40, first + k * text.size * 1.02));
    });
    y += row;
  });
}

function drawVersus(scene: Scene) {
  const { ctx, graphic, t, seconds, words, box, colours } = scene;
  const pair = graphic.items.slice(0, 2);
  const at = cues(pair.map((i) => i.text), words, seconds);
  const top = heading(scene, box.y, 120);
  const gap = 36;
  const h = Math.min(340, (box.y + box.h - top - gap) / 2);
  const second = settle(t, at[1] ?? 0, 0.4);
  pair.forEach((item, i) => {
    const y = top + i * (h + gap);
    enter(ctx, settle(t, at[i], 0.45), i ? 160 : -160, 0, () => {
      // The first gives way when the second arrives.
      if (!i) ctx.globalAlpha *= 1 - 0.45 * second;
      ctx.fillStyle = i ? colours.mark : colours.soft;
      pill(ctx, box.x, y, box.w, h, 48);
      const text = fitText(ctx, item.text, box.w - 110, h - 60, 128, 1.04);
      ctx.fillStyle = i ? colours.onMark : colours.text;
      ctx.textAlign = "center";
      const first = y + (h - text.lines.length * text.size * 1.04) / 2 + text.size * 0.84;
      text.lines.forEach((l, k) => ctx.fillText(l, box.x + box.w / 2, first + k * text.size * 1.04));
    });
  });
}

function drawChart(scene: Scene) {
  const { ctx, graphic, t, seconds, words, box, colours } = scene;
  const { items, prefix, suffix } = graphic;
  const at = cues(items.map((i) => i.text), words, seconds);
  const top = heading(scene, box.y, 200);
  const row = Math.min(300, (box.y + box.h - top) / items.length);
  const most = Math.max(...items.map((i) => Math.abs(i.value)), 1e-9);
  items.forEach((item, i) => {
    const y = top + i * row;
    const size = Math.min(88, row * 0.34);
    const p = settle(t, at[i], 0.9);
    enter(ctx, settle(t, at[i], 0.35), 0, 30, () => {
      ctx.fillStyle = colours.text;
      ctx.font = display(size);
      const value = `${prefix}${formatted(item.value * p, item.value)}${suffix}`;
      ctx.textAlign = "right";
      ctx.fillText(value, box.x + box.w, y + size * 0.86);
      const room = box.w - ctx.measureText(`${prefix}${formatted(item.value, item.value)}${suffix}`).width - 40;
      const label = fitText(ctx, item.text, room, size * 1.1, size);
      ctx.textAlign = "left";
      ctx.fillText(label.lines.join(" "), box.x, y + size * 0.86, room);
      const thick = Math.min(96, row * 0.34);
      ctx.fillStyle = colours.soft;
      pill(ctx, box.x, y + size * 1.15, box.w, thick, thick / 2);
      ctx.fillStyle = Math.abs(item.value) === most ? colours.mark : colours.text;
      pill(ctx, box.x, y + size * 1.15, Math.max(thick, (box.w * Math.abs(item.value)) / most) * p, thick, thick / 2);
    });
  });
}

function drawFlow(scene: Scene) {
  const { ctx, graphic, t, seconds, words, box, colours } = scene;
  const { items } = graphic;
  const at = cues(items.map((i) => i.text), words, seconds);
  const top = heading(scene, box.y, 120);
  const arrow = 70;
  const h = Math.min(190, (box.y + box.h - top - arrow * (items.length - 1)) / items.length);
  items.forEach((item, i) => {
    const y = top + i * (h + arrow);
    const middle = box.x + box.w / 2;
    if (i) {
      const grown = settle(t, at[i] - 0.25, 0.3) * (arrow - 16);
      if (grown > 0) {
        ctx.strokeStyle = colours.mark;
        ctx.lineWidth = 10;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(middle, y - arrow + 8);
        ctx.lineTo(middle, y - arrow + 8 + grown);
        ctx.moveTo(middle - 20, y - arrow + grown - 12);
        ctx.lineTo(middle, y - arrow + 8 + grown);
        ctx.lineTo(middle + 20, y - arrow + grown - 12);
        ctx.stroke();
      }
    }
    enter(ctx, spring(t, at[i], 0.45), 0, 50, () => {
      const end = i === items.length - 1;
      ctx.fillStyle = end ? colours.mark : colours.soft;
      pill(ctx, box.x + 50, y, box.w - 100, h, h / 2);
      const text = fitText(ctx, item.text, box.w - 220, h - 36, 92, 1.02);
      ctx.fillStyle = end ? colours.onMark : colours.text;
      ctx.textAlign = "center";
      const first = y + (h - text.lines.length * text.size * 1.02) / 2 + text.size * 0.84;
      text.lines.forEach((l, k) => ctx.fillText(l, middle, first + k * text.size * 1.02));
    });
  });
}

const DRAW: Record<Graphic["kind"], (scene: Scene) => void> = {
  words: drawWords,
  number: drawNumber,
  list: drawList,
  versus: drawVersus,
  chart: drawChart,
  flow: drawFlow,
};

/** Paint a motion graphic at one moment. Depends only on its arguments, so any frame can be redrawn. */
export function drawGraphic(scene: Scene): void {
  const { ctx, box, t, seconds } = scene;
  ctx.save();
  ctx.textBaseline = "alphabetic";
  // Never quite still.
  const grow = 1 + 0.03 * clamp(t / seconds);
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  ctx.translate(cx, cy);
  ctx.scale(grow, grow);
  ctx.translate(-cx, -cy);
  DRAW[scene.graphic.kind](scene);
  ctx.restore();
}

/**
 * Make a graphic drawable whatever a model or a person put in it, or turn it down.
 * A number or chart without real values, for example, has nothing to show.
 */
export function tidyGraphic(g: Graphic): Graphic | null {
  const items = g.items
    .map((i) => ({ text: i.text.replace(/\s+/g, " ").trim().slice(0, 80), value: Number.isFinite(i.value) ? i.value : 0 }))
    .filter((i) => i.text || g.kind === "number");
  const base = { ...g, title: g.title.replace(/\s+/g, " ").trim().slice(0, 140), prefix: g.prefix.slice(0, 4), suffix: g.suffix.slice(0, 8) };
  const cut = (n: number) => ({ ...base, items: items.slice(0, n) });
  switch (g.kind) {
    case "words":
      return base.title ? { ...base, items: [] } : null;
    case "number":
      return items.length && (items[0].text || base.title) ? cut(1) : null;
    case "versus":
      return items.length >= 2 ? cut(2) : null;
    case "chart":
      return items.length >= 2 && items.some((i) => i.value !== 0) ? cut(5) : null;
    case "list":
      return items.length >= 2 ? cut(5) : null;
    case "flow":
      return items.length >= 2 ? cut(4) : null;
  }
}
