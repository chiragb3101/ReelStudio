import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { expect, test, type FileChooser, type Page } from "@playwright/test";

const fixture = (name: string) => `e2e/fixtures/${name}`;
const HOOK = "Most founders undercharge because they price their time, not the result.";
const STORY = "Last year I doubled my price. I lost two clients, and made more money.";

function probe(path: string): Record<string, string>[] {
  const out = execFileSync("ffprobe", [
    "-v", "error", "-show_entries",
    "stream=codec_type,codec_name,width,height,pix_fmt,duration,nb_frames", "-of", "json", path,
  ]).toString();
  return (JSON.parse(out) as { streams: Record<string, string>[] }).streams;
}

function meanVolume(path: string, from: number, seconds: number): number {
  const log = execFileSync("sh", [
    "-c", 'ffmpeg -hide_banner -ss "$1" -t "$2" -i "$0" -vn -af volumedetect -f null - 2>&1',
    path, String(from), String(seconds),
  ]).toString();
  return Number(/mean_volume: (-?[\d.]+|-inf)/.exec(log)?.[1].replace("-inf", "-999"));
}

/** Complete a step, see its arc close and move on. */
async function goTo(page: Page, step: "Film" | "Cut" | "Finish") {
  const button = page.getByRole("button", { name: `${step} it`, exact: true });
  await button.click();
  const win = page.getByRole("dialog");
  await expect(win.getByRole("heading", { name: /done$/ })).toBeVisible();
  await win.getByRole("button", { name: `${step} it` }).click();
  await expect(page.getByRole("heading", { level: 1, name: `${step} it` })).toBeVisible();
}

async function useCard(page: Page) {
  await page.getByRole("button", { name: "More options" }).click();
  await page.getByRole("button", { name: "Use a text card" }).click();
}

/** Play the cut to the end: only a reel that was watched closes the Cut arc. */
async function watch(page: Page) {
  await page.getByRole("button", { name: /^Shot 1,/ }).click();
  await page.getByRole("button", { name: "Play", exact: true }).click();
  await expect(page.getByText("Every shot checked").first()).toBeVisible({ timeout: 60_000 });
}

/** Move on from a step that was not completed: no arc, no celebration. */
async function skipTo(page: Page, step: "Film" | "Cut" | "Finish") {
  await page.getByRole("button", { name: `${step} it`, exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: `${step} it` })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

async function make(page: Page) {
  await page.getByRole("button", { name: "Make the video" }).click();
  await page.getByRole("dialog", { name: "Reel finished" }).getByRole("button").click({ timeout: 120_000 });
}

async function upload(page: Page, files: Parameters<FileChooser["setFiles"]>[0], name = "Upload") {
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name, exact: true }).first().click(),
  ]);
  await chooser.setFiles(files);
}

test("a stranger goes from a script to a finished MP4", async ({ page }, info) => {
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(e.message));
  // The speech model is optional; the journey has to work when it cannot be fetched.
  await page.route(/huggingface\.co|hf\.co|jsdelivr\.net/, (r) => r.abort());

  await page.goto("/");
  const lines = page.getByRole("textbox", { name: /^Line \d+$/ });
  await lines.nth(0).fill(HOOK);
  await lines.nth(1).fill(STORY);
  await lines.nth(2).fill("Raise it until someone says no");
  await expect(page.getByRole("button", { name: /write it for me|draft it/i })).toHaveCount(0);

  await goTo(page, "Film");
  await upload(page, [fixture("portrait.mp4"), fixture("landscape.mov")]);
  await expect(page.getByRole("button", { name: /^Shot \d, ready/ })).toHaveCount(2, { timeout: 30_000 });
  await page.getByRole("button", { name: /^Shot 3, empty/ }).click();
  await useCard(page);
  await expect(page.getByText("All shots ready").first()).toBeVisible();

  await goTo(page, "Cut");
  await expect(page.getByRole("textbox", { name: "Captions" })).toHaveValue(HOOK);
  await page.getByRole("button", { name: /^Shot 2,/ }).click();
  await expect(page.getByRole("textbox", { name: "Captions" })).toHaveValue(STORY);
  await watch(page);

  await goTo(page, "Finish");
  await page.getByRole("button", { name: /^Post text/ }).click();
  await expect(page.getByRole("textbox", { name: /ready to edit into a post/ })).toHaveValue(new RegExp(HOOK.slice(0, 20)));
  await page.getByRole("button", { name: "Close dialog" }).click();
  await make(page);
  const button = page.getByRole("button", { name: "Download MP4" });
  await expect(button).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
  const path = info.outputPath("reel.mp4");
  await download.saveAs(path);
  expect(download.suggestedFilename()).toMatch(/^most-founders.*\.mp4$/);

  const streams = probe(path);
  const video = streams.find((s) => s.codec_type === "video");
  const audio = streams.find((s) => s.codec_type === "audio");
  expect(video).toMatchObject({ codec_name: "h264", width: 1080, height: 1920, pix_fmt: "yuv420p" });
  expect(audio?.codec_name).toBe("aac");
  const seconds = Number(video?.duration);
  expect(seconds).toBeGreaterThan(10);
  expect(Math.abs(seconds - Number(audio?.duration))).toBeLessThan(0.1);
  expect(Number(video?.nb_frames)).toBe(Math.round(seconds * 30));
  // Speech in both filmed shots, silence under the text card at the end.
  expect(meanVolume(path, 0.5, 3)).toBeGreaterThan(-35);
  expect(meanVolume(path, 5.5, 3)).toBeGreaterThan(-35);
  expect(meanVolume(path, seconds - 1.5, 1.2)).toBeLessThan(-70);

  await page.getByRole("button", { name: /^Cover/ }).click();
  await expect(page.getByRole("textbox", { name: "Title" })).not.toBeEmpty();
  const [cover] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download cover" }).click(),
  ]);
  const coverPath = info.outputPath("cover.jpg");
  await cover.saveAs(coverPath);
  expect(probe(coverPath)[0]).toMatchObject({ width: 1080, height: 1920 });
  expect(problems).toEqual([]);
});

test("a take recorded in the app survives a reload and exports", async ({ page }, info) => {
  await page.route(/huggingface\.co|hf\.co|jsdelivr\.net/, (r) => r.abort());
  await page.goto("/");
  await page.getByRole("textbox", { name: "Line 1", exact: true }).fill("This is a test of the camera.");
  await goTo(page, "Film");
  await page.getByRole("button", { name: /^Record/ }).first().click();
  const camera = page.getByRole("dialog");
  await camera.getByRole("button", { name: /^(record|start)/i }).click();
  await page.waitForTimeout(6500);
  await camera.getByRole("button", { name: /stop/i }).click();
  await camera.getByRole("button", { name: "Use take" }).click();
  await expect(page.getByRole("button", { name: /^Replay/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Saved on this device")).toBeAttached();

  await page.reload();
  await expect(page.getByRole("button", { name: /^Replay/ })).toBeVisible();
  await goTo(page, "Cut");
  await skipTo(page, "Finish");
  await make(page);
  const button = page.getByRole("button", { name: "Download MP4" });
  await expect(button).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
  const path = info.outputPath("take.mp4");
  await download.saveAs(path);
  expect(probe(path).map((s) => s.codec_name).sort()).toEqual(["aac", "h264"]);
  // Chrome's fake microphone beeps once a second, so the trimmed take can be under a second long.
  expect(readFileSync(path).length).toBeGreaterThan(40_000);
});

test("dead ends explain themselves", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Finish", exact: true }).click();
  await expect(page.getByText(/Add a clip or text card/)).toBeVisible();

  await page.getByRole("textbox", { name: "Line 1", exact: true }).fill("Hello there.");
  await goTo(page, "Film");
  await upload(page, {
    name: "notes.mp4", mimeType: "video/mp4", buffer: Buffer.from("this is not a video"),
  });
  await expect(page.getByText(/isn't a video we can read/)).toBeVisible();
});

test("editing keeps what was made honest", async ({ page }) => {
  await page.route(/huggingface\.co|hf\.co|jsdelivr\.net/, (r) => r.abort());
  await page.goto("/");
  const lines = page.getByRole("textbox", { name: /^Line \d+$/ });
  await lines.nth(0).fill("The first card.");
  await lines.nth(1).fill("The second card.");
  await goTo(page, "Film");

  // Back leaves an open camera, not the step behind it.
  await page.getByRole("button", { name: /^Record/ }).first().click();
  await expect(page.getByRole("dialog", { name: "Camera" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog", { name: "Camera" })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1, name: "Film it" })).toBeVisible();

  await useCard(page);
  await page.getByRole("button", { name: /^Shot 2, empty/ }).click();
  await useCard(page);
  await page.getByRole("button", { name: /^Shot 1, ready/ }).click();

  // Escape on the win screen stays put, and the arc is not awarded twice.
  await page.getByRole("button", { name: "Cut it", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Filming done" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { level: 1, name: "Film it" })).toBeVisible();
  await skipTo(page, "Cut");

  // Replacing the second shot opens the second shot.
  const tool = (name: string) => page.getByRole("radio", { name }).or(page.getByRole("button", { name, exact: true })).first();
  await page.getByRole("button", { name: /^Shot 2,/ }).click();
  await tool("Shot").click();
  await page.getByRole("button", { name: "Film this instead" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Film it" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Shot 2" })).toBeVisible();
  await skipTo(page, "Cut");
  await skipTo(page, "Finish");
  await make(page);
  await expect(page.getByRole("button", { name: "Download MP4" })).toBeVisible();

  // A changed reel never offers the old file.
  await page.getByRole("navigation", { name: "Steps" }).getByRole("button", { name: /^Write/ }).click();
  await lines.nth(0).fill("The first card, changed.");
  await page.getByRole("navigation", { name: "Steps" }).getByRole("button", { name: /^Finish/ }).click();
  await expect(page.getByRole("button", { name: "Make the video" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Download MP4" })).toHaveCount(0);
});

test("a failed save says so and keeps the footage already stored", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Line 1", exact: true }).fill("Keep me safe.");
  await goTo(page, "Film");
  await upload(page, fixture("portrait.mp4"));
  await expect(page.getByRole("button", { name: /^Replay/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Saved on this device")).toBeAttached();
  const stored = () =>
    page.evaluate(async () => {
      const [info] = await indexedDB.databases();
      const db = await new Promise<IDBDatabase>((done, fail) => {
        const open = indexedDB.open(info.name ?? "");
        open.onsuccess = () => done(open.result);
        open.onerror = () => fail(open.error);
      });
      const all = await new Promise<{ id: string }[]>((done) => {
        const get = db.transaction("clips").objectStore("clips").getAll();
        get.onsuccess = () => done(get.result as { id: string }[]);
      });
      db.close();
      return all.map((c) => c.id);
    });
  const before = await stored();
  expect(before).toHaveLength(1);

  await page.evaluate(() => {
    const put = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args: Parameters<typeof put>) {
      if (this.name === "clips") throw new DOMException("full", "QuotaExceededError");
      return put.apply(this, args);
    };
  });
  await page.getByRole("button", { name: "More options" }).click();
  await upload(page, fixture("landscape.mov"), "Upload another");
  await expect(page.getByText(/save/i).filter({ hasText: /n’t|not|failed/i }).first()).toBeVisible({ timeout: 30_000 });
  expect(await stored()).toEqual(before);
  await page.reload();
  await expect(page.getByRole("button", { name: /^Replay/ })).toBeVisible();
});

test("an emptied script stays empty after a reload", async ({ page }) => {
  await page.goto("/");
  const line = page.getByRole("textbox", { name: "Line 1", exact: true });
  await line.fill("Delete me later.");
  await expect(page.getByText("Saved on this device")).toBeAttached();
  await page.waitForTimeout(700);
  await line.fill("");
  await page.waitForTimeout(700);
  await page.reload();
  await expect(line).toHaveValue("");
});

test("a second tab cannot delete footage", async ({ page, context }) => {
  await page.goto("/");
  const line = (p: Page) => p.getByRole("textbox", { name: "Line 1", exact: true });
  const toWrite = (p: Page) => p.getByRole("navigation", { name: "Steps" }).getByRole("button", { name: /^Write/ }).click();
  await line(page).fill("Two tabs.");
  await goTo(page, "Film");
  await expect(page.getByText("Saved on this device")).toBeAttached();
  await page.waitForTimeout(700);

  const other = await context.newPage();
  await other.goto("/");
  await expect(other.getByRole("heading", { level: 1, name: "Film it" })).toBeVisible();
  await upload(page, fixture("portrait.mp4"));
  await expect(page.getByRole("button", { name: /^Replay/ })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("Saved on this device")).toBeAttached();

  // The other tab is behind. Editing there keeps both versions.
  await toWrite(other);
  await line(other).fill("Two tabs, edited in the second.");
  await expect(other.getByText(/changed in another tab/)).toBeVisible();
  const reels = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((done) => {
      const open = indexedDB.open("reelstudio");
      open.onsuccess = () => done(open.result);
    });
    const all = <T,>(name: string) =>
      new Promise<T[]>((done) => {
        const get = db.transaction(name).objectStore(name).getAll();
        get.onsuccess = () => done(get.result as T[]);
      });
    const clips = (await all<{ id: string }>("clips")).map((c) => c.id);
    const used = (await all<{ shots: { clipId: string | null }[] }>("projects")).flatMap((p) => p.shots.map((s) => s.clipId));
    db.close();
    return { clips, used };
  });
  expect(reels.used).toHaveLength(2);
  expect(reels.clips).toHaveLength(1);
  for (const id of reels.clips) expect(reels.used).toContain(id);
});

test("coming back to a tab picks up what another tab saved", async ({ page, context }) => {
  await page.goto("/");
  const line = (p: Page) => p.getByRole("textbox", { name: "Line 1", exact: true });
  await line(page).fill("First version.");
  await page.waitForTimeout(900);
  const other = await context.newPage();
  await other.goto("/");
  await line(other).fill("Second version.");
  await other.waitForTimeout(900);
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(line(page)).toHaveValue("Second version.");
  await line(page).fill("Third version.");
  await page.waitForTimeout(900);
  await expect(page.getByText(/changed in another tab/)).toHaveCount(0);
});

test("Back closes what is open, even on the first screen", async ({ page }) => {
  await page.goto("about:blank");
  await page.goto("/");
  // Where there is room the list of reels is always there, so something in it is opened instead.
  await expect(page.getByRole("heading", { level: 1, name: "Write it" })).toBeVisible();
  const reels = page.getByRole("button", { name: "My reels" });
  await ((await reels.count()) ? reels : page.getByRole("button", { name: /^About you/ })).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1, name: "Write it" })).toBeVisible();

  await page.getByRole("textbox", { name: "Line 1", exact: true }).fill("Camera line.");
  await page.getByRole("button", { name: "Film it", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Script done" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1, name: "Write it" })).toBeVisible();
  await skipTo(page, "Film");
  await page.waitForTimeout(700);

  // Arriving again, straight into Film, with nothing behind it but another site.
  await page.goto("about:blank");
  await page.goto("/");
  const camera = page.getByRole("dialog", { name: "Camera" });
  await page.getByRole("button", { name: /^Record/ }).first().click();
  await camera.getByRole("button", { name: "Record", exact: true }).click();
  await expect(camera.getByRole("button", { name: "Stop recording" })).toBeVisible({ timeout: 10_000 });
  await page.waitForTimeout(3500);
  const asked: string[] = [];
  page.on("dialog", (d) => {
    asked.push(d.message());
    void d.dismiss();
  });
  for (const n of [1, 2]) {
    await page.goBack();
    await expect.poll(() => asked.length).toBe(n);
    await page.waitForTimeout(200);
    await expect(camera).toBeVisible();
  }
});
