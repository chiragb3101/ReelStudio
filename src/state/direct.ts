import { useCallback, useEffect, useRef } from "react";
import { askAi } from "@/core/ai";
import { CHOICES, type Change } from "@/core/ai-contract";
import { UserError } from "@/core/media";
import { coverTitle, ownTakes, postText, talked } from "@/core/project";
import { ANY_VISUAL, BED_VOLUME } from "@/core/setup";
import { TEMPO } from "@/core/synth";
import type { Project, Shot, Step } from "@/core/types";
import { ACCENTS } from "./maker";
import { useStudio } from "./studio";
import { useWorkshop } from "./workshop";

const one = <T extends string>(value: string, of: readonly T[]) => of.find((v) => v === value.trim().toLowerCase());
const kindOf = (s: Shot) => (s.card ? "text card" : s.clipId ? "filmed" : s.role === "camera" ? `to be filmed, angle ${s.angle ?? "free"}` : s.role === "asset" ? "shows something of theirs" : "animation alone");

/** One change laid over the reel, or null when it does not make sense there. `id` is the shot it is about. */
export function changed(p: Project, { change, value }: Pick<Change, "change" | "value">, id: string | undefined): Partial<Project> | null {
  const text = value.trim();
  const at = p.shots.findIndex((s) => s.id === id);
  const shot = p.shots[at];
  const put = (patch: Partial<Shot>) => ({ shots: p.shots.map((s) => (s === shot ? { ...s, ...patch } : s)) });
  const style = (patch: Partial<Project["style"]>) => ({ style: { ...p.style, ...patch } });
  switch (change) {
    case "line":
      return shot && text ? put({ line: text.slice(0, 600), ...(shot.planned === undefined ? {} : { planned: text.slice(0, 600) }) }) : null;
    case "angle": {
      const angle = one(text, CHOICES.angle);
      return shot && angle ? put({ angle }) : null;
    }
    case "direction":
      return shot && text ? put({ direction: text.slice(0, 600) }) : null;
    case "scene":
      // Nothing is on screen yet, so what they ask for is what gets made.
      return shot?.line.trim() && text
        ? put({ visual: text.slice(0, 1200), planned: shot.line, card: false, ...(shot.clipId || shot.role === "camera" ? ((shot.layout ?? "full") === "full" ? { layout: "over" } : {}) : shot.picture ? {} : { role: "graphic" }) })
        : null;
    case "layout": {
      const layout = one(text, CHOICES.layout);
      if (!shot || !layout || (!shot.clipId && shot.role !== "camera")) return null;
      return put({ layout, planned: shot.line, visual: shot.visual?.trim() ? shot.visual : ANY_VISUAL });
    }
    case "move": {
      const to = Number(text) - 1;
      if (!shot || !Number.isInteger(to) || to < 0 || to >= p.shots.length || to === at) return null;
      const shots = p.shots.filter((s) => s !== shot);
      shots.splice(to, 0, shot);
      return { shots };
    }
    case "delete":
      return shot && p.shots.length > 1 ? { shots: p.shots.filter((s) => s !== shot) } : null;
    case "captions": {
      const to = one(text, CHOICES.captions);
      return !to ? null : to === "on" || to === "off" ? style({ captionsOn: to === "on" }) : style({ captionsOn: true, look: to });
    }
    case "accent": {
      const to = one(text, CHOICES.accent);
      return to ? style({ accent: ACCENTS[to] }) : null;
    }
    case "lettering": {
      const lettering = one(text, CHOICES.lettering);
      return lettering ? style({ lettering }) : null;
    }
    case "music": {
      const to = one(text, CHOICES.music);
      if (!to) return null;
      const now = p.music ?? { mood: "bright" as const, bpm: TEMPO.bright, prompt: "", clipId: null, volume: BED_VOLUME.soft };
      if (to === "off") return { music: { ...now, off: true } };
      if (to === "softer" || to === "louder") return { music: { ...now, off: false, volume: Math.min(1, Math.max(0.1, now.volume * (to === "softer" ? 0.6 : 1.5))) } };
      // Their own tracks stay with the reel.
      return { music: { ...now, off: false, mood: to, bpm: TEMPO[to], clipId: null, song: null, tracks: [...new Set([...(now.tracks ?? []), ...(now.clipId ? [now.clipId] : [])])] } };
    }
    case "cover":
      return text ? { cover: { ...p.cover, title: text.slice(0, 120) } } : null;
    case "post":
      return text ? { postText: text.slice(0, 2200) } : null;
  }
}

/** Something animated is on screen, so it can be changed rather than made. */
const animated = (s: Shot) => !!s.art && !(s.clipId && (s.layout ?? "full") === "full");

/** The chat from Film on: it answers, and makes the changes itself. */
export function useDirect(step: Exclude<Step, "write">, shotId: string | undefined) {
  const studio = useStudio();
  const { remake } = useWorkshop();
  const latest = useRef({ studio, remake });
  useEffect(() => {
    latest.current = { studio, remake };
  });
  const control = useRef<AbortController | null>(null);
  const { session } = studio;
  useEffect(() => () => control.current?.abort(), [session]);

  const ask = useCallback(
    async (text: string): Promise<boolean> => {
      control.current?.abort();
      const { signal } = (control.current = new AbortController());
      const { peek, update, isOpen, clips } = latest.current.studio;
      const p = peek();
      const seen = p.shots.slice(0, 40);
      if (!seen.length) throw new UserError("Add a shot first.");
      const { style, music } = p;
      try {
        const { reply, changes } = await askAi(
          {
            task: "direct",
            lang: p.language,
            step,
            ask: text,
            chat: (p.brief?.chat ?? []).slice(-8).map((m) => ({ ...m, text: m.text.slice(0, 1000) })),
            at: Math.max(0, seen.findIndex((s) => s.id === shotId)) + 1,
            shots: seen.map((s) => ({ line: s.line.slice(0, 600), kind: kindOf(s), layout: s.clipId || s.role === "camera" ? (s.layout ?? "full") : "", visual: (s.visual ?? "").slice(0, 400) })),
            setup: `Captions ${style.captionsOn ? style.look : "off"}. Lettering ${style.lettering ?? "condensed"}. Music ${!music || music.off ? "off" : music.clipId ? "a track" : music.mood}. Cover: ${coverTitle(p).slice(0, 120)}. Post text: ${postText(p).slice(0, 250)}`,
          },
          signal,
        );
        signal.throwIfAborted();
        if (!isOpen(p.id)) return false;
        const idOf = (c: Change) => seen[c.shot - 1]?.id;
        const doomed = changes.filter((c) => c.change === "delete").flatMap((c) => p.shots.find((s) => s.id === idOf(c)) ?? []);
        const takes = ownTakes({ shots: doomed, brief: p.brief }).filter((id) => clips.has(id)).length;
        if (takes && !window.confirm(`This deletes ${takes === 1 ? "a shot" : `${takes} shots`} you recorded. Go ahead?`)) throw new UserError("Nothing changed. Your takes are safe.");
        const remakes: { id: string; wish: string }[] = [];
        let missed = 0;
        for (const c of changes) {
          const id = idOf(c);
          const shot = peek().shots.find((s) => s.id === id);
          if (c.change === "scene" && shot && animated(shot) && c.value.trim()) {
            remakes.push({ id: shot.id, wish: c.value.trim().slice(0, 600) });
            continue;
          }
          const patch = changed(peek(), c, id);
          if (patch) update(patch);
          else missed++;
        }
        const failed = changes.length > 0 && missed === changes.length;
        update((now) => ({ brief: talked(now.brief, text, failed ? "I couldn’t do that here. Try saying it another way." : reply.trim() || "Done.") }));
        // About a minute each, so the conversation goes on meanwhile.
        for (const { id, wish } of remakes) {
          latest.current.remake(id, wish).catch((e: unknown) => {
            if (e instanceof DOMException && e.name === "AbortError") return;
            if (!isOpen(p.id)) return;
            console.error("scene:", e);
            const n = peek().shots.findIndex((s) => s.id === id) + 1;
            update((now) => ({ brief: talked(now.brief, "", `The new animation of shot ${n} didn’t come out right, so the old one stays. Try asking for something simpler.`) }));
          });
        }
        return true;
      } catch (e) {
        if (signal.aborted) return false;
        throw e;
      }
    },
    [step, shotId],
  );
  return { ask, stop: useCallback(() => control.current?.abort(), []) };
}
