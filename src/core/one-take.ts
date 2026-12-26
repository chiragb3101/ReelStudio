import { alignTokens, tokenize } from "./captions";
import type { Word } from "./types";

export interface Cut {
  lineIndex: number;
  start: number;
  end: number;
  words: Word[];
}

/**
 * Someone filmed the whole script in one go: find where each line was said.
 * Lines that were not found are left out; the caller decides what to do with them.
 */
export function cutOneTake(
  heard: readonly Word[],
  lines: readonly string[],
  duration: number,
): Cut[] {
  const tokens: string[] = [];
  const owner: number[] = [];
  lines.forEach((line, index) => {
    for (const t of tokenize(line)) {
      tokens.push(t);
      owner.push(index);
    }
  });
  const match = alignTokens(
    tokens,
    heard.map((w) => w.text),
  );

  const found = lines.flatMap((_, lineIndex) => {
    const hits: number[] = [];
    let total = 0;
    owner.forEach((o, t) => {
      if (o !== lineIndex) return;
      total++;
      if (match[t] >= 0) hits.push(match[t]);
    });
    return total > 0 && hits.length / total >= 0.5
      ? [{ lineIndex, from: hits[0], to: hits[hits.length - 1] }]
      : [];
  });

  return found.map((f, i) => {
    const next = found[i + 1];
    // Ad-libs between two lines stay with the line before them. Chatter before the
    // first line and after the last ("okay, got it") is dropped.
    const last = next ? next.from - 1 : f.to;
    const words = heard.slice(f.from, last + 1).map((w) => ({ ...w }));
    const before = heard[f.from - 1]?.end ?? 0;
    const after = heard[last + 1]?.start ?? duration;
    const start = words[0].start;
    const end = words[words.length - 1].end;
    return {
      lineIndex: f.lineIndex,
      start: Math.max(0, start - Math.min(0.15, Math.max(0, start - before) / 2)),
      end: Math.min(duration, end + Math.min(0.25, Math.max(0, after - end) / 2)),
      words,
    };
  });
}
