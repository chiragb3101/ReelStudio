import { readFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { STYLES } from "../src/server/styles";

/*
 * Every style comes with a finished scene that the model learns from. Here each of them is made, looked at and
 * played as part of one reel, with photographs that come from a stand-in for Wikimedia Commons.
 */
const fixture = (name: string) => readFileSync(`e2e/fixtures/${name}`);
const all = Object.entries(STYLES).map(([style, s]) => ({ style, ...s.example }));

interface SceneAsked {
  task: string;
  line: string;
  motion: string;
  now: string;
  error: string;
  frames: string[];
  sheet?: string;
  sources: { title: string; site: string }[];
  photos: { name: string; what: string; cut: boolean }[];
}

test("the example of every style is drawn, with photographs that were found for it", async ({ page }, info) => {
  const scenes: SceneAsked[] = [];
  const searched: string[] = [];
  const till = page.waitForResponse((r) => r.url().endsWith("/sounds/cash.mp3") && r.ok());
  await page.route(/huggingface\.co|hf\.co|jsdelivr\.net/, (r) => r.abort());
  const file = (index: number, title: string, License: string, Artist = "") => ({
    index, title: `File:${title}.jpg`,
    imageinfo: [{ thumburl: `https://thumb.wikimedia.org/${index}.jpg`, width: 1200, height: 900, extmetadata: { License: { value: License }, Artist: { value: Artist } } }],
  });
  const pages = (all: ReturnType<typeof file>[]) => ({ headers: { "access-control-allow-origin": "*" }, json: { query: { pages: Object.fromEntries(all.map((p) => [p.index, p])) } } });
  // The article about the thing is asked first, and a search only makes up what it lacks.
  await page.route(/en\.wikipedia\.org/, (route) => {
    const what = new URL(route.request().url()).searchParams.get("titles") ?? "";
    searched.push(what);
    return route.fulfill(pages([file(1, what, "cc-by-sa-4.0"), file(2, `Old ${what}`, "cc-by-4.0", '<a href="//x.org">Asha Rao</a>')]));
  });
  await page.route(/commons\.wikimedia\.org/, (route) => {
    const what = (new URL(route.request().url()).searchParams.get("gsrsearch") ?? "").replace(" filetype:bitmap", "");
    return route.fulfill(pages([file(3, `${what} on a board`, "pd")]));
  });
  await page.route(/thumb\.wikimedia\.org/, (r) => {
    // The first has a licence that would bind the whole reel, so it must never be fetched.
    expect(r.request().url()).not.toContain("/1.jpg");
    return r.fulfill({ headers: { "access-control-allow-origin": "*" }, contentType: "image/jpeg", body: fixture("picture.jpg") });
  });
  await page.route("**/api/ai", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { available: true, copiesVoices: false, composes: false } });
    const body = route.request().postDataJSON() as SceneAsked & { script?: string[] };
    const answer = (result: unknown) => route.fulfill({ json: { result } });
    switch (body.task) {
      case "questions":
        return answer({ questions: [], assets: [] });
      case "outline":
        return answer({ angle: "Every style", format: "", reply: "", beats: ["hook", "trigger", "outcome", "result", "action"].map((part) => ({ part, what: "A style.", missing: "" })) });
      case "script":
        return answer({ reply: "Here it is.", lines: all.map(({ line, style }) => ({ line, sources: style === "news" ? [{ title: "Steel got cheaper again | The Example", url: "https://www.example.org/steel" }] : [] })) });
      case "scene":
        scenes.push(body);
        return answer({ code: all.find((e) => e.line === body.line)?.code, sounds: [{ word: body.line.split(" ")[1], kind: body.line === STYLES.news.example.line ? "cash" : "paper" }], speaks: false });
      case "voice": {
        const words = body.line.split(/\s+/);
        return answer({
          audio: fixture("voice.mp3").toString("base64"), type: "audio/mpeg",
          words: words.map((text, i) => ({ text, start: (i * 2.2) / words.length, end: ((i + 0.8) * 2.2) / words.length })),
        });
      }
      default:
        return answer({
          title: "Every style",
          look: { motif: "All of them", bg: "#F1EFE9", alt: "#14120F", ink: "#14120F", pop: "#E03A2A", lettering: "condensed", style: "collage" },
          music: { mood: "bright", prompt: "" }, accent: "amber", post: "",
          shots: (body.script ?? []).map((line) => ({
            role: "graphic", angle: "close", direction: "", asset: "", emphasis: [], transition: "whip", picture: null, layout: "full", energy: "mid",
            graphic: { kind: "none", title: "", prefix: "", suffix: "", items: [] }, visual: "What the example shows",
            photos: line === STYLES.collage.example.line ? [{ find: "chess pawn", cut: true, person: false }] : line === STYLES.news.example.line ? [{ find: "steel mill", cut: false, person: false }, { find: "car", cut: false, person: false }] : [],
          })),
        });
    }
  });

  await page.goto("/");
  await page.getByRole("textbox", { name: "Your idea" }).fill("Every style there is");
  await page.getByRole("button", { name: "No camera" }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Skip to the script" }).click();
  await page.getByRole("button", { name: "Approve script" }).click();
  await page.getByRole("button", { name: "Choose for me" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cut it" }).click({ timeout: 60_000 });
  await expect(page.getByRole("button", { name: /^Shot \d+,/ })).toHaveCount(all.length);
  // Written once and looked at at least once each, and none of them had to be repaired.
  await expect.poll(() => all.every(({ line }) => scenes.filter((s) => s.line === line).length > 1), { timeout: 120_000 }).toBe(true);
  await expect(page.getByText(/didn’t work out/)).toHaveCount(0);
  for (const s of scenes) if (!s.frames.length) expect(s.error, s.line).toBe("");

  // The style the director named is the style of every scene.
  for (const s of scenes) expect(s.motion).toBe("collage");
  expect([...searched].sort()).toEqual(["car", "chess pawn", "steel mill"]);
  const collage = scenes.find((s) => s.line === STYLES.collage.example.line);
  expect(collage?.photos.map((p) => p.name)).toEqual(["photo1", "photo2"]);
  expect(collage?.sheet).toMatch(/^data:image\/jpeg;base64,/);

  // A headline is shown as it stands on the page the fact came from.
  const news = scenes.find((s) => s.line === STYLES.news.example.line);
  expect(news?.photos.map((p) => p.what)).toEqual(["steel mill", "steel mill", "car", "car"]);
  expect(news?.sources).toEqual([{ title: "Steel got cheaper again", site: "example.org" }]);

  // The recording it asked for is in the sound of the reel.
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await till;

  // The photographs are kept with the reel.
  await expect(page.getByText("Saved on this device")).toBeAttached();
  const kept = () => page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((done) => {
      const open = indexedDB.open("reelstudio");
      open.onsuccess = () => done(open.result);
    });
    const read = <T,>(name: string) => new Promise<T[]>((done) => {
      const get = db.transaction(name).objectStore(name).getAll();
      get.onsuccess = () => done(get.result as T[]);
    });
    const [project] = await read<{ shots: { art?: { photos?: { clipId: string }[] } }[] }>("projects");
    const clips = (await read<{ id: string }>("clips")).map((c) => c.id);
    db.close();
    const photos = project.shots.flatMap((s) => s.art?.photos ?? []);
    return photos.length > 0 && photos.every((p) => clips.includes(p.clipId)) ? photos.length : 0;
  });
  await expect.poll(kept, { timeout: 30_000 }).toBe(4);
  await page.reload();
  expect(await kept()).toBe(4);
  await page.screenshot({ path: info.outputPath("cut.png") });
});
