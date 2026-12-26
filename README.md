# ReelStudio

Make a reel in minutes, with yourself in it. ReelStudio asks the right questions, drafts the script with you, tells you what to film and from which angle, and puts your takes, your screenshots, motion graphics and captions together. The reel is edited and exported in the browser, with no account.

1. **Write.** Say what the reel is about. It asks a few questions, and for things worth showing, such as a screenshot of your app. Then it drafts a script, links the source of every fact it added, and changes the script as you talk to it. Nothing goes further until you approve it. Or write your own lines.
2. **Film.** Every approved line becomes a shot: you on camera with an angle and a framing guide, something of yours on screen, or a motion graphic. Record or upload, and say the lines that go over pictures. Whatever you skip can be filled in for you.
3. **Cut.** The reel is already assembled and captioned. Change words, graphics (by asking, or by hand), voice, trims, order and style.
4. **Finish.** Download a 1080×1920 MP4, a cover image and the post text.

Questions, drafts, chat and shot plans need an AI key on the server (below). Without one, the app still takes a script and your footage to a finished MP4.

## Run it

You need Node 22 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Nothing needs configuring.

To try it on a phone, use an `https` address. Browsers only allow the camera and video export on secure pages, so `http://192.168…` will not work.

## Turn on AI

Copy `.env.example` to `.env.local` and add an [OpenRouter](https://openrouter.ai/keys) key. One key covers writing (Claude), looking facts up on the web, stock voices (ElevenLabs) and pictures (FLUX). A reel costs roughly 10 to 30 cents, depending on how much you chat. Without a key those buttons are hidden and everything else works.

You pay for what visitors generate, so:

- **Set a credit limit on the key itself.** It is the only hard ceiling on spending.
- The app also limits each visitor per hour and everyone per day in approximate cents (`AI_CENTS_*`).
- On serverless hosting, add Upstash Redis so those limits are shared between instances. Without it each instance counts separately.
- Per-visitor limits rely on your host setting the client IP header. Vercel and most proxies do; a bare `next start` on the internet does not.

### Copying your own voice

Add an [ElevenLabs](https://elevenlabs.io/app/settings/api-keys) key as `ELEVENLABS_API_KEY`, on a plan that includes instant voice cloning, and people can have unsaid lines read in their own voice. Without it the option is hidden.

- They read aloud a consent sentence and five fresh words. The server checks that one person read that text, and little else, before copying anything.
- ElevenLabs bills you by the letter. Set a credit limit on the key as well; `AI_CENTS_PER_DAY` counts an estimate.
- The copy is kept in your ElevenLabs account, and only the device that made it can use or delete it.
- An account holds a limited number of voices. When it is full, the oldest copy made here is deleted to make room; other voices are never touched. Its owner is asked to record again.

## Host it

Any host that runs Next.js works, including serverless. The server only serves the page and `/api/ai`. Footage and pictures never reach it. Ideas, answers, chat and script lines do when AI is used, and go on to OpenRouter. A voice recording is sent only to copy a voice, and goes on to ElevenLabs.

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
| `src/core/angles.ts` | The camera angles a shot can ask for. |
| `src/state/maker.ts` | Everything AI does to a reel: questions, script, plan, voices, pictures. |
| `src/app/api/ai/route.ts` | The AI endpoint. Checks origin, input and limits. |
| `src/app/api/voice/route.ts` | Copies and deletes a person's own voice. |
| `src/server/` | Prompts, limits and the calls to OpenRouter and ElevenLabs. |

AI never writes code that runs. It fills in a small schema (`Graphic` in `src/core/types.ts`), which is checked and then drawn by the app.

Matching captions to a recorded voice downloads a speech model of about 80 MB from Hugging Face, plus its runtime from jsDelivr, the first time. It starts by itself on computers and asks on phones. If the download fails, estimated timing stays.

### What the AI knows about reels

`CRAFT` and `OPENING` in `src/server/prompts.ts` guide the script, the openings to choose from and the shot list. They rest on:

- **Subject in 3 seconds, hook within 6.** [TikTok's creative guide](https://ads.tiktok.com/help/article/creative-best-practices?lang=en) says so, and its [Creative Codes](https://ads.tiktok.com/business/library/Creative_Codes_ENG.pdf) report 90% of ad recall landing within 6 seconds. That is about ads, and the studies are from 2020 to 2022.
- **Worth watching through and worth sending on.** Instagram's head named [watch time, likes and sends](https://www.socialmediatoday.com/news/instagram-shares-algorithm-insights-for-2025/738034/) as the signals that matter most, with sends counting slightly more for reaching strangers.
- **30 to 45 seconds is a choice, not a law.** In [9.8 million brand Reels](https://www.socialinsider.io/blog/instagram-reels-length/), 45 to 60 seconds did best, which is a correlation. A shorter reel is quicker to make, and people can ask for more.
- **Ways to open** are adapted from the [hook-writer](https://github.com/social-media-skills/skills) and [reels-scripting](https://github.com/charlie947/social-media-skills) skills (both MIT).

Claims that circulate without a source, such as sends counting 3 to 5 times a like, are left out.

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
