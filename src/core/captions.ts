import { inDevanagari, soundsLike } from "./hindi";
import type { Word } from "./types";

export const normal = (w: string) =>
  w.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{M}\p{N}]/gu, "");

export function tokenize(text: string): string[] {
  const out: string[] = [];
  for (const t of text.trim().split(/\s+/).filter(Boolean)) {
    // A lone dash or quote is not a word; hang it on the one before.
    if (!normal(t) && out.length) out[out.length - 1] += ` ${t}`;
    else out.push(t);
  }
  return out;
}

function similarity(a: string, b: string): number {
  if (a === b) return 1;
  if (!a || !b) return 0;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        prev[j] + 1,
        row[j - 1] + 1,
        prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
    }
    prev = row;
  }
  return 1 - prev[b.length] / Math.max(a.length, b.length);
}

const SAME = 0.6;

/** Order-preserving best alignment; result[i] is the index in `b` matched to a[i], or -1. */
export function alignTokens(a: readonly string[], b: readonly string[]): number[] {
  // Hindi is heard in one script and may be written in the other, so it is compared by sound.
  const key = a.some(inDevanagari) || b.some(inDevanagari) ? soundsLike : normal;
  const A = a.map(key);
  const B = b.map(key);
  const score = Array.from({ length: A.length + 1 }, () => new Float64Array(B.length + 1));
  const sim = (i: number, j: number) => {
    const s = similarity(A[i], B[j]);
    return s >= SAME ? s : -1;
  };
  for (let i = A.length - 1; i >= 0; i--) {
    for (let j = B.length - 1; j >= 0; j--) {
      const s = sim(i, j);
      score[i][j] = Math.max(
        score[i + 1][j],
        score[i][j + 1],
        s > 0 ? s + score[i + 1][j + 1] : 0,
      );
    }
  }
  const match = new Array<number>(A.length).fill(-1);
  let i = 0;
  let j = 0;
  while (i < A.length && j < B.length) {
    const s = sim(i, j);
    if (s > 0 && Math.abs(score[i][j] - (s + score[i + 1][j + 1])) < 1e-9) {
      match[i++] = j++;
    } else if (score[i + 1][j] >= score[i][j + 1]) i++;
    else j++;
  }
  return match;
}

/** Speech models hear "under charge" or "here is" where the script has one word. */
function joinSplitWords(heard: readonly Word[], tokens: readonly string[]): Word[] {
  const script = tokens.map(normal);
  const best = (text: string) => Math.max(0, ...script.map((t) => similarity(normal(text), t)));
  const out: Word[] = [];
  for (let i = 0; i < heard.length; i++) {
    const a = heard[i];
    const b = heard[i + 1];
    if (b) {
      const joined = a.text + b.text;
      const score = best(joined);
      if (score >= 0.8 && score > best(a.text) && score > best(b.text)) {
        out.push({ text: joined, start: a.start, end: b.end });
        i++;
        continue;
      }
    }
    out.push({ ...a });
  }
  return out;
}

/** Speech models report the first word after a pause late. Pull it back to where the sound begins. */
export function snapToSpeech(
  words: readonly Word[],
  speech: ReadonlyArray<{ start: number; end: number }>,
): Word[] {
  return words.map((w, i) => {
    const before = words[i - 1]?.end ?? -Infinity;
    const region = speech.find((r) => r.start <= w.start && w.start - r.start < 0.5);
    return region && before <= region.start + 0.1 ? { ...w, start: Math.max(before, region.start) } : { ...w };
  });
}

/**
 * Captions must show what was actually said, spelled the way the creator wrote it.
 * Words that match the script take its spelling and punctuation; ad-libs stay as heard.
 */
export function withScriptSpelling(raw: readonly Word[], script: string): Word[] {
  // Drop dashes left hanging after a word; they read as clutter on screen.
  const tokens = tokenize(script).map((t) => t.split(" ")[0]);
  const heard = joinSplitWords(raw, tokens);
  const match = alignTokens(
    heard.map((w) => w.text),
    tokens,
  );
  const out: Word[] = [];
  let i = 0;
  while (i < heard.length) {
    if (match[i] >= 0) {
      out.push({ ...heard[i], text: tokens[match[i]] });
      i++;
      continue;
    }
    let j = i;
    while (j < heard.length && match[j] < 0) j++;
    const run = heard.slice(i, j);
    const missing = tokens.slice(i > 0 ? match[i - 1] + 1 : 0, j < heard.length ? match[j] : tokens.length);
    // "on the charge" where the script has "undercharge": a mishearing, not an ad-lib.
    const said = run.map((w) => w.text).join("");
    const meant = missing.join("");
    const key = inDevanagari(said + meant) ? soundsLike : normal;
    const same = similarity(key(said), key(meant));
    // One word in place of one, where the script is followed beside it.
    const slip = run.length === 1 && missing.length === 1 && heard.length > 2;
    if (slip || (missing.length && run.length <= 4 && missing.length <= 4 && same >= 0.5)) {
      out.push(...spread(missing, [{ start: run[0].start, end: run[run.length - 1].end }]));
    } else out.push(...run.map((w) => ({ ...w })));
    i = j;
  }
  return out;
}

/** Apply the creator's edited caption text, keeping the timing of every word that survived. */
export function retime(words: readonly Word[], text: string): Word[] {
  const tokens = tokenize(text);
  if (tokens.length === 0) return [];
  const first = words[0];
  const last = words[words.length - 1];
  if (!first || !last) return [];
  const match = alignTokens(
    tokens,
    words.map((w) => w.text),
  );
  const out: Word[] = [];
  let i = 0;
  while (i < tokens.length) {
    if (match[i] >= 0) {
      const w = words[match[i]];
      out.push({ text: tokens[i], start: w.start, end: w.end });
      i++;
      continue;
    }
    let j = i;
    while (j < tokens.length && match[j] < 0) j++;
    const prev = i > 0 ? words[match[i - 1]] : undefined;
    const next = j < tokens.length ? words[match[j]] : undefined;
    let from = prev ? prev.end : first.start;
    let to = next ? next.start : last.end;
    const need = 0.12 * (j - i);
    if (to - from < need) {
      // No gap to fill: borrow the time of the neighbour being extended.
      if (prev) {
        const kept = out[out.length - 1];
        from = kept.start + (kept.end - kept.start) / 2;
        kept.end = from;
        to = Math.max(to, prev.end);
      } else if (next) {
        from = Math.max(0, next.start - need);
        to = next.start;
      }
    }
    if (to <= from) to = from + need;
    out.push(...spread(tokens.slice(i, j), [{ start: from, end: to }]));
    i = j;
  }
  for (let k = 1; k < out.length; k++) {
    if (out[k].start < out[k - 1].start) out[k].start = out[k - 1].start;
    if (out[k].end < out[k].start + 0.05) out[k].end = out[k].start + 0.05;
  }
  return out;
}

/** Lay words across spans of speech, longer words taking longer. */
export function spread(
  tokens: readonly string[],
  regions: ReadonlyArray<{ start: number; end: number }>,
): Word[] {
  const total = regions.reduce((n, r) => n + (r.end - r.start), 0);
  if (!tokens.length || total <= 0) return [];
  const weights = tokens.map((t) => 2 + normal(t).length);
  const sum = weights.reduce((a, b) => a + b, 0);
  const at = (speech: number): number => {
    let left = speech;
    for (const r of regions) {
      const len = r.end - r.start;
      if (left <= len) return r.start + left;
      left -= len;
    }
    return regions[regions.length - 1].end;
  };
  let used = 0;
  return tokens.map((text, i) => {
    const start = at((used / sum) * total + 1e-6);
    used += weights[i];
    return { text, start, end: Math.max(start + 0.05, at((used / sum) * total)) };
  });
}

/** Spans of speech from a mono signal, by energy above the clip's own noise floor. */
export function findSpeech(
  samples: Float32Array,
  sampleRate: number,
): { start: number; end: number }[] {
  const hop = Math.round(sampleRate * 0.03);
  const levels: number[] = [];
  for (let i = 0; i + hop <= samples.length; i += hop) {
    let sum = 0;
    for (let k = i; k < i + hop; k++) sum += samples[k] * samples[k];
    levels.push(Math.sqrt(sum / hop));
  }
  if (!levels.length) return [];
  const sorted = [...levels].sort((a, b) => a - b);
  const peak = sorted[Math.floor(sorted.length * 0.95)];
  const floor = sorted[Math.floor(sorted.length * 0.1)];
  if (peak < 0.004) return [];
  const threshold = Math.max(0.003, Math.min(floor * 3, peak * 0.3), peak * 0.08);

  const step = hop / sampleRate;
  const regions: { start: number; end: number }[] = [];
  levels.forEach((level, i) => {
    if (level < threshold) return;
    const start = i * step;
    const last = regions[regions.length - 1];
    if (last && start - last.end < 0.25) last.end = start + step;
    else regions.push({ start, end: start + step });
  });
  return regions.filter((r) => r.end - r.start >= 0.09);
}

export interface CaptionPage {
  words: Word[];
  start: number;
  end: number;
}

/** Words heard inside a stretch of the clip. What the editor lists and the reel shows. */
export function wordsWithin(words: readonly Word[], start: number, end: number): Word[] {
  return words.filter((w) => w.start < end - 0.05 && w.end > start + 0.05);
}

/** Group words into the few-at-a-time chunks shown on screen. */
export function paginate(words: readonly Word[], maxWords = 4, maxChars = 18): CaptionPage[] {
  const pages: CaptionPage[] = [];
  let current: Word[] = [];
  const flush = () => {
    if (!current.length) return;
    pages.push({
      words: current,
      start: current[0].start,
      end: current[current.length - 1].end,
    });
    current = [];
  };
  for (const w of words) {
    const prev = current[current.length - 1];
    const chars = current.reduce((n, c) => n + c.text.length + 1, 0) + w.text.length;
    if (
      prev &&
      (current.length >= maxWords ||
        chars > maxChars ||
        w.start - prev.end > 0.6 ||
        /[.!?।]["')\]]*$/u.test(prev.text))
    ) {
      flush();
    }
    current.push(w);
  }
  flush();
  // Hold each page until the next one so captions do not flicker between words.
  pages.forEach((p, i) => {
    const next = pages[i + 1];
    p.end = next ? Math.min(next.start, p.end + 0.6) : p.end + 0.4;
  });
  return pages;
}
