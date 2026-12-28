import type { Bed, Hero, Layout, Motion, Project, Recipe, Role, Setup, Shot, Style } from "./types";

export const DEFAULT_SETUP: Setup = { recipe: "mix", motion: "auto", hero: null, bed: "soft", reader: "app", done: false };

/** How loud music is under a voice. */
export const BED_VOLUME: Record<Bed, number> = { soft: 0.28, full: 0.55, none: 0.28 };

const FIXED: Partial<Record<Recipe, Layout>> = { top: "below", bottom: "above", light: "over", none: "full", motion: "full" };

/** The style this reel is made in: the person's choice, or else what the director settled on. */
export const styleOf = (p: Pick<Project, "setup" | "look">): Motion => (p.setup && p.setup.motion !== "auto" ? p.setup.motion : (p.look?.style ?? "auto"));

/** Somebody cut out of their take gets the white edge everything else in these styles has. */
export const isSticker = (p: Pick<Project, "setup" | "look">) => ["collage", "paper"].includes(styleOf(p));

/** Styles that show the thing itself, one after another, need more to choose from than those built round one hero. */
export const photosFor = (motion: Motion) => (motion === "news" || motion === "essay" ? 3 : 2);

/** Captions that belong to a style, until the person chooses others. */
export const CAPTIONS_FOR: Partial<Record<Motion, Partial<Style>>> = {
  collage: { look: "mixed" },
  docu: { look: "mixed" },
  // A small strip under the chin leaves the picture to the evidence.
  news: { look: "block", captionScale: 0.7 },
  essay: { look: "mixed", captionScale: 0.85 },
};

/** The layout the person chose for the reel, whatever the plan says. */
export const layoutFor = (recipe: Recipe, planned: Layout): Layout => FIXED[recipe] ?? planned;

/** Keeps a planned shot to what the person chose. */
export function fitRecipe<T extends { role: Role; layout: Layout; visual: string }>(shot: T, recipe: Recipe): T {
  if (recipe === "mix") return shot;
  const role = recipe === "motion" ? (shot.role === "camera" ? "graphic" : shot.role) : shot.role === "graphic" && (recipe === "none" || recipe === "light") ? "camera" : shot.role;
  return { ...shot, role, layout: layoutFor(recipe, shot.layout), visual: recipe === "none" ? "" : shot.visual };
}

/** The animation of this shot may only point things out. */
export const isLight = (setup: Setup | undefined, layout: Layout | "scene" | null | undefined) => setup?.recipe === "light" && layout === "over";

export const ANY_VISUAL = "What the line says, shown with objects in the style of this reel.";

/** Another layout for a reel that is already planned. Nothing filmed, said or added changes. */
export function relayout(shots: readonly Shot[], from: Recipe, to: Recipe): Shot[] {
  return shots.map((s) => {
    if (!s.line.trim() || (s.role !== "camera" && !s.clipId)) return s;
    const layout = layoutFor(to, s.layout ?? "full");
    const visual = to === "none" ? s.visual : s.visual?.trim() ? s.visual : ANY_VISUAL;
    // A light scene and a busy one take the same place, so the old one would seem to fit.
    const stale = layout === "over" && (from === "light") !== (to === "light");
    return { ...s, layout, planned: s.line, ...(visual ? { visual } : {}), ...(stale ? { art: null } : {}) };
  });
}

/** What `person` is given to draw this character, as code. */
export const heroOptions = (h: Hero) =>
  `{hair:"${h.hair}",skin:${h.skin},top:"${h.top}",hairColor:"${h.hairColor}"${h.glasses ? ",glasses:true" : ""}${h.beard ? ",beard:true" : ""}}`;
