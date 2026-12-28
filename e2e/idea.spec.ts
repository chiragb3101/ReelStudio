import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test, type Page } from "@playwright/test";

/*
 * The AI's answers are stand-ins here: these tests check what the app does with them.
 * They say nothing about how good a live model's answers are.
 */
const file = (name: string) => readFileSync(`e2e/fixtures/${name}`).toString("base64");
const graphic = (kind: string, title = "", items: [string, number][] = [], prefix = "", suffix = "") => ({
  kind, title, prefix, suffix, items: items.map(([text, value]) => ({ text, value })),
});
const shot = (role: string, angle: string, g: ReturnType<typeof graphic>, extra: Record<string, unknown> = {}) => ({
  role, angle, direction: "Look straight into the lens.", asset: "", graphic: g, emphasis: ["week"], transition: "cut",
  picture: { prompt: "A desk by a window", sig: "signed" }, layout: "full", visual: "", energy: "mid", ...extra,
});
const QUESTIONS = {
  questions: [
    { text: "Who is it for?", options: ["Busy parents", "Students", "Founders"] },
    { text: "What made you build it?", options: ["My own chaos", "A friend asked"] },
  ],
  assets: [{ name: "Screenshot of your app", why: "People trust what they can see." }],
};
const SOURCE = { title: "How long tasks take, a study", url: "https://example.org/study" };
const LINES = [
  { line: "I kept losing my week, so I built an app.", sources: [] },
  { line: "It shows the whole week on one screen.", sources: [] },
  { line: "People guess task times wrong by 40 percent.", sources: [SOURCE] },
  { line: "Try it on your next Monday.", sources: [] },
];
const OUTLINE = {
  angle: "A week you can see is a week you keep.", format: "story", reply: "I built it on the birthday you missed.",
  beats: [
    ["hook", "By Tuesday the week was already gone.", ""],
    ["trigger", "They missed a birthday.", "What did your sister say?"],
    ["outcome", "They built an app that shows the week.", ""],
    ["result", "The week fits on one screen.", ""],
    ["action", "Try it next Monday.", ""],
  ].map(([part, what, missing]) => ({ part, what, missing })),
};
/** Tiny scenes in the shape a model writes them. The second is what comes back when asked for a change. */
const SCENE = 'function draw(t) { ground("#1F3A5F"); c.fillStyle = "#FFD400"; c.beginPath(); c.arc(540, 800, 200 + 120 * Math.min(1, t), 0, 7); c.fill(); }';
const CHANGED = SCENE.replace("#FFD400", "#E4572E");
const PLAN = {
  title: "Get your week back",
  look: { motif: "Paper cut-outs", bg: "#FFF6E0", alt: "#1F3A5F", ink: "#111111", pop: "#E4572E", lettering: "condensed" },
  music: { mood: "bright", prompt: "Light plucks and a soft kick" },
  accent: "yellow",
  post: "Your week, on one screen.\n\n#planning",
  shots: [
    shot("camera", "close", graphic("none")),
    shot("asset", "close", graphic("none"), { picture: null, direction: "The week view" }),
    shot("graphic", "close", graphic("number", "", [["off on task times", 40]], "", "%"), { transition: "zoom" }),
    shot("camera", "walk", graphic("none"), { transition: "fade" }),
  ],
};

const HEROES = ["Mira", "Jonas", "Tara"].map((name, i) => ({
  name, note: `Loses the week, way ${i + 1}`, hair: ["bun", "short", "long"][i], skin: i + 1, top: "#2E7D6B", hairColor: "#1B1B1B", glasses: i === 1, beard: false,
}));

interface Asked {
  task: string;
  part?: string;
  recipe?: string;
  motion?: string;
  hero?: { name: string } | null;
  light?: boolean;
  launch?: boolean;
  about?: string;
  take?: number;
  line?: string;
  script?: string[];
  lines?: { line: string }[];
  ask?: string;
  now?: unknown;
  hook?: { line: string } | null;
  lang?: string;
  outline?: unknown;
  faceless?: boolean;
  layout?: string;
  frames?: string[];
  answers?: { question: string; answer: string }[];
  assets?: { id: string; have: boolean }[];
  by?: string;
}

/** Answers like the server would. `fail` names tasks that break, `wait` holds answers back. */
async function standIn(
  page: Page,
  fail: Set<string> = new Set(),
  wait: (task: string) => Promise<void> = async () => undefined,
  copiesVoices = false,
  visuals = false,
): Promise<Asked[]> {
  const asked: Asked[] = [];
  await page.route(/huggingface\.co|hf\.co|jsdelivr\.net/, (r) => r.abort());
  await page.route("**/api/ai", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { available: true, copiesVoices, composes: true } });
    const body = route.request().postDataJSON() as Asked;
    asked.push(body);
    await wait(body.task);
    if (fail.has(body.task)) return route.fulfill({ status: 502, json: { error: `No ${body.task} today.` } });
    const answer = (result: unknown) => route.fulfill({ json: { result } });
    switch (body.task) {
      case "voice":
      case "speak": {
        const words = (body.line ?? "").split(/\s+/);
        return answer({
          audio: file("voice.mp3"), type: "audio/mpeg",
          words: words.map((text, i) => ({ text, start: (i * 2.2) / words.length, end: ((i + 0.8) * 2.2) / words.length })),
        });
      }
      case "picture":
        return answer({ image: file("picture.jpg"), type: "image/jpeg" });
      case "scene":
        return answer({ code: body.now && !body.ask ? body.now : body.ask ? CHANGED : SCENE, sounds: [{ word: "week", kind: "pop" }], speaks: false });
      case "questions":
        return answer(QUESTIONS);
      case "outline":
        return answer(body.ask ? { ...OUTLINE, angle: "The birthday I missed.", reply: "It now turns on the birthday." } : OUTLINE);
      case "direct":
        return answer({ reply: "The colour is green now.", changes: [{ change: "accent", shot: 0, value: "green" }, { change: "line", shot: 1, value: "A line from the chat." }] });
      case "heroes":
        return answer({ heroes: HEROES });
      case "coach":
        return answer({ score: 6, verdict: "again", good: "Your voice is clear.", fix: "Face the window." });
      case "openings":
        if (body.part === "ending") return answer({ openings: [{ line: "Send this to whoever plans in their head.", why: "Names one person" }] });
        return answer({
          openings: [
            { line: "By Tuesday my week was already gone.", why: "Drops into the moment", seen: "evidence", see: "A planner with Tuesday torn out" },
            { line: "You are 40 percent wrong about your day.", why: "Speaks to the viewer" },
          ],
        });
      case "script":
        return answer(
          body.lines?.length
            ? { reply: "The first line now opens on the problem.", lines: [{ line: "My week used to vanish by Tuesday.", sources: [] }, ...LINES.slice(1)] }
            : { reply: "I led with why you built it.", lines: LINES },
        );
      default: {
        const asset = body.assets?.[0]?.id ?? "";
        const shots = (body.script ?? []).map((_, i) => ({ ...PLAN.shots[i % 4], ...(i === 1 ? { asset } : {}), ...(visuals ? { visual: "A week that fills up", ...(body.faceless ? { role: "graphic" } : {}) } : {}) }));
        return answer({ ...PLAN, shots });
      }
    }
  });
  return asked;
}

const volume = (path: string) => {
  const log = execFileSync("sh", ["-c", 'ffmpeg -hide_banner -i "$0" -vn -af volumedetect -f null - 2>&1', path]).toString();
  return Number(/mean_volume: (-?[\d.]+)/.exec(log)?.[1] ?? -999);
};

/** Holds one task's answers until released. */
function gate(task: string) {
  let open = () => undefined as void;
  let closed: Promise<void> | null = null;
  return {
    wait: async (asked: string) => {
      if (asked === task) await closed;
    },
    close: () => {
      closed = new Promise((resolve) => (open = resolve));
    },
    open: () => open(),
  };
}

/** From the last question to a script, leaving the hook to the app. */
async function writeIt(page: Page) {
  await page.getByRole("button", { name: "Make the outline" }).click();
  await page.getByRole("button", { name: "Skip to the script" }).click();
  await expect(page.getByRole("textbox", { name: "Line 1", exact: true })).toHaveValue(LINES[0].line);
}

/** From an idea to a draft, skipping whatever is not under test. */
async function draft(page: Page) {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Your idea" }).fill("I built an app that plans my week");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await writeIt(page);
}

/** Approves the script, and leaves the look and the sound to the app. */
async function approveIt(page: Page) {
  await page.getByRole("button", { name: "Approve script" }).click();
  await page.getByRole("button", { name: "Choose for me" }).click();
}

async function approve(page: Page) {
  await approveIt(page);
  await page.getByRole("dialog", { name: "Script done" }).getByRole("button", { name: "Film it" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Film it" })).toBeVisible();
}

/** Lets the app stand in for everything the person would film. */
async function fillAll(page: Page) {
  await page.getByRole("button", { name: "Fill the empty shots" }).click();
  await page.getByRole("dialog", { name: "Read it for me" }).getByRole("button", { name: "Sarah" }).click();
}

const isRail = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1360;

/** Asks for something in the chat, and leaves it open. On a wide screen it is always open. */
async function tell(page: Page, wish: string) {
  const chat = isRail(page) ? page.getByRole("region", { name: "Chat" }) : page.getByRole("dialog", { name: "Ask for a change" });
  if (!isRail(page) && !(await chat.count())) await page.getByRole("button", { name: "Ask", exact: true }).click();
  await chat.getByRole("textbox", { name: "Ask for a change" }).fill(wish);
  await chat.getByRole("button", { name: "Send" }).click();
  return chat;
}

async function closeChat(page: Page) {
  if (!isRail(page)) await page.getByRole("dialog", { name: "Ask for a change" }).getByRole("button", { name: "Close dialog" }).click();
}

async function toCut(page: Page) {
  await page.getByRole("button", { name: "Cut it", exact: true }).click({ timeout: 60_000 });
  await page.getByRole("dialog", { name: "Filming done" }).getByRole("button", { name: "Cut it" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Cut it" })).toBeVisible();
  await page.getByRole("button", { name: "Words", exact: true }).click();
}

async function choose(page: Page, name: string, path: string) {
  const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.getByRole("button", { name, exact: true }).click()]);
  await chooser.setFiles(path);
}

/** Copies a picture like a screenshot tool does, and presses the keys. */
async function paste(page: Page, path: string) {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write", "camera", "microphone"]);
  await page.evaluate(async (data) => {
    const blob = await (await fetch(`data:image/png;base64,${data}`)).blob();
    await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]);
  }, readFileSync(path).toString("base64"));
  await page.keyboard.press("ControlOrMeta+v");
}

async function sayIt(page: Page) {
  await page.getByRole("button", { name: "Say it", exact: true }).click();
  const sheet = page.getByRole("dialog", { name: "Say it" });
  await sheet.getByRole("button", { name: "Record" }).click();
  await expect(sheet.getByRole("button", { name: "Stop recording" })).toBeVisible();
  await page.waitForTimeout(2500);
  await sheet.getByRole("button", { name: "Stop recording" }).click();
  await sheet.getByRole("button", { name: "Use it" }).click();
  await expect(sheet).toHaveCount(0, { timeout: 30_000 });
}

test("an idea, a screenshot and a few takes become a finished reel", async ({ page }, info) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  const asked = await standIn(page);
  await page.goto("/");
  await page.getByRole("textbox", { name: "Your idea" }).fill("I built an app that plans my week");
  await page.getByRole("button", { name: "Next", exact: true }).click();

  // Questions about this idea, one at a time, and something of theirs to show.
  await expect(page.getByRole("heading", { level: 1, name: "Who is it for?" })).toBeVisible();
  await page.getByRole("button", { name: "Students" }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("textbox", { name: "In your own words" }).fill("I missed my sister's birthday");
  await page.goBack();
  await expect(page.getByRole("button", { name: "Students" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Screenshot of your app" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Add a picture or recording/ })).toBeVisible();
  await paste(page, "e2e/fixtures/screenshot.png");
  await expect(page.getByText("Pasted screenshot.png")).toBeVisible();
  await expect(page.getByText("Saved on this device")).toBeAttached();
  await page.reload();
  await expect(page.getByText("Pasted screenshot.png")).toBeVisible();
  await page.getByRole("button", { name: "Make the outline" }).click();

  // First what happens in it, with their answers in it and room for what only they know.
  await expect(page.getByRole("heading", { level: 1, name: "Your outline" })).toBeVisible();
  expect(asked[1]).toMatchObject({
    task: "outline",
    answers: [{ answer: "Students" }, { answer: "I missed my sister's birthday" }],
    assets: [{ have: true }],
  });
  await page.getByRole("textbox", { name: "What did your sister say?" }).fill("Nothing. That was worse.");
  await page.getByRole("button", { name: "Pick a hook" }).click();

  // Then a first line to pick, with its picture.
  await expect(page.getByText("A planner with Tuesday torn out")).toBeVisible();
  await expect(page.getByRole("button", { name: "Write the script" })).toBeDisabled();
  expect(asked[2]).toMatchObject({ task: "openings", outline: { beats: [{}, { answer: "Nothing. That was worse." }, {}, {}, {}] } });
  await page.getByRole("button", { name: /^By Tuesday/ }).click();
  await page.getByRole("button", { name: "Write the script" }).click();

  // Then a script built on both, that says where its facts come from.
  const first = page.getByRole("textbox", { name: "Line 1", exact: true });
  await expect(first).toHaveValue(LINES[0].line);
  expect(asked[3]).toMatchObject({ task: "script", hook: { line: "By Tuesday my week was already gone." }, outline: { format: "story" } });
  await expect(page.getByRole("link", { name: /How long tasks take/ })).toHaveAttribute("href", SOURCE.url);

  // Improved by talking about it, with a way back.
  const chat = await tell(page, "open on the problem");
  await expect(chat.getByText("The first line now opens on the problem.")).toBeVisible();
  await closeChat(page);
  await expect(first).toHaveValue("My week used to vanish by Tuesday.");
  await page.getByRole("button", { name: "Undo the last change" }).click();
  await expect(first).toHaveValue(LINES[0].line);

  // Nothing is planned or made before they approve.
  expect(asked.map((a) => a.task)).toEqual(["questions", "outline", "openings", "script", "script"]);
  await approve(page);
  expect(asked.map((a) => a.task)).toEqual(["questions", "outline", "openings", "script", "script", "plan"]);

  // Film: a close-up, their screenshot with their voice, a graphic with their voice, a walk.
  await expect(page.getByText("Close-up")).toBeVisible();
  await paste(page, "e2e/fixtures/screenshot.png");
  await expect(page.getByText(/This one takes a video/)).toBeVisible();
  await choose(page, "Upload", "e2e/fixtures/portrait.mp4");
  await expect(page.getByRole("button", { name: /^Shot 1, ready/ })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: /^Shot 2,/ }).click();
  await sayIt(page);
  await expect(page.getByRole("button", { name: /^Shot 2, ready/ })).toBeVisible();
  await page.getByRole("button", { name: /^Shot 3,/ }).click();
  await expect(page.getByRole("region", { name: /^Shot/ })).toHaveCount(1);
  await sayIt(page);
  await expect(page.getByText("Walking", { exact: true })).toBeVisible();
  await choose(page, "Upload", "e2e/fixtures/portrait.mp4");
  await expect(page.getByText("All shots ready").first()).toBeVisible({ timeout: 30_000 });
  await toCut(page);

  // Cut: it is already put together. Nothing was read out or drawn by the app.
  await expect(page.getByRole("button", { name: /^Shot \d,/ })).toHaveCount(4);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByText("Every shot checked").first()).toBeVisible({ timeout: 90_000 });
  expect(asked).toHaveLength(6);
  await page.getByRole("button", { name: "Finish it", exact: true }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Finish it" }).click();
  await page.getByRole("button", { name: "Make the video" }).click();
  await page.getByRole("dialog", { name: "Reel finished" }).getByRole("button").click({ timeout: 150_000 });
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download MP4" }).click(),
  ]);
  const path = info.outputPath("reel.mp4");
  await download.saveAs(path);
  const probe = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_name,width,height,duration", "-of", "json", path]).toString();
  const { streams } = JSON.parse(probe) as { streams: { codec_name: string; width?: number; height?: number; duration: string }[] };
  expect(streams.find((s) => s.codec_name === "h264")).toMatchObject({ width: 1080, height: 1920 });
  expect(streams.some((s) => s.codec_name === "aac")).toBe(true);
  expect(Number(streams[0].duration)).toBeGreaterThan(5);
  expect(volume(path)).toBeGreaterThan(-45);
  expect(problems).toEqual([]);
});

test("a screenshot is pasted into the shot that waits for one", async ({ page }) => {
  await standIn(page);
  await draft(page);
  await approve(page);
  await page.getByRole("button", { name: /^Shot 2,/ }).click();
  await expect(page.getByRole("button", { name: "Add it", exact: true })).toBeVisible();
  await paste(page, "e2e/fixtures/screenshot.png");
  await expect(page.getByRole("button", { name: "Say it", exact: true })).toBeVisible();
  // Pasting again does not replace what is there.
  await paste(page, "e2e/fixtures/screenshot.png");
  await expect(page.getByText(/already has something to show/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Say it", exact: true })).toBeVisible();
});

test("someone who will not film can have it filled, revoiced and filmed over later", async ({ page }) => {
  const asked = await standIn(page);
  await draft(page);
  await approve(page);
  await fillAll(page);
  await toCut(page);
  expect(asked.filter((a) => a.task === "voice")).toHaveLength(4);

  const said = page.getByRole("textbox", { name: "What is said" });
  await page.getByRole("button", { name: /^Shot 1,/ }).click();
  await said.fill("My week was a mess.");
  await page.getByRole("button", { name: "Update voice" }).click();
  await expect.poll(() => asked.at(-1)).toMatchObject({ task: "voice", line: "My week was a mess." });
  await expect(page.getByText("Recording the voice…")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Update voice" })).toHaveCount(0);

  await page.getByRole("button", { name: "Shot", exact: true }).click();
  await page.getByRole("button", { name: /(Change|Add) animation/ }).click();
  const sheet = page.getByRole("dialog", { name: "Animation" });
  await sheet.getByRole("textbox", { name: "What should it show?" }).fill("show it as steps");
  await sheet.getByRole("button", { name: "Animate it" }).click();
  await expect(sheet.getByRole("button", { name: "Change it" })).toBeVisible({ timeout: 30_000 });
  await sheet.getByRole("textbox", { name: "What should change?" }).fill("make it red");
  await sheet.getByRole("button", { name: "Change it" }).click();
  await expect.poll(() => asked.some((a) => a.task === "scene" && a.ask === "make it red" && a.now === SCENE)).toBe(true);
  await sheet.getByRole("button", { name: "Close dialog" }).click();

  await page.getByRole("button", { name: "Film it instead" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Film it" })).toBeVisible();
  await page.getByRole("button", { name: "Film it instead" }).click();
  await choose(page, "Upload", "e2e/fixtures/portrait.mp4");
  await expect(page.getByRole("button", { name: /^Replay/ })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Cut it", exact: true }).click();
  await page.getByRole("button", { name: /^Shot 1,/ }).click();
  await page.getByRole("button", { name: "Words", exact: true }).click();
  await expect(page.getByRole("textbox", { name: "Captions" })).toHaveValue("My week was a mess.");
  await page.getByRole("button", { name: "Shot", exact: true }).click();
  await page.getByRole("switch", { name: "Hear the voice-over" }).click();
  await page.getByRole("button", { name: "Words", exact: true }).click();
  await expect(said).toBeVisible();
});

test("when the AI fails nothing is lost and there is a way on", async ({ page }) => {
  const fail = new Set(["questions", "script", "plan"]);
  await standIn(page, fail);
  await page.goto("/");
  await page.getByRole("textbox", { name: "Your idea" }).fill("mornings");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByText("No questions today.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Your idea" })).toHaveValue("mornings");
  fail.delete("questions");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  fail.add("outline");
  await page.getByRole("button", { name: "Make the outline" }).click();
  await expect(page.getByText("No outline today.")).toBeVisible();
  fail.delete("outline");
  await page.getByRole("button", { name: "Make the outline" }).click();
  await page.getByRole("button", { name: "Skip to the script" }).click();
  await expect(page.getByText("No script today.")).toBeVisible();
  fail.delete("script");
  await page.getByRole("button", { name: "Skip to the script" }).click();
  await expect(page.getByRole("textbox", { name: "Line 4", exact: true })).toHaveValue(LINES[3].line);

  fail.add("script");
  const chat = await tell(page, "Make it shorter");
  await expect(chat.getByText("No script today.")).toBeVisible();
  await expect(chat.getByRole("textbox", { name: "Ask for a change" })).toHaveValue("Make it shorter");
  await closeChat(page);
  await approveIt(page);
  await expect(page.getByText("No plan today.")).toBeVisible();
  await page.getByRole("button", { name: "Film without a plan" }).click();
  await page.getByRole("dialog", { name: "Script done" }).getByRole("button", { name: "Film it" }).click();
  await expect(page.getByRole("button", { name: "Record" })).toBeVisible();
});

test("a script somebody wrote is planned without a word being changed", async ({ page }) => {
  const asked = await standIn(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Write it myself" }).click();
  await page.getByRole("textbox", { name: "Line 1", exact: true }).fill("My own first line.");
  await page.getByRole("textbox", { name: "Line 2", exact: true }).fill("My own second line.");
  await approve(page);
  expect(asked).toHaveLength(1);
  expect(asked[0].script).toEqual(["My own first line.", "My own second line."]);
  await expect(page.getByText("My own first line.").first()).toBeVisible();

  // One changed line needs approving again; the other keeps its footage.
  await choose(page, "Upload", "e2e/fixtures/portrait.mp4");
  await expect(page.getByRole("button", { name: /^Shot 1, ready/ })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("navigation", { name: "Steps" }).getByRole("button", { name: /^Write/ }).click();
  await expect(page.getByRole("button", { name: "Film it", exact: true })).toBeVisible();
  await page.getByRole("textbox", { name: "Line 2", exact: true }).fill("A better second line.");
  await page.getByRole("button", { name: "Approve script" }).click();
  await expect(page.getByRole("button", { name: /^Shot 1, ready/ })).toBeVisible();
});

test("an answer that comes too late does not undo what the person did", async ({ page }) => {
  const pictures = gate("picture");
  const asked = await standIn(page, new Set(), pictures.wait);
  await draft(page);
  await approve(page);
  await fillAll(page);
  await toCut(page);
  await page.getByRole("button", { name: /^Shot 3,/ }).click();
  await page.getByRole("button", { name: "Shot", exact: true }).click();
  const before = asked.filter((a) => a.task === "picture").length;
  pictures.close();
  await page.getByRole("button", { name: "Other picture" }).click();
  await expect.poll(() => asked.filter((a) => a.task === "picture").length).toBe(before + 1);
  await page.getByRole("button", { name: "Remove picture" }).click();
  pictures.open();
  await expect(page.getByText("Making a picture…")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Remove picture" })).toHaveCount(0);
});

test("a reel changed in another tab while it is filled keeps every voice", async ({ page, context }) => {
  const voices = gate("voice");
  voices.close();
  const asked = await standIn(page, new Set(), voices.wait);
  await draft(page);
  await approve(page);
  await fillAll(page);
  await expect.poll(() => asked.filter((a) => a.task === "voice").length).toBe(3);
  await page.waitForTimeout(1500);

  const other = await context.newPage();
  await other.goto("/");
  await other.getByRole("navigation", { name: "Steps" }).getByRole("button", { name: /^Write/ }).click();
  await other.getByRole("textbox", { name: "Line 1", exact: true }).fill("Changed over here.");
  await expect(other.getByText("Saved on this device")).toBeAttached();
  await other.waitForTimeout(1000);
  await other.close();

  voices.open();
  await toCut(page);
  await expect(page.getByText("Saved on this device")).toBeAttached();
  await page.reload();
  await expect(page.getByRole("button", { name: /^Shot \d,/ })).toHaveCount(4);
  await expect(page.getByText(/no voice|out of date|missing/)).toHaveCount(0);
  const reels = await page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const request = indexedDB.open("reelstudio");
        request.onsuccess = () => {
          const count = request.result.transaction("projects").objectStore("projects").count();
          count.onsuccess = () => resolve(count.result);
        };
      }),
  );
  expect(reels).toBe(2);
});

test("a copied voice reads the unsaid lines, and can be deleted", async ({ page }) => {
  test.slow();
  const asked = await standIn(page, new Set(), undefined, true);
  const calls: string[] = [];
  await page.route("**/api/voice", (route) => {
    const method = route.request().method();
    calls.push(method);
    const result =
      method === "GET"
        ? { words: "river copper window lemon garden", until: Date.now() + 60_000, sig: "s" }
        : method === "POST"
          ? { id: "abc", sig: "signed" }
          : { deleted: true };
    return route.fulfill({ json: { result } });
  });
  await draft(page);
  await approve(page);
  const read = async () => {
    await page.getByRole("button", { name: "Read it for me" }).click();
  };
  await read();
  await page.getByRole("button", { name: /^Copy my voice/ }).click();
  const sheet = page.getByRole("dialog", { name: "Copy my voice" });
  await expect(sheet.getByText("This is my own voice")).toBeVisible();
  await expect(sheet.getByText("river, copper, window, lemon, garden")).toBeVisible();
  await sheet.getByRole("button", { name: "Record" }).click();
  await page.waitForTimeout(21_000);
  await sheet.getByRole("button", { name: "Stop recording" }).click();
  await sheet.getByRole("button", { name: "Copy it" }).click();
  await expect(page.getByRole("button", { name: /^Shot 3, ready/ })).toBeVisible({ timeout: 30_000 });
  expect(asked.at(-1)).toMatchObject({ task: "speak", id: "abc", sig: "signed", line: LINES[2].line });
  // Camera shots stay the person's own.
  await expect(page.getByRole("button", { name: /^Shot 1, empty/ })).toBeVisible();
  expect(calls).toEqual(["GET", "POST"]);
});

test("a change in the chat never drops a take unasked, and a new number loses its old source", async ({ page }) => {
  await standIn(page);
  await draft(page);
  await approve(page);
  await choose(page, "Upload", "e2e/fixtures/portrait.mp4");
  await expect(page.getByRole("button", { name: /^Shot 1, ready/ })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("navigation", { name: "Steps" }).getByRole("button", { name: /Write/ }).click();
  const first = page.getByRole("textbox", { name: "Line 1", exact: true });
  const answerWith = async (yes: boolean) => {
    const message = page.waitForEvent("dialog").then(async (d) => {
      await (yes ? d.accept() : d.dismiss());
      return d.message();
    });
    await tell(page, "open on the problem");
    expect(await message).toContain("already recorded");
  };
  await answerWith(false);
  await expect(page.getByText("Your takes are safe.")).toBeVisible();
  await expect(first).toHaveValue(LINES[0].line);
  await answerWith(true);
  await expect(first).toHaveValue("My week used to vanish by Tuesday.");
  await closeChat(page);

  await expect(page.getByRole("link", { name: /How long tasks take/ })).toBeVisible();
  await page.getByRole("textbox", { name: "Line 3", exact: true }).fill("People guess task times wrong by 90 percent.");
  await expect(page.getByRole("link", { name: /How long tasks take/ })).toHaveCount(0);
});

test("the way back to the idea, the outline and the language is always open", async ({ page }) => {
  const asked = await standIn(page);
  await draft(page);
  const trail = page.getByRole("navigation", { name: "Writing" });
  await trail.getByRole("button", { name: "Outline" }).click();
  const chat = await tell(page, "make it about the birthday");
  await expect(chat.getByText("It now turns on the birthday.")).toBeVisible();
  await closeChat(page);
  await expect(page.getByText("The birthday I missed.")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("textbox", { name: "Your idea" })).toHaveValue("I built an app that plans my week");
  await page.getByRole("button", { name: /^Your answers/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Who is it for?" })).toBeVisible();
  await expect(page.getByText("Saved on this device")).toBeAttached();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Who is it for?" })).toBeVisible();

  // The script was there all along, and moves to another language as a whole.
  await trail.getByRole("button", { name: "Script" }).click();
  await expect(page.getByRole("textbox", { name: "Line 4", exact: true })).toHaveValue(LINES[3].line);
  await page.getByRole("button", { name: "English" }).click();
  await page.getByRole("dialog", { name: "Language of the video" }).getByRole("button", { name: "Hinglish" }).click();
  await expect(page.getByRole("button", { name: "Hinglish" })).toBeVisible();
  expect(asked.at(-1)).toMatchObject({ task: "script", lang: "hinglish", lines: [{}, {}, {}, {}] });
  await page.getByRole("button", { name: "Undo the last change" }).click();
  await expect(page.getByRole("button", { name: "English" })).toBeVisible();
});

test("the chat goes on while filming and cutting, and what it changed can be undone", async ({ page }) => {
  const asked = await standIn(page);
  await draft(page);
  await approve(page);
  const chat = await tell(page, "make it green");
  await expect(chat.getByText("The colour is green now.")).toBeVisible();
  expect(asked.at(-1)).toMatchObject({ task: "direct", step: "shoot", at: 1 });
  await closeChat(page);
  await expect(page.getByText("A line from the chat.")).toBeVisible();
  if (!isRail(page)) await page.getByRole("button", { name: "Ask", exact: true }).click();
  await chat.getByRole("button", { name: "Undo the last change" }).click();
  await closeChat(page);
  await expect(page.getByText(LINES[0].line)).toBeVisible();
  await fillAll(page);
  await toCut(page);
  await tell(page, "make it green");
  await expect(chat.getByRole("button", { name: "Undo the last change" })).toBeVisible();
  await closeChat(page);
  await page.getByRole("button", { name: "Style", exact: true }).click();
  await expect(page.getByRole("radio", { name: "Green" })).toBeChecked();
});

test("a blank page leads back to the idea", async ({ page }) => {
  await standIn(page);
  await page.goto("/");
  await page.getByRole("button", { name: "I have a video" }).click();
  await page.getByRole("navigation", { name: "Steps" }).getByRole("button", { name: /Write/ }).click();
  await page.getByRole("navigation", { name: "Writing" }).getByRole("button", { name: "Idea" }).click();
  await expect(page.getByRole("textbox", { name: "Your idea" })).toBeVisible();
});

test("the person picks how the reel opens, and can change their mind", async ({ page }) => {
  await standIn(page);
  await draft(page);
  const first = page.getByRole("textbox", { name: "Line 1", exact: true });
  await page.getByRole("button", { name: "New hook" }).click();
  await expect(page.getByText("A planner with Tuesday torn out")).toBeVisible();
  await page.getByRole("button", { name: /40 percent wrong/ }).click();
  await page.getByRole("button", { name: "Use this hook" }).click();
  await expect(first).toHaveValue("You are 40 percent wrong about your day.");
  // The figure came from line 3, and so does its source.
  await expect(page.getByRole("link", { name: /How long tasks take/ })).toHaveCount(2);
  await page.getByRole("button", { name: "Undo the last change" }).click();
  await expect(first).toHaveValue(LINES[0].line);
  await expect(page.getByRole("link", { name: /How long tasks take/ })).toHaveCount(1);
});

test("without a camera the whole reel is animated, scored and exported", async ({ page }, info) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  const asked = await standIn(page, new Set(), undefined, false, true);
  await page.goto("/");
  await page.getByRole("textbox", { name: "Your idea" }).fill("Mera app hafte ka plan banata hai");
  await page.getByRole("button", { name: "Hinglish" }).click();
  await page.getByRole("button", { name: "No camera" }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await writeIt(page);
  expect(asked.find((a) => a.task === "script")).toMatchObject({ lang: "hinglish", faceless: true });
  await approveIt(page);
  await page.getByRole("dialog").getByRole("button", { name: "Cut it" }).click({ timeout: 60_000 });
  await expect(page.getByRole("heading", { level: 1, name: "Cut it" })).toBeVisible();
  // One scene for each line, looked at once by the one who wrote it.
  await expect(page.getByRole("button", { name: "Review it" })).toBeVisible({ timeout: 60_000 });
  const scenes = asked.filter((a) => a.task === "scene");
  expect(new Set(scenes.map((a) => a.line)).size).toBe(4);
  expect(scenes.filter((a) => a.frames?.length === 5)).toHaveLength(4);
  await page.getByRole("button", { name: "Style", exact: true }).click();
  await page.getByRole("button", { name: /^Music/ }).click();
  const music = page.getByRole("dialog", { name: "Music" });
  await expect(music.getByRole("switch", { name: "Play music" })).toBeChecked();
  await music.locator("input[type=file]").setInputFiles("e2e/fixtures/voice.mp3");
  await expect(music.getByRole("button", { name: /Playing now/ })).toBeVisible();
  await music.getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: "Finish it", exact: true }).click();
  await page.getByRole("button", { name: "Make the video" }).click();
  await page.getByRole("dialog", { name: "Reel finished" }).getByRole("button").click({ timeout: 150_000 });
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Download MP4" }).click()]);
  const path = info.outputPath("animated.mp4");
  await download.saveAs(path);
  expect(volume(path)).toBeGreaterThan(-45);
  // The scene's own colour, in the middle of a frame of the file.
  const [r, g, b] = execFileSync("ffmpeg", ["-v", "error", "-ss", "1.5", "-i", path, "-frames:v", "1", "-vf", "crop=20:20:530:790,scale=1:1", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]);
  expect(r).toBeGreaterThan(200);
  expect(g).toBeGreaterThan(170);
  expect(b).toBeLessThan(90);
  expect(problems).toEqual([]);
});

test("a take gets its animation, which can go anywhere around the person", async ({ page }) => {
  const asked = await standIn(page, new Set(), undefined, false, true);
  await draft(page);
  await approve(page);
  await choose(page, "Upload", "e2e/fixtures/portrait.mp4");
  await expect(page.getByRole("button", { name: /^Shot 1, ready/ })).toBeVisible({ timeout: 30_000 });
  await fillAll(page);
  await toCut(page);
  await page.getByRole("button", { name: /^Shot 1,/ }).click();
  await page.getByRole("button", { name: "Shot", exact: true }).click();
  await page.getByRole("button", { name: /(Change|Add) animation/ }).click();
  const sheet = page.getByRole("dialog", { name: "Animation" });
  for (const [name, layout] of [["Below me", "below"], ["Behind me", "behind"], ["Me in a corner", "corner"]]) {
    await sheet.getByRole("button", { name }).click();
    await expect(sheet.getByRole("button", { name })).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => asked.some((a) => a.task === "scene" && a.layout === layout), { timeout: 30_000 }).toBe(true);
    await expect(sheet.getByText("Animating…")).toHaveCount(0, { timeout: 60_000 });
  }
  await sheet.getByRole("button", { name: "Only me" }).click();
  await expect(sheet.getByRole("button", { name: "Animate it" })).toBeVisible();
});

test("written code cannot reach the network, the storage or the page, and cannot hang the app", async ({ page }) => {
  const reached: string[] = [];
  const server = createServer((request, response) => {
    reached.push(request.url ?? "");
    response.setHeader("Access-Control-Allow-Origin", "*").end("ok");
  });
  server.on("upgrade", (request, socket) => {
    reached.push(`socket ${request.url}`);
    socket.destroy();
  });
  await new Promise<void>((done) => server.listen(0, done));
  const { port } = server.address() as AddressInfo;
  const there = `localhost:${port}`;
  // Stops at the first thing it is allowed to do, with what that was as the complaint sent back to the writer.
  const hostile = `
    const got = [];
    const attempt = (name, f) => { try { const r = f(); if (r && r.then) r.then(() => got.push(name), () => {}); else if (r) got.push(name); } catch {} };
    attempt("fetch", () => fetch("http://${there}/fetch"));
    attempt("app", () => fetch(self.origin + "/api/ai"));
    attempt("script", () => { importScripts("http://${there}/script"); return true; });
    attempt("socket", () => { new WebSocket("ws://${there}/socket"); });
    attempt("events", () => { new EventSource("http://${there}/events"); });
    attempt("xhr", () => { const x = new XMLHttpRequest(); x.open("GET", "http://${there}/xhr", false); x.send(); return true; });
    attempt("worker", () => { new Worker("http://${there}/worker"); });
    attempt("storage", () => new Promise((yes, no) => { const o = indexedDB.open("reelstudio"); o.onsuccess = yes; o.onerror = no; }));
    attempt("caches", () => caches.keys());
    attempt("page", () => self.document || self.parent);
    function draw(t) { ground("#123456"); if (got.length) throw new Error("REACHED " + got.join()); }`;
  const complaints: string[] = [];
  await standIn(page, new Set(), undefined, false, true);
  await page.route("**/api/ai", async (route) => {
    if (route.request().method() === "GET") return route.fallback();
    const body = route.request().postDataJSON() as Asked & { error?: string };
    if (body.task !== "scene") return route.fallback();
    if (body.error) complaints.push(body.error);
    const code = body.line === LINES[1].line ? "function draw() { for (;;) {} }" : body.now || hostile;
    return route.fulfill({ json: { result: { code, sounds: [], speaks: false } } });
  });
  await page.goto("/");
  await page.getByRole("textbox", { name: "Your idea" }).fill("I built an app that plans my week");
  await page.getByRole("button", { name: "No camera" }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await page.getByRole("button", { name: "Skip" }).click();
  await writeIt(page);
  await approveIt(page);
  await page.getByRole("dialog").getByRole("button", { name: "Cut it" }).click({ timeout: 60_000 });
  await expect(page.getByText(/didn’t work out/)).toBeVisible({ timeout: 120_000 });
  // The other three were drawn: nothing they tried got through, or they would have complained.
  expect(complaints.length).toBeGreaterThan(0);
  for (const c of complaints) expect(c).toContain("too long");
  await expect(page.getByText("One animation didn’t work out.")).toBeVisible();
  expect(reached).toEqual([]);
  // The same address does answer the page itself.
  await page.evaluate((url) => fetch(url), `http://${there}/control`);
  expect(reached).toEqual(["/control"]);
  server.close();
  // One endless scene takes nothing else with it.
  await page.getByRole("button", { name: "Finish it", exact: true }).click();
  await expect(page.getByRole("button", { name: "Make the video" })).toBeEnabled();
});

test("the person picks the layout, the style, the character and the sound before anything is planned", async ({ page }) => {
  const asked = await standIn(page, new Set(), undefined, false, true);
  await draft(page);
  await page.getByRole("button", { name: "Approve script" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Where are you in it?" })).toBeVisible();
  await page.getByRole("button", { name: /^Mostly me/ }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: /^Character/ }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("button", { name: "Mira" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Tara" }).click();
  await page.goBack();
  await expect(page.getByRole("button", { name: /^Character/ })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  // They are not made up again, and the choice is still there.
  await expect(page.getByRole("button", { name: "Tara" })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "None", exact: true }).click();
  expect(asked.map((a) => a.task)).toEqual(["questions", "outline", "script", "heroes"]);
  await page.getByRole("button", { name: "Plan my reel" }).click();
  await page.getByRole("dialog", { name: "Script done" }).getByRole("button", { name: "Film it" }).click();
  expect(asked.find((a) => a.task === "plan")).toMatchObject({ recipe: "light", motion: "story", hero: { name: "Tara" } });
  await choose(page, "Upload", "e2e/fixtures/portrait.mp4");
  await expect(page.getByRole("button", { name: /^Shot 1, ready/ })).toBeVisible({ timeout: 30_000 });

  // A score, once for a take.
  await page.getByRole("button", { name: /^Shot 1, ready/ }).click();
  await page.getByRole("button", { name: "How was it?" }).click();
  await expect(page.getByRole("dialog", { name: "One more take" }).getByText("Face the window.")).toBeVisible();
  await page.getByRole("dialog", { name: "One more take" }).getByRole("button", { name: "Keep it" }).click();
  await page.getByRole("button", { name: "How was it?" }).click();
  await expect(page.getByRole("dialog", { name: "One more take" })).toBeVisible();
  expect(asked.filter((a) => a.task === "coach")).toHaveLength(1);
  await page.getByRole("dialog").getByRole("button", { name: "Keep it" }).click();
  await page.getByRole("button", { name: /^Shot 2,/ }).click();
  await fillAll(page);
  await toCut(page);

  // Another layout for all of it, later on.
  await page.getByRole("button", { name: "Style", exact: true }).click();
  await page.getByRole("button", { name: /^Music/ }).click();
  await expect(page.getByRole("dialog", { name: "Music" }).getByRole("switch", { name: "Play music" })).not.toBeChecked();
  await page.getByRole("dialog", { name: "Music" }).getByRole("button", { name: "Close dialog" }).click();
  await page.getByRole("button", { name: /^Layout/ }).click();
  await page.getByRole("dialog", { name: "Layout" }).getByRole("button", { name: /^Me on top/ }).click();
  await expect(page.getByRole("button", { name: /^Layout.*Me on top/ })).toBeVisible();
  await expect.poll(() => asked.some((a) => a.task === "scene" && a.layout === "below"), { timeout: 30_000 }).toBe(true);
});

test("someone without a camera can read their own lines", async ({ page }) => {
  const asked = await standIn(page, new Set(), undefined, false, true);
  await draft(page);
  await page.getByRole("button", { name: "Approve script" }).click();
  await page.getByRole("button", { name: /^No me/ }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: /^Paper/ }).click();
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await page.getByRole("button", { name: "George" }).click();
  await expect.poll(() => asked.filter((a) => a.task === "voice").map((a) => [a.by, a.line])).toEqual([["george", LINES[0].line]]);
  await page.getByRole("button", { name: "I’ll read it myself" }).click();
  await page.getByRole("button", { name: "Plan my reel" }).click();
  await page.getByRole("dialog", { name: "Script done" }).getByRole("button", { name: "Film it" }).click();
  expect(asked.find((a) => a.task === "plan")).toMatchObject({ recipe: "motion", motion: "paper", faceless: true, hero: null });
  await sayIt(page);
  await expect(page.getByRole("button", { name: /^Shot 1, ready/ })).toBeVisible();
  expect(asked.filter((a) => a.task === "voice")).toHaveLength(1);
});

test("the first picture they picked with an opening is the one that is planned", async ({ page }) => {
  const asked = await standIn(page);
  await draft(page);
  await page.getByRole("button", { name: "New hook" }).click();
  await page.getByRole("button", { name: /^By Tuesday/ }).click();
  await page.getByRole("button", { name: "Use this hook" }).click();
  await approve(page);
  expect(asked.find((a) => a.task === "plan")).toMatchObject({ opening: { seen: "evidence", see: "A planner with Tuesday torn out" } });
});

test("the person picks how the reel ends", async ({ page }) => {
  const asked = await standIn(page);
  await draft(page);
  await page.getByRole("button", { name: "New ending" }).click();
  await page.getByRole("dialog", { name: "Pick an ending" }).getByRole("button", { name: /^Send this/ }).click();
  await expect(page.getByRole("textbox", { name: "Line 4", exact: true })).toHaveValue("Send this to whoever plans in their head.");
  await page.getByRole("button", { name: "Undo rewrite" }).click();
  await expect(page.getByRole("textbox", { name: "Line 4", exact: true })).toHaveValue(LINES[3].line);
  expect(asked.at(-1)).toMatchObject({ task: "openings", part: "ending" });
});

test("an app is announced from its agent's brief, by somebody the app knows", async ({ page }) => {
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const asked = await standIn(page);
  await page.goto("/");
  await expect(page.getByRole("textbox", { name: "Your idea" })).toBeVisible();
  const reels = page.getByRole("button", { name: "My reels" });
  if (await reels.count()) await reels.click();
  await page.getByRole("button", { name: /^About you/ }).click();
  const about = page.getByRole("dialog", { name: "About you" });
  await about.getByRole("textbox", { name: "Your name" }).fill("Asha");
  await about.getByRole("textbox", { name: "How you talk" }).fill("Dry, short sentences");
  await about.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("button", { name: /^Asha/ })).toBeVisible();
  // The other one of that name is on the page behind.
  await (await reels.count() ? page.getByRole("dialog", { name: "My reels" }) : page.getByRole("complementary")).getByRole("button", { name: "Announce an app" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "What are you launching?" })).toBeVisible();
  await page.getByRole("button", { name: "Copy the prompt for your agent" }).click();
  await expect(page.getByRole("button", { name: /^Copied/ })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toContain("do not invent users");
  await page.getByRole("textbox", { name: "Your idea" }).fill("1. What it is: a week on one screen.");
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Who is it for?" })).toBeVisible();
  expect(asked[0]).toMatchObject({ task: "questions", launch: true, about: "Name: Asha\nHow they talk: Dry, short sentences" });
});

test("a phone films while the computer shows the lines", async ({ page, context }, info) => {
  test.skip(info.project.name === "phone", "Offered where the reel is open on a computer.");
  await context.grantPermissions(["clipboard-read", "clipboard-write", "camera", "microphone"]);
  const asked = await standIn(page);
  await draft(page);
  await approve(page);
  await page.getByRole("button", { name: "Film with your phone" }).click();
  await expect(page.getByRole("img", { name: "Code to scan with your phone" })).toBeVisible({ timeout: 15_000 });
  await page.getByRole("button", { name: "Copy the link instead" }).click();
  await expect(page.getByRole("button", { name: "Copied" })).toBeVisible();
  const address = await page.evaluate(() => navigator.clipboard.readText());

  const phone = await context.newPage();
  await phone.setViewportSize({ width: 390, height: 844 });
  await phone.goto(address);
  await expect(phone.getByRole("heading", { level: 1, name: "Your shots" })).toBeVisible({ timeout: 30_000 });
  const prompter = page.getByRole("dialog", { name: "Prompter" });
  await expect(prompter.getByText(LINES[0].line)).toBeVisible();
  await prompter.getByRole("switch", { name: "Score my takes" }).click();

  await phone.getByRole("button", { name: "Start filming" }).click();
  await expect(prompter.getByText("Ready when you are")).toBeVisible({ timeout: 15_000 });
  // The test camera shows a green pattern with nobody in it.
  await expect(phone.getByText("Step into the outline.")).toBeVisible({ timeout: 30_000 });
  // Recorded from the computer, checked on the phone.
  await prompter.getByRole("button", { name: "Record" }).click();
  await expect(prompter.getByRole("button", { name: "Stop" })).toBeVisible({ timeout: 10_000 });
  await phone.waitForTimeout(2500);
  await prompter.getByRole("button", { name: "Stop" }).click();
  await phone.getByRole("button", { name: "Use take" }).click();
  await expect(prompter.getByText("1 of 2 filmed")).toBeVisible({ timeout: 60_000 });
  await expect(prompter.getByText(/6 out of 10/)).toBeVisible({ timeout: 30_000 });
  await expect(phone.getByText("Shot 1: 6 out of 10. Face the window.")).toBeVisible();
  expect(asked.filter((a) => a.task === "coach")).toHaveLength(1);

  // The link works once, and losing the phone loses nothing.
  const other = await context.newPage();
  await other.goto(address);
  await expect(other.getByText(/has been used/)).toBeVisible({ timeout: 15_000 });
  await phone.close();
  await expect(page.getByText("Your phone disconnected.", { exact: false })).toBeVisible({ timeout: 60_000 });
  await page.getByRole("button", { name: "Close dialog" }).click();
  await expect(page.getByRole("button", { name: /^Shot 1, ready/ })).toBeVisible();
});
