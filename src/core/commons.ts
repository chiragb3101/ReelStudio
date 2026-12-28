/*
 * Photographs anybody may use, from Wikimedia Commons: public domain, CC0, and CC BY, whose makers are named in the
 * post text (`photoCredits` in project.ts). Never licences that bind the whole reel (SA) or forbid parts of it (NC, ND).
 * Somebody already chose the best ones for the article about the thing, so that is asked first. It is also quicker than
 * searching, which is often too busy to answer.
 * The browser asks for them itself, so the limit on questions is each person's own.
 */
const COMMONS = "https://commons.wikimedia.org/w/api.php";
const WIKIPEDIA = "https://en.wikipedia.org/w/api.php";
const FILES = /^https:\/\/(upload|thumb)\.wikimedia\.org\//;
/** Commons has everything. A reel does not need it. */
const NEVER = /\b(nud\w*|naked|erotic\w*|sex\w*|porn\w*|penis|vulva|vagina|breasts?|corpse\w*|dead|execut\w*|lynch\w*|nazi\w*|swastika|hitler|logo|screenshot|coat of arms)\b/i;
/** Pictures about a thing instead of the thing, unless that is what was asked for. */
const ABOUT = /\b(map|diagram|chart|graph|scheme\w*|plan|flag|stamp|banknote|ads?|advert\w*|anatom\w*|parts|cartoon|caricature|signs?|letter|cards?|cover|text|manuscript|page|book|newspaper|drawing)\b/gi;

interface Page {
  /** Its place among the results of a search. */
  index?: number;
  title: string;
  imageinfo?: { thumburl?: string; width: number; height: number; extmetadata?: Partial<Record<"License" | "Artist", { value?: string }>> | [] }[];
}

export interface Photo {
  url: string;
  /** Who has to be named for it, and the licence. */
  credit?: string;
}

const stem = (w: string) => w.toLowerCase().replace(/(es|s)$/, "");

/** Commons keeps names as HTML. Only its words are used. */
const words = (html: string) =>
  html
    .replace(/<span style="display: ?none[^>]*>[^<]*<\/span>/gi, "")
    .replace(/<[^>]*>/g, "")
    .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&[a-z#0-9]+;/gi, " ")
    .replace(/\s+/g, " ").trim().slice(0, 60).trim();

const about = (what: string) => what.toLowerCase().split(/\s+/).filter(Boolean).map(stem);

/** The photographs that may be used, best first. `named`: only those whose title says they are of the thing itself. */
export function pickPages(pages: readonly Page[], what: string, named = true): Photo[] {
  const all = about(what);
  const thing = all.at(-1) ?? "";
  if (thing.length < 3) return [];
  const missing = (p: Page) => all.filter((w) => !p.title.toLowerCase().includes(w)).length;
  return [...pages]
    .sort((a, b) => missing(a) - missing(b) || (a.index ?? 0) - (b.index ?? 0))
    .flatMap(({ title, imageinfo }) => {
      const i = imageinfo?.[0];
      const meta = Array.isArray(i?.extmetadata) ? undefined : i?.extmetadata;
      const licence = meta?.License?.value ?? "";
      const by = /^cc-by-\d\.\d$/i.test(licence);
      const maker = words(meta?.Artist?.value ?? "");
      const free = /^(cc0|pd)/i.test(licence) || (by && !!maker);
      if (!i?.thumburl || !FILES.test(i.thumburl) || !free || NEVER.test(title) || (title.match(ABOUT) ?? []).some((w) => !all.includes(stem(w)))) return [];
      const shape = i.width / i.height;
      return (!named || title.toLowerCase().includes(thing)) && i.width >= 640 && shape > 0.4 && shape < 2.4
        ? [{ url: i.thumburl, ...(by ? { credit: `${maker} (${licence.replace(/^cc-by-/i, "CC BY ")})` } : {}) }]
        : [];
    });
}

const wait = (s: number) => new Promise((r) => setTimeout(r, s * 1000));

async function ask(host: string, question: Record<string, string>, patience: number): Promise<Page[]> {
  const url = `${host}?${new URLSearchParams({
    action: "query", format: "json", origin: "*", ...question,
    prop: "imageinfo", iiprop: "url|size|extmetadata", iiextmetadatafilter: "License|Artist", iiurlwidth: "960",
  })}`;
  for (let tries = 0; tries < patience; tries++) {
    const r = await fetch(url, { signal: AbortSignal.timeout(15_000), credentials: "omit", referrerPolicy: "no-referrer" });
    if (r.status === 429 || r.status === 503) {
      await wait(Math.min(30, Number(r.headers.get("retry-after")) || 8));
      continue;
    }
    const { query, error } = (await r.json()) as { query?: { pages?: Record<string, Page> }; error?: unknown };
    if (!error) return Object.values(query?.pages ?? {});
    // "Too busy" comes as an ordinary answer.
    await wait(5);
  }
  return [];
}

/** Enough to find a good one among them. */
const PLENTY = 5;

async function lookFor(what: string, person: boolean): Promise<Photo[]> {
  // Icons and logos are never JPEGs, photographs always are.
  const inArticle = (await ask(WIKIPEDIA, { titles: what, redirects: "1", generator: "images", gimlimit: "50" }, 3).catch(() => [])).filter((p) => /\.jpe?g$/i.test(p.title));
  const found = pickPages(inArticle, what);
  if (found.length < PLENTY) {
    const search = (thing: string) => ask(COMMONS, { generator: "search", gsrnamespace: "6", gsrlimit: "50", gsrsearch: `${thing} filetype:bitmap` }, 3).catch(() => []);
    found.push(...pickPages(await search(what), what));
    const last = what.split(" ").at(-1) ?? what;
    if (!found.length && !person && last !== what) found.push(...pickPages(await search(last), last));
  }
  // Whoever else is in an article about somebody is not them.
  if (!person) found.push(...pickPages(inArticle, what, false));
  return found.filter((p, i) => found.findIndex((o) => o.url === p.url) === i);
}

let line: Promise<unknown> = Promise.resolve();
const known = new Map<string, Promise<Photo[]>>();

/** Up to `n` photographs of a thing, named in one to three English words. Empty when there are none or no connection. */
export async function findPhotos(what: string, n: number, person = false): Promise<{ blob: Blob; credit?: string }[]> {
  const name = what.replace(/[^\p{L}0-9 .'-]/gu, " ").replace(/\s+/g, " ").trim();
  if (!name) return [];
  let found = known.get(name);
  if (!found) {
    // One question at a time: they are answered slowly to those who ask many at once.
    found = line.then(() => lookFor(name, person)).catch(() => []);
    line = found;
    known.set(name, found);
    void found.then((all) => all.length || known.delete(name));
  }
  const got = await Promise.all(
    (await found).slice(0, n).map(async ({ url, credit }) => {
      const r = await fetch(url, { signal: AbortSignal.timeout(20_000), credentials: "omit", referrerPolicy: "no-referrer" });
      const blob = await r.blob();
      return r.ok && blob.type.startsWith("image/") ? { blob, ...(credit ? { credit } : {}) } : null;
    }).map((p) => p.catch(() => null)),
  );
  return got.filter((b) => b !== null);
}
