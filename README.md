# ReelStudio

Write a script, film it line by line, and download a finished, captioned vertical video. It runs in the browser: no account, no upload, no setup for the person using it.

1. **Write.** Each line of the script is one shot.
2. **Shoot.** Record in the app with the line on screen, or upload clips. You can also upload one long take and let the app find each line, or show a line as a text card.
3. **Cut.** The reel is already assembled, trimmed to speech and captioned. Fix words, trims, framing, order and style.
4. **Finish.** Download a 1080×1920 MP4, a cover image and the post text.

## Run it

You need Node 22 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Nothing needs configuring.

To try it on a phone, use an `https` address. Browsers only allow the camera and video export on secure pages, so `http://192.168…` will not work.

## Optional: AI writing

Copy `.env.example` to `.env.local` and add an [OpenRouter](https://openrouter.ai/keys) key. This turns on drafting, line rewrites and post text for everyone who uses your server. Without a key those buttons are hidden and everything else works.

You pay for what visitors generate, so:

- **Set a credit limit on the key itself.** It is the only hard ceiling on spending.
- The app also limits each visitor per hour and everyone per day (`AI_LIMIT_*`).
- On serverless hosting, add Upstash Redis so those limits are shared between instances. Without it each instance counts separately.
- Per-visitor limits rely on your host setting the client IP header. Vercel and most proxies do; a bare `next start` on the internet does not.

## Host it

Any host that runs Next.js works, including serverless. The server only serves the page and `/api/ai`. Video never reaches it.

## How it works

| Path | What it does |
| --- | --- |
| `src/core/draw.ts` | Paints one frame. Preview and export both use it, so they match. |
| `src/core/export.ts` | Decodes clips, draws, encodes H.264 and AAC with [Mediabunny](https://mediabunny.dev), then reopens the file to check it. |
| `src/core/player.ts` | Plays the edit on a canvas, driven by the audio clock. |
| `src/core/listen.ts` | Times captions. Estimates at once from the script, then listens with Whisper on the device. |
| `src/core/captions.ts` | Lines up what was said with what was written. |
| `src/core/one-take.ts` | Cuts one long take into shots. |
| `src/core/db.ts` | Saves projects and footage in IndexedDB. |
| `src/state/studio.tsx` | The state every screen uses. |
| `src/app/api/ai/route.ts` | The only server endpoint. |

Matching captions to a voice downloads a speech model of about 80 MB from Hugging Face, plus its runtime from jsDelivr, the first time. It starts by itself on computers and asks on phones. If the download fails, estimated timing stays.

### Limits

- Reels up to 3 minutes; clips up to 15 minutes and 2 GB.
- Export needs a browser with WebCodecs and an H.264 encoder: current Chrome, Edge and Safari.
- iPhone HEVC clips open in Safari, and in Chrome where the device can decode them. Elsewhere the app explains how to convert.
- Work is stored in one browser on one device. Clearing site data deletes it.

## Test

```bash
npm run lint
npm run typecheck
npm test              # captions, timeline, AI endpoint and limits
npm run test:e2e      # the full journey, desktop and phone, checking the MP4
```

The end-to-end tests need Google Chrome and `ffmpeg`.
