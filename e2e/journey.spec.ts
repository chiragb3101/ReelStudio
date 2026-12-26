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

async function make(page: Page) {
  await page.getByRole("button", { name: "Make the video" }).click();
  await page.getByRole("dialog", { name: "Reel finished" }).getByRole("button").click({ timeout: 120_000 });
}

async function upload(page: Page, files: Parameters<FileChooser["setFiles"]>[0]) {
  const [chooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: "Upload", exact: true }).first().click(),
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
  await page.getByRole("button", { name: "Use a text card" }).click();
  await expect(page.getByText("All shots filmed")).toBeVisible();

  await goTo(page, "Cut");
  await expect(page.getByRole("textbox", { name: "Captions" })).toHaveValue(HOOK);
  await page.getByRole("button", { name: /^Shot 2,/ }).click();
  await expect(page.getByRole("textbox", { name: "Captions" })).toHaveValue(STORY);

  await goTo(page, "Finish");
  await expect(page.getByRole("textbox", { name: "Title" })).not.toBeEmpty();
  await expect(page.getByRole("textbox", { name: /ready to edit into a post/ })).toHaveValue(new RegExp(HOOK.slice(0, 20)));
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
  await goTo(page, "Finish");
  await make(page);
  const button = page.getByRole("button", { name: "Download MP4" });
  await expect(button).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent("download"), button.click()]);
  const path = info.outputPath("take.mp4");
  await download.saveAs(path);
  expect(probe(path).map((s) => s.codec_name).sort()).toEqual(["aac", "h264"]);
  expect(readFileSync(path).length).toBeGreaterThan(100_000);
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
