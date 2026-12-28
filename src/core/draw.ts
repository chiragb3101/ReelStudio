import { normal, paginate, tokenize, wordsWithin, type CaptionPage } from "./captions";
import { drawGraphic, onAccent, onDark, settle, type Box } from "./graphics";
import { display, fitText, INK, markerSpan, pill, setLettering, type Ctx } from "./paint";
import { CAPTIONS_AT } from "./safe";
import type { Segment } from "./timeline";
import { FPS, FRAME_H, FRAME_W, type CoverLayout, type Graphic, type Layout, type Style } from "./types";

export interface Picture {
  image: CanvasImageSource;
  width: number;
  height: number;
}

const FRAME: Box = { x: 0, y: 0, w: FRAME_W, h: FRAME_H };

/** Where a picture lands in a box, the whole frame unless told otherwise. */
export function place(width: number, height: number, framing: "fill" | "fit", focus: number, zoom: number, box = FRAME): Box {
  const fit = framing === "fill" ? Math.max : Math.min;
  const scale = fit(box.w / width, box.h / height) * zoom;
  const w = width * scale;
  const h = height * scale;
  const wide = width / height > box.w / box.h;
  return {
    x: box.x + (box.w - w) * (w > box.w && wide ? focus : 0.5),
    y: box.y + (box.h - h) * (h > box.h && !wide ? focus : 0.5),
    w,
    h,
  };
}

/** A take that only gets part of the frame. A face sits in the upper half of a portrait, so the crop does too. */
function drawTake(ctx: Ctx, pic: Picture, focus: number, box: Box, radius: number) {
  const wide = pic.width / pic.height > box.w / box.h;
  const at = place(pic.width, pic.height, "fill", wide ? focus : 0.3, 1, box);
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(box.x, box.y, box.w, box.h, radius);
  ctx.clip();
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(pic.image, at.x, at.y, at.w, at.h);
  ctx.restore();
}

/** A written scene, already drawn, and whether `picture` is the person cut out of their take. */
export interface Staged {
  image: CanvasImageSource | null;
  cut?: boolean;
}

/** The person in a corner of a full-screen scene, above Instagram's own text. */
const CORNER: Box = { x: 60, y: 1080, w: 500, h: 560 };
/** How far down somebody stands in front of a scene: full width, so their shoulders leave the frame and not the picture. */
const STANDS = 460;
const between = (a: Box, b: Box, p: number): Box => ({
  x: a.x + (b.x - a.x) * p,
  y: a.y + (b.y - a.y) * p,
  w: a.w + (b.w - a.w) * p,
  h: a.h + (b.h - a.h) * p,
});

/** The take and the scene written for it, sharing the frame. */
function drawTogether(ctx: Ctx, segment: Segment, picture: Picture | null, art: CanvasImageSource, layout: Layout, t: number) {
  const { shot, fresh, index } = segment;
  const p = fresh && index > 0 ? settle(t, 0, 0.45) : 1;
  const half = FRAME_H / 2;
  if (layout === "over") {
    if (picture) drawPicture(ctx, picture, shot.framing, shot.focus, 1);
    ctx.drawImage(art, 0, 0, FRAME_W, FRAME_H);
  } else if (layout === "below" || layout === "above") {
    const top = layout === "above";
    const artY = top ? -half * (1 - p) : FRAME_H - half * p;
    if (picture) drawTake(ctx, picture, shot.focus, between(FRAME, { x: 0, y: top ? half : 0, w: FRAME_W, h: half }, p), 0);
    ctx.drawImage(art, 0, artY, FRAME_W, half);
  } else if (layout === "behind") {
    ctx.drawImage(art, 0, 0, FRAME_W, FRAME_H);
    if (picture) {
      const box = place(picture.width, picture.height, "fill", shot.focus, 1);
      ctx.drawImage(picture.image, box.x, box.y + STANDS * p, box.w, box.h);
    }
  } else {
    ctx.drawImage(art, 0, 0, FRAME_W, FRAME_H);
    if (picture) {
      const box = between(FRAME, CORNER, p);
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.35)";
      ctx.shadowBlur = 50;
      ctx.shadowOffsetY = 18;
      ctx.fillStyle = "#FFFFFF";
      pill(ctx, box.x - 8 * p, box.y - 8 * p, box.w + 16 * p, box.h + 16 * p, 64 * p);
      ctx.restore();
      drawTake(ctx, picture, shot.focus, box, 56 * p);
    }
  }
}


let tiny: HTMLCanvasElement | null = null;

function drawPicture(ctx: Ctx, pic: Picture, framing: "fill" | "fit", focus: number, zoom: number) {
  const box = place(pic.width, pic.height, framing, focus, zoom);
  const covers = box.w >= FRAME_W - 1 && box.h >= FRAME_H - 1;
  if (!covers) {
    // Blur by shrinking and enlarging: ctx.filter does not exist in every Safari.
    tiny ??= document.createElement("canvas");
    tiny.width = 18;
    tiny.height = 32;
    const small = tiny.getContext("2d");
    if (small) {
      const k = Math.max(18 / pic.width, 32 / pic.height);
      const w = pic.width * k;
      const h = pic.height * k;
      small.drawImage(pic.image, (18 - w) / 2, (32 - h) / 2, w, h);
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(tiny, 0, 0, FRAME_W, FRAME_H);
      ctx.fillStyle = "rgba(16,19,21,0.55)";
      ctx.fillRect(0, 0, FRAME_W, FRAME_H);
    }
  }
  ctx.drawImage(pic.image, box.x, box.y, box.w, box.h);
}

const middleOf = (style: Style, height: number, grown: number, seam: Layout | "scene" | null) =>
  seam === "below" ? FRAME_H / 2 + grown : seam === "above" ? FRAME_H / 2 - grown : Math.min(FRAME_H - 240 - height / 2, Math.max(200 + height / 2, style.captionY * FRAME_H));

/** Captions the way a magazine would set them: quiet words on strips of paper, the one that matters in italics under a marker. */
function drawMixed(ctx: Ctx, page: CaptionPage, time: number, style: Style, stressed: ReadonlySet<string>, seam: Layout | "scene" | null) {
  let size = 78 * style.captionScale;
  const faceOf = (loud: boolean) => (loud ? `800 ${size * 1.12}px "Playfair Italic", "Rozha One", serif` : `700 ${size}px "DM Sans", Khand, "Noto Sans", sans-serif`);
  const measured = () =>
    page.words.map(({ text, start }) => {
      const loud = stressed.has(normal(text));
      ctx.font = faceOf(loud);
      return { text, start, loud, width: ctx.measureText(text).width + (loud ? size * 0.2 : 0) };
    });
  let words = measured();
  const widest = Math.max(...words.map((w) => w.width));
  if (widest > 860) {
    size *= 860 / widest;
    words = measured();
  }
  const gap = size * 0.24;
  const rows: (typeof words)[] = [[]];
  let used = 0;
  for (const w of words) {
    if (used > 0 && used + gap + w.width > 860) {
      rows.push([]);
      used = 0;
    }
    used += (used > 0 ? gap : 0) + w.width;
    rows[rows.length - 1].push(w);
  }
  const lineHeight = size * 1.42;
  const height = rows.length * lineHeight;
  const top = middleOf(style, height, (height - lineHeight) / 2, seam) - height / 2;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  rows.forEach((row, r) => {
    const wide = row.reduce((n, w) => n + w.width, 0) + gap * (row.length - 1);
    let x = (FRAME_W - wide) / 2;
    const y = top + r * lineHeight;
    ctx.fillStyle = "#FBF8F1";
    pill(ctx, x - size * 0.3, y, wide + size * 0.6, lineHeight + 1, size * 0.08);
    for (const w of row) {
      const said = time >= w.start - 0.05;
      if (w.loud && said) {
        ctx.fillStyle = style.accent;
        ctx.fillRect(x, y + size * 0.13, w.width, size * 1.16);
      }
      ctx.font = faceOf(w.loud);
      ctx.fillStyle = said ? INK : "rgba(18,23,25,0.32)";
      ctx.fillText(w.text, x + (w.loud ? size * 0.1 : 0), y + size * 1.03);
      x += w.width + gap;
    }
  });
}

function drawCaptions(ctx: Ctx, page: CaptionPage, time: number, style: Style, stressed: ReadonlySet<string>, bright: boolean, seam: Layout | "scene" | null) {
  if (style.look === "mixed") return drawMixed(ctx, page, time, style, stressed, seam);
  const texts = page.words.map((w) => w.text.toLocaleUpperCase());
  let size = 104 * style.captionScale;
  ctx.font = display(size);
  const widest = Math.max(...texts.map((t) => ctx.measureText(t).width));
  if (widest > 900) {
    size *= 900 / widest;
    ctx.font = display(size);
  }
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.lineJoin = "round";

  const gap = ctx.measureText(" ").width + size * 0.06;
  const rows: { index: number; text: string; width: number }[][] = [[]];
  let used = 0;
  texts.forEach((text, index) => {
    const width = ctx.measureText(text).width;
    if (used > 0 && used + gap + width > 900) {
      rows.push([]);
      used = 0;
    }
    used += (used > 0 ? gap : 0) + width;
    rows[rows.length - 1].push({ index, text, width });
  });

  let current = 0;
  page.words.forEach((w, i) => {
    if (time >= w.start) current = i;
  });

  const lineHeight = size * 1.16;
  const height = rows.length * lineHeight;
  // On the seam between person and scene a second line goes towards the scene, never over the face.
  const grown = (height - lineHeight) / 2;
  const middle = middleOf(style, height, grown, seam);
  const widths = rows.map((r) => r.reduce((n, w) => n + w.width, 0) + gap * (r.length - 1));

  if (style.look === "block") {
    ctx.fillStyle = "rgba(18,23,25,0.92)";
    rows.forEach((_, r) => {
      const top = middle - height / 2 + r * lineHeight;
      pill(ctx, (FRAME_W - widths[r]) / 2 - size * 0.34, top, widths[r] + size * 0.68, lineHeight + 1, size * 0.34);
    });
  }

  rows.forEach((row, r) => {
    let x = (FRAME_W - widths[r]) / 2;
    const baseline = middle - height / 2 + r * lineHeight + size * 0.92;
    for (const word of row) {
      const active = word.index === current;
      if (style.look === "marker" && active) {
        ctx.fillStyle = bright ? INK : style.accent;
        const { up, tall } = markerSpan(ctx, word.text, size);
        pill(ctx, x - size * 0.16, baseline - up, word.width + size * 0.32, tall, size * 0.26);
        ctx.fillStyle = bright ? style.accent : INK;
        ctx.fillText(word.text, x, baseline);
      } else if (bright && style.look !== "block") {
        // White or accent lettering would sink into an accent ground.
        ctx.fillStyle = INK;
        ctx.fillText(word.text, x, baseline);
      } else {
        if (style.look !== "block") {
          ctx.strokeStyle = "rgba(18,23,25,0.9)";
          ctx.lineWidth = size * 0.13;
          ctx.strokeText(word.text, x, baseline);
        }
        const lit = (style.look === "block" && active) || stressed.has(normal(word.text));
        ctx.fillStyle = lit ? style.accent : "#FFFFFF";
        ctx.fillText(word.text, x, baseline);
      }
      x += word.width + gap;
    }
  });
}

function drawCard(ctx: Ctx, line: string, accent: string) {
  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, FRAME_W, FRAME_H);
  const { size, lines } = fitText(ctx, line, 860, 1200, 190);
  ctx.fillStyle = INK;
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  const top = (FRAME_H - lines.length * size) / 2;
  lines.forEach((l, i) => ctx.fillText(l, 110, top + i * size + size * 0.8));
}

interface Prepared {
  pages: CaptionPage[];
  /** When the word that carries the line is said, in seconds from the start of the shot. */
  hit: number | null;
  stressed: Set<string>;
  /** The big lettering already shows every word, so captions would only repeat it. */
  spelledOut: boolean;
}
const prepared = new WeakMap<Segment, Prepared>();

function prepare(segment: Segment): Prepared {
  let found = prepared.get(segment);
  if (!found) {
    const { shot, words, sound, frames, kind } = segment;
    const from = sound?.start ?? 0;
    const spell = (text: string) => tokenize(text).map(normal).join(" ");
    const { graphic } = shot;
    const heard = wordsWithin(words, from, from + frames / FPS);
    const stressed = new Set(shot.emphasis?.flatMap((e) => tokenize(e).map(normal)));
    const loud = heard.find((w) => stressed.has(normal(w.text)));
    found = {
      pages: paginate(heard),
      hit: loud ? loud.start - from : null,
      stressed,
      spelledOut:
        kind === "scene" &&
        (graphic ? graphic.kind === "words" && spell(graphic.title) === spell(shot.line) : !shot.picture),
    };
    prepared.set(segment, found);
  }
  return found;
}

/** Whether a scene stands on the accent colour instead of a picture or ink. */
const isBright = ({ kind, shot, index }: Segment, picture: Picture | null) =>
  kind === "scene" && !picture && (shot.graphic?.kind ?? "words") === "words" && index % 2 === 0;

const isShown = ({ kind, shot }: Segment, picture: Picture | null) =>
  kind === "scene" && !!picture && shot.framing === "fit";

/** Scenes leave the lower part to the captions, except when the lettering is the caption. */
const WHOLE: Box = { x: 90, y: 330, w: 900, h: 1160 };
const UPPER: Box = { x: 90, y: 290, w: 900, h: 860 };
const OVERLAY: Box = { x: 90, y: 60, w: 900, h: 520 };
/** Somebody's own picture, whole, above the captions; and the same with a graphic over it. */
const SHOWN: Box = { x: 90, y: 150, w: 900, h: 1240 };
const SHOWN_BELOW: Box = { x: 90, y: 620, w: 900, h: 760 };
const HEADING: Box = { x: 90, y: 190, w: 900, h: 370 };
const SHOWN_CAPTIONS = 0.79;

/** A picture that must be seen whole, like a screenshot: a card that lands and slowly grows. */
function drawShown(ctx: Ctx, picture: Picture, box: Box, t: number, seconds: number, first: boolean) {
  const landed = first ? 1 : settle(t, 0, 0.5);
  const scale = Math.min(box.w / picture.width, box.h / picture.height) * (0.95 + 0.05 * (t / seconds));
  const w = picture.width * scale;
  const h = picture.height * scale;
  const x = box.x + (box.w - w) / 2;
  const y = box.y + (box.h - h) / 2 + 140 * (1 - landed);
  ctx.save();
  ctx.globalAlpha = landed;
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 70;
  ctx.shadowOffsetY = 26;
  ctx.fillStyle = INK;
  pill(ctx, x, y, w, h, 44);
  ctx.shadowColor = "transparent";
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.min(44, w / 2, h / 2));
  ctx.clip();
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(picture.image, x, y, w, h);
  ctx.restore();
}

function drawScene(ctx: Ctx, segment: Segment, t: number, picture: Picture | null, style: Style, whole: boolean) {
  const { shot, index, frames } = segment;
  const seconds = frames / FPS;
  const from = segment.sound?.start ?? 0;
  const words = from ? segment.words.map((w) => ({ ...w, start: w.start - from, end: w.end - from })) : segment.words;
  const shown = isShown(segment, picture) ? picture : null;
  const graphic: Graphic | null =
    shot.graphic ?? (picture ? null : { kind: "words", title: shot.line, items: [], prefix: "", suffix: "" });
  let colours = onDark(style.accent);
  if (picture && !shown) {
    // A slow push in or out keeps a still picture alive.
    const along = t / seconds;
    drawPicture(ctx, picture, "fill", shot.focus, 1.05 + 0.13 * (index % 2 ? 1 - along : along));
    ctx.fillStyle = `rgba(12,14,15,${graphic ? 0.5 : 0.1})`;
    ctx.fillRect(0, 0, FRAME_W, FRAME_H);
  } else {
    const bright = isBright(segment, picture);
    if (bright) colours = onAccent(style.accent);
    ctx.fillStyle = bright ? style.accent : INK;
    ctx.fillRect(0, 0, FRAME_W, FRAME_H);
    // One soft light drifting across the ground.
    const x = FRAME_W * (0.15 + 0.5 * (t / seconds));
    const glow = ctx.createRadialGradient(x, 420, 0, x, 420, 1100);
    glow.addColorStop(0, bright ? "rgba(255,255,255,0.4)" : `${style.accent}40`);
    glow.addColorStop(1, bright ? "rgba(255,255,255,0)" : `${style.accent}00`);
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, FRAME_W, FRAME_H);
  }
  if (shown) drawShown(ctx, shown, graphic ? SHOWN_BELOW : SHOWN, t, seconds, index === 0);
  if (graphic) {
    // The very first frame is what makes someone stop, so it already has its words.
    drawGraphic({ ctx, graphic, ready: index === 0, t, seconds, words, emphasis: shot.emphasis ?? [], box: shown ? HEADING : whole ? WHOLE : UPPER, colours });
  }
}

/** A graphic over footage: a panel in the top of the frame, clear of a face and the captions. */
function drawOverlay(ctx: Ctx, segment: Segment, graphic: Graphic, t: number, style: Style) {
  const seconds = segment.frames / FPS;
  const from = segment.sound?.start ?? 0;
  const shown = settle(t, 0.15, 0.4) * (1 - settle(t, seconds - 0.3, 0.25));
  if (shown <= 0) return;
  ctx.save();
  ctx.globalAlpha = shown;
  ctx.translate(FRAME_W / 2, 200 - 60 * (1 - shown));
  ctx.scale(0.72, 0.72);
  ctx.translate(-FRAME_W / 2, 0);
  ctx.fillStyle = "rgba(18,23,25,0.86)";
  pill(ctx, 20, 0, FRAME_W - 40, OVERLAY.h + 120, 64);
  drawGraphic({
    ctx,
    graphic,
    t: t - 0.15,
    seconds,
    words: segment.words.map((w) => ({ ...w, start: w.start - from, end: w.end - from })),
    emphasis: segment.shot.emphasis ?? [],
    box: OVERLAY,
    colours: onDark(style.accent),
  });
  ctx.restore();
}

/** Seconds either side of a cut that a transition takes. */
const TURN = 0.2;
/** Of the frame's height. It passes over the cut; covering the whole frame would read as a blank one. */
const BAND = 0.34;

/** Drawn over the whole frame. Each half depends on one shot only, so nothing decodes two videos at once. */
function drawTransition(ctx: Ctx, segment: Segment, t: number, accent: string) {
  const left = segment.frames / FPS - t;
  const arriving = segment.index > 0 && t < TURN ? segment.shot.transition : undefined;
  const leaving = left <= TURN ? segment.leaves : undefined;
  if (arriving === "fade" || leaving === "fade") {
    ctx.fillStyle = `rgba(12,14,15,${arriving === "fade" ? 1 - t / TURN : 1 - left / TURN})`;
    ctx.fillRect(0, 0, FRAME_W, FRAME_H);
  }
  if (arriving === "wipe" || leaving === "wipe") {
    const along = arriving === "wipe" ? 0.5 + t / TURN / 2 : 0.5 - left / TURN / 2;
    const tall = FRAME_H * BAND;
    const slant = 150;
    const y = FRAME_H + slant - (FRAME_H + tall + 2 * slant) * along;
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, y + slant);
    ctx.lineTo(FRAME_W, y);
    ctx.lineTo(FRAME_W, y + tall);
    ctx.lineTo(0, y + tall + slant);
    ctx.fill();
  }
}

/** Frames of a whip on either side of a cut, as in public/stage.js. */
const WHIP = 7;

/** A take on its own: it creeps in, and leans in for a moment on the word that carries the line. */
function drawAlone(ctx: Ctx, segment: Segment, picture: Picture, frame: number, style: Style, hit: number | null) {
  const { shot, index, frames } = segment;
  const t = frame / FPS;
  let zoom = 1;
  if (style.punchIn && shot.framing === "fill") {
    // Tightening every other shot hides the jump between takes from one position.
    zoom = (index % 2 === 1 ? 1.1 : 1) + 0.03 * (frame / frames);
    // Too near the cut, it would only look like a mistake.
    if (hit !== null && hit > 0.5) zoom *= 1 + 0.11 * settle(t, hit - 0.06, 0.16) * (1 - settle(t, hit + 0.9, 0.3));
  }
  const left = frames - frame;
  const whip =
    segment.leaves === "whip" && left < WHIP ? -((1 - left / WHIP) ** 2.2) : index > 0 && shot.transition === "whip" && frame < WHIP ? (1 - frame / WHIP) ** 3 : 0;
  const once = () => {
    ctx.save();
    // Around the face, so that it does not climb out of the frame.
    ctx.translate(FRAME_W / 2, FRAME_H * 0.38);
    ctx.scale(zoom, zoom);
    ctx.translate(-FRAME_W / 2, -FRAME_H * 0.38);
    drawPicture(ctx, picture, shot.framing, shot.focus, 1);
    ctx.restore();
  };
  if (!whip) return once();
  // Smeared along the way it goes, with itself above and below so no edge shows.
  for (let i = 0; i < 6; i++) {
    const y = whip * FRAME_H * (1 - i * 0.07);
    ctx.save();
    ctx.globalAlpha = 1 / (i + 1);
    ctx.translate(0, y);
    once();
    ctx.translate(0, y < 0 ? FRAME_H : -FRAME_H);
    once();
    ctx.restore();
  }
}

/** Paint one reel frame. Preview and export both go through here, so they cannot differ. */
export function drawFrame(
  ctx: Ctx,
  segment: Segment,
  frameInSegment: number,
  picture: Picture | null,
  style: Style,
  staged: Staged = { image: null },
): void {
  const { shot, kind, index } = segment;
  const t = frameInSegment / FPS;
  setLettering(style.lettering);
  if (kind === "card") {
    drawCard(ctx, shot.line, style.accent);
    drawTransition(ctx, segment, t, style.accent);
    return;
  }
  const { pages, stressed, spelledOut, hit } = prepare(segment);
  const art = staged.image;
  const layout = art && segment.layout === "behind" && !staged.cut ? "corner" : segment.layout;
  ctx.fillStyle = "#101315";
  ctx.fillRect(0, 0, FRAME_W, FRAME_H);
  ctx.save();
  if (index > 0 && shot.transition === "zoom") {
    const grow = 1 + 0.22 * (1 - settle(t, 0, 0.45));
    ctx.translate(FRAME_W / 2, FRAME_H / 2);
    ctx.scale(grow, grow);
    ctx.translate(-FRAME_W / 2, -FRAME_H / 2);
  }
  if (art && layout === "scene") {
    ctx.drawImage(art, 0, 0, FRAME_W, FRAME_H);
  } else if (art && layout && layout !== "scene") {
    drawTogether(ctx, segment, picture, art, layout, t);
  } else if (kind === "scene") {
    drawScene(ctx, segment, t, picture, style, spelledOut);
  } else if (picture) {
    drawAlone(ctx, segment, picture, frameInSegment, style, hit);
  }
  ctx.restore();
  if (kind === "clip" && shot.graphic && !art) drawOverlay(ctx, segment, shot.graphic, t, style);
  if (style.captionsOn && !(art ? shot.art?.speaks : spelledOut)) {
    const time = (segment.sound?.start ?? 0) + t;
    const page = pages.find((p) => time >= p.start && time < p.end);
    const fixed = art && layout ? CAPTIONS_AT[layout] : isShown(segment, picture) ? Math.max(style.captionY, SHOWN_CAPTIONS) : undefined;
    const place = fixed ? { ...style, captionY: fixed } : style;
    if (page) drawCaptions(ctx, page, time, place, stressed, !art && isBright(segment, picture), art ? (layout ?? null) : null);
  }
  drawTransition(ctx, segment, t, style.accent);
}

export function drawCover(
  ctx: Ctx,
  picture: Picture | null,
  cover: { title: string; layout: CoverLayout },
  shot: { framing: "fill" | "fit"; focus: number },
  accent: string,
): void {
  const title = cover.title.trim();
  if (!picture) {
    drawCard(ctx, title || " ", accent);
    return;
  }
  ctx.fillStyle = "#101315";
  ctx.fillRect(0, 0, FRAME_W, FRAME_H);
  drawPicture(ctx, picture, shot.framing, shot.focus, 1);
  if (!title) return;

  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  // The profile grid crops the cover to its middle 3:4, y 240 to 1680. Titles stay inside it.
  if (cover.layout === "split") {
    const { size, lines } = fitText(ctx, title, 880, 460, 170);
    const height = Math.max(420, lines.length * size + 120);
    const top = 1680 - height;
    ctx.fillStyle = accent;
    pill(ctx, 0, top, FRAME_W, FRAME_H - top + 120, 90);
    ctx.fillStyle = INK;
    lines.forEach((l, i) => ctx.fillText(l, 90, top + 50 + i * size + size * 0.8));
    return;
  }
  const { size, lines } = fitText(ctx, title, 840, 640, 180);
  const lineHeight = size * 1.06;
  const height = lines.length * lineHeight;
  const top = cover.layout === "top" ? 330 : 1590 - height;
  lines.forEach((l, i) => {
    const y = top + i * lineHeight;
    ctx.fillStyle = accent;
    pill(ctx, 74, y, ctx.measureText(l).width + 72, lineHeight + 1, size * 0.24);
  });
  ctx.fillStyle = INK;
  lines.forEach((l, i) => ctx.fillText(l, 110, top + i * lineHeight + size * 0.88));
}
