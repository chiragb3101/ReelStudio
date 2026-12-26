# ReelStudio

Type one idea and get a finished vertical video: script, voice, pictures, motion graphics, captions and cuts. Swap in your own footage wherever you like. The reel is edited and exported in the browser, with no account.

1. **Write.** Give it an idea and it writes the script and makes every scene. Or write your own lines, and it edits those without changing a word.
2. **Film.** Each line comes with a shot idea. Record it in the app, upload a clip, or leave the made scene as it is. One long take can be split across the lines automatically.
3. **Cut.** The reel is already assembled and captioned. Change words, graphics (by asking, or by hand), pictures, voice, trims, order and style.
4. **Finish.** Download a 1080×1920 MP4, a cover image and the post text.

Making scenes from an idea needs an AI key on the server (below). Without one, the app still takes a script and your footage to a finished MP4.

## Run it

You need Node 22 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Nothing needs configuring.

To try it on a phone, use an `https` address. Browsers only allow the camera and video export on secure pages, so `http://192.168…` will not work.

## Turn on AI

Copy `.env.example` to `.env.local` and add an [OpenRouter](https://openrouter.ai/keys) key. One key covers writing (Claude), voice (ElevenLabs) and pictures (FLUX). A reel costs roughly 10 cents. Without a key those buttons are hidden and everything else works.

You pay for what visitors generate, so:

- **Set a credit limit on the key itself.** It is the only hard ceiling on spending.
- The app also limits each visitor per hour and everyone per day in approximate cents (`AI_CENTS_*`).
- On serverless hosting, add Upstash Redis so those limits are shared between instances. Without it each instance counts separately.
- Per-visitor limits rely on your host setting the client IP header. Vercel and most proxies do; a bare `next start` on the internet does not.

## Host it

Any host that runs Next.js works, including serverless. The server only serves the page and `/api/ai`. Footage never reaches it; ideas and script lines do when AI is used, and go on to OpenRouter.

## How it works

| Path | What it does |
| --- | --- |
| `src/core/draw.ts` | Paints one frame. Preview and export both use it, so they match. |
| `src/core/graphics.ts` | Animates motion graphics from plain data, timed to the spoken words. |
| `src/core/export.ts` | Decodes clips, draws, encodes H.264 and AAC with [Mediabunny](https://mediabunny.dev), then reopens the file to check it. |
| `src/core/player.ts` | Plays the edit on a canvas, driven by the audio clock. |
| `src/core/listen.ts` | Times captions. Estimates at once from the script, then listens with Whisper on the device. |
| `src/core/captions.ts` | Lines up what was said with what was written. |
| `src/core/one-take.ts` | Cuts one long take into shots. |
| `src/core/db.ts` | Saves projects and footage in IndexedDB. |
| `src/state/studio.tsx` | The state every screen uses. |
| `src/state/maker.ts` | Idea to reel: script and edit first, then voices and pictures in parallel. |
| `src/app/api/ai/route.ts` | The only server endpoint. Checks origin, input and limits. |
| `src/server/` | Prompts, limits and the calls to OpenRouter. |

AI never writes code that runs. It fills in a small schema (`Graphic` in `src/core/types.ts`), which is checked and then drawn by the app.

Matching captions to a recorded voice downloads a speech model of about 80 MB from Hugging Face, plus its runtime from jsDelivr, the first time. It starts by itself on computers and asks on phones. If the download fails, estimated timing stays.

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
