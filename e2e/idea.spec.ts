import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

/*
 * The AI's answers are stand-ins here: these tests check what the app does with them.
 * They say nothing about how good a live model's answers are.
 */
const file = (name: string) => readFileSync(`e2e/fixtures/${name}`).toString("base64");
const graphic = (kind: string, title = "", items: [string, number][] = [], prefix = "", suffix = "") => ({
  kind, title, prefix, suffix, items: items.map(([text, value]) => ({ text, value })),
});
const shot = (line: string, g: ReturnType<typeof graphic>, picture: string, transition: string, emphasis: string[]) => ({
  line, direction: "Film it by a window, close up.", graphic: g, emphasis, transition,
  picture: picture ? { prompt: picture, sig: "signed" } : null,
});
const REEL = {
  title: "Win back your morning",
  accent: "yellow",
  post: "Your first hour sets the tone.\n\n#morning",
  shots: [
    shot("Your phone gets the best hour of your day.", graphic("words", "Your phone gets the best hour of your day."), "", "cut", ["phone", "best"]),
    shot("An hour a day is 365 hours a year.", graphic("number", "", [["hours a year", 365]]), "A phone on a bed", "zoom", ["365"]),
    shot("Try water, light, then a walk.", graphic("list", "Instead", [["Water", 0], ["Light", 0], ["A walk", 0]]), "", "wipe", ["water"]),
    shot("Scrolling feels like rest. Walking is rest.", graphic("versus", "", [["Scrolling", 0], ["Walking", 0]]), "", "cut", ["rest"]),
    shot("Compare the minutes.", graphic("chart", "Minutes", [["Phone", 60], ["Walk", 20], ["Water", 1]], "", " min"), "", "fade", ["minutes"]),
    shot("Wake, wait, then look.", graphic("flow", "", [["Wake", 0], ["Wait", 0], ["Look", 0]]), "", "cut", ["wait"]),
    shot("Leave it in the kitchen tonight.", graphic("none"), "A kitchen at night", "zoom", ["kitchen"]),
  ],
};

interface Asked {
  task: string;
  line?: string;
  script?: string[];
  by?: string;
}

/** Answers like the server would. `fail` names tasks that break, `wait` holds answers back. */
async function standIn(
  page: Page,
  fail: Set<string> = new Set(),
  wait: (task: string) => Promise<void> = async () => undefined,
): Promise<Asked[]> {
  const asked: Asked[] = [];
  await page.route("**/api/ai", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { available: true } });
    const body = route.request().postDataJSON() as Asked;
    asked.push(body);
    await wait(body.task);
    if (fail.has(body.task)) return route.fulfill({ status: 502, json: { error: `No ${body.task} today.` } });
    if (body.task === "voice") {
      const words = (body.line ?? "").split(/\s+/);
      return route.fulfill({
        json: {
          result: {
            audio: file("voice.mp3"), type: "audio/mpeg",
            words: words.map((text, i) => ({ text, start: (i * 2.2) / words.length, end: ((i + 0.8) * 2.2) / words.length })),
          },
        },
      });
    }
    if (body.task === "picture") return route.fulfill({ json: { result: { image: file("picture.jpg"), type: "image/jpeg" } } });
    if (body.task === "graphic") {
      return route.fulfill({ json: { result: { graphic: graphic("flow", "Asked for", [["One", 0], ["Two", 0]]), emphasis: [] } } });
    }
    const script = body.script ?? [];
    const shots = script.length ? script.map((line, i) => ({ ...REEL.shots[i], line })) : REEL.shots;
    return route.fulfill({ json: { result: { ...REEL, shots } } });
  });
  return asked;
}

const volume = (path: string) => {
  const log = execFileSync("sh", ["-c", 'ffmpeg -hide_banner -i "$0" -vn -af volumedetect -f null - 2>&1', path]).toString();
  return Number(/mean_volume: (-?[\d.]+)/.exec(log)?.[1] ?? -999);
};

test("one idea becomes a finished video with nothing filmed", async ({ page }, info) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  const asked = await standIn(page);
  await page.goto("/");
  await page.getByRole("textbox", { name: "Your idea" }).fill("why your first hour decides your day");
  await page.getByRole("button", { name: "Tell a story" }).click();
  await page.getByRole("button", { name: "Make my reel" }).click();

  const win = page.getByRole("dialog", { name: "First cut ready" });
  await expect(win).toBeVisible({ timeout: 60_000 });
  expect(asked.filter((a) => a.task === "voice")).toHaveLength(7);
  expect(asked.filter((a) => a.task === "picture")).toHaveLength(2);
  await win.getByRole("button", { name: "Watch it" }).click();
  await expect(page.getByRole("button", { name: /^Shot \d,/ })).toHaveCount(7);
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByText("Every shot checked").first()).toBeVisible({ timeout: 90_000 });

  // It is all there after a reload, without asking for anything again.
  const before = asked.length;
  await expect(page.getByText("Saved on this device")).toBeAttached();
  await page.reload();
  await expect(page.getByRole("button", { name: /^Shot \d,/ })).toHaveCount(7);
  await expect(page.getByText(/no voice yet|out of date|missing/)).toHaveCount(0);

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
  expect(Number(streams[0].duration)).toBeGreaterThan(14);
  expect(volume(path)).toBeGreaterThan(-35);
  expect(asked).toHaveLength(before);
  expect(problems).toEqual([]);
});

test("a made scene can be changed, revoiced and filmed over", async ({ page }) => {
  await page.route(/huggingface\.co|hf\.co|jsdelivr\.net/, (r) => r.abort());
  const asked = await standIn(page);
  await page.goto("/");
  await page.getByRole("textbox", { name: "Your idea" }).fill("mornings");
  await page.getByRole("button", { name: "Make my reel" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Watch it" }).click({ timeout: 60_000 });

  const said = page.getByRole("textbox", { name: "What is said" });
  await said.fill("Your phone steals your morning.");
  await page.getByRole("button", { name: "Update voice" }).click();
  await expect.poll(() => asked.at(-1)).toMatchObject({ task: "voice", line: "Your phone steals your morning." });
  await expect(page.getByText("Recording the voice…")).toHaveCount(0);
  await expect(page.getByText("out of date")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Update voice" })).toHaveCount(0);

  await page.getByRole("button", { name: "Shot", exact: true }).click();
  await page.getByRole("button", { name: "Change the graphic" }).click();
  const sheet = page.getByRole("dialog", { name: "Graphic" });
  await sheet.getByRole("textbox", { name: "Ask for a change" }).fill("show it as steps");
  await sheet.getByRole("button", { name: "Change it" }).click();
  await expect(sheet.getByRole("button", { name: "Steps" })).toHaveAttribute("aria-pressed", "true");
  await expect(sheet.getByRole("textbox", { name: "Part 1" })).toHaveValue("One");
  await sheet.getByRole("button", { name: "Chart" }).click();
  await sheet.getByRole("spinbutton", { name: "Value 1" }).fill("12.5");
  await sheet.getByRole("button", { name: "Close dialog" }).click();

  await page.getByRole("button", { name: "Film this instead" }).click();
  await page.getByRole("button", { name: "More options" }).click();
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: "Upload a clip instead" }).click(),
  ]);
  await chooser.setFiles("e2e/fixtures/portrait.mp4");
  await expect(page.getByRole("button", { name: /^Replay/ })).toBeVisible({ timeout: 30_000 });
  await page.getByRole("button", { name: "Cut it", exact: true }).click();
  await page.getByRole("button", { name: /^Shot 1,/ }).click();
  await expect(page.getByRole("textbox", { name: "Captions" })).toHaveValue("Your phone steals your morning.");
  await page.getByRole("button", { name: "Shot", exact: true }).click();
  await page.getByRole("switch", { name: "Keep the made voice" }).click();
  await page.getByRole("button", { name: "Words", exact: true }).click();
  await expect(said).toBeVisible();
});

test("a voice that fails is said plainly and can be finished later", async ({ page }) => {
  const fail = new Set(["reel"]);
  await standIn(page, fail);
  await page.goto("/");
  await page.getByRole("textbox", { name: "Your idea" }).fill("mornings");
  await page.getByRole("button", { name: "Make my reel" }).click();
  await expect(page.getByText("No reel today.")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Your idea" })).toHaveValue("mornings");

  fail.clear();
  fail.add("voice");
  await page.getByRole("button", { name: "Make my reel" }).click();
  await expect(page.getByText("Some scenes have no voice yet.")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  fail.clear();
  await page.getByRole("button", { name: "Update voice" }).click();
  await expect(page.getByText("Some scenes have no voice yet.")).toHaveCount(0, { timeout: 30_000 });
});

test("a written script is edited without a word being changed", async ({ page }) => {
  const asked = await standIn(page);
  await page.goto("/");
  await page.getByRole("button", { name: "Write it myself" }).click();
  await page.getByRole("textbox", { name: "Line 1", exact: true }).fill("My own first line.");
  await page.getByRole("textbox", { name: "Line 2", exact: true }).fill("My own second line.");
  await page.getByRole("button", { name: "Make it for me" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Watch it" }).click({ timeout: 60_000 });
  expect(asked[0].script).toEqual(["My own first line.", "My own second line."]);
  await expect(page.getByRole("textbox", { name: "What is said" })).toHaveValue("My own first line.");
});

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

test("an answer that comes too late does not undo what the person did", async ({ page }) => {
  const pictures = gate("picture");
  const asked = await standIn(page, new Set(), pictures.wait);
  await page.goto("/");
  await page.getByRole("textbox", { name: "Your idea" }).fill("mornings");
  await page.getByRole("button", { name: "Make my reel" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Watch it" }).click({ timeout: 60_000 });
  await page.getByRole("button", { name: /^Shot 2,/ }).click();
  await page.getByRole("button", { name: "Shot", exact: true }).click();
  pictures.close();
  await page.getByRole("button", { name: "Try another picture" }).click();
  await expect.poll(() => asked.filter((a) => a.task === "picture").length).toBe(3);
  await page.getByRole("button", { name: "Remove the picture" }).click();
  pictures.open();
  await expect(page.getByText("Making a picture…")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Remove the picture" })).toHaveCount(0);
});

test("a reel changed in another tab while it is made keeps every voice", async ({ page, context }) => {
  const voices = gate("voice");
  voices.close();
  const asked = await standIn(page, new Set(), voices.wait);
  await page.goto("/");
  await page.getByRole("textbox", { name: "Your idea" }).fill("mornings");
  await page.getByRole("button", { name: "Make my reel" }).click();
  await expect.poll(() => asked.filter((a) => a.task === "voice").length).toBe(3);
  await page.waitForTimeout(1500);

  const other = await context.newPage();
  await other.goto("/");
  await other.getByRole("textbox", { name: "Line 1", exact: true }).fill("Changed over here.");
  await expect(other.getByText("Saved on this device")).toBeAttached();
  await other.waitForTimeout(1000);
  await other.close();

  voices.open();
  await page.getByRole("dialog").getByRole("button", { name: "Watch it" }).click({ timeout: 60_000 });
  await expect(page.getByText("Saved on this device")).toBeAttached();
  await page.reload();
  await expect(page.getByRole("button", { name: /^Shot \d,/ })).toHaveCount(7);
  await expect(page.getByText(/no voice yet|out of date|missing/)).toHaveCount(0);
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
