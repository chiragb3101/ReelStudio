# ReelStudio

Make a reel in minutes, with yourself in it. ReelStudio asks the right questions, drafts the script with you, tells you what to film and from which angle, looks at your takes, and puts them together with your screenshots, animation written for every line, captions and music. In English, Hindi or Hinglish, with you on camera or without. The reel is edited and exported in the browser, with no account.

1. **Write.** Say what the reel is about, in which language, and whether you want to be in it. It asks a few questions, and for things worth showing, such as a screenshot of your app. Then four agents take turns, and you decide between them: an outline of the story (hook, trigger, outcome, result, call to action), five openings to pick from, the script for 45 to 60 seconds, and an editor's pass over it. The source of every fact it added is linked. The idea, your answers, the outline, the hook and the language stay one tap away, and the script can be rewritten from any of them. Once you approve it, you choose how the reel shares the screen with you, how it moves, a character if it has one, and how it sounds. Nothing is planned or made before that. Or write your own lines.
2. **Film.** Every approved line becomes a shot: you on camera with an angle and a framing guide, something of yours on screen, or an animation. Record or upload, paste a screenshot with Cmd+V or Ctrl+V where one is asked for, see what to fix before you record and get a score after, and say the lines that go over pictures. Animations are made while you film. Whatever you skip can be filled in for you.
3. **Cut.** The reel is already assembled, captioned and scored. Animation plays around you, below, above or behind you, or full screen. Change it by asking, change words, music, voice, trims, order and style, or have an editor's eye go over the whole cut.
4. **Finish.** Download a 1080×1920 MP4, a cover image and the post text, or post to Instagram where that is set up.

A chat goes along through all four steps. It answers, makes the change you ask for, and every change can be undone. On a wide screen it stays open beside the reel.

Questions, drafts, chat and shot plans need an AI key on the server (below). Without one, the app still takes a script and your footage to a finished MP4.

## Run it

You need Node 22 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Nothing needs configuring.

To try it on a phone, use an `https` address. Browsers only allow the camera and video export on secure pages, so `http://192.168…` will not work.

## Use your own Claude or ChatGPT plan

Writing a reel by API costs real money, and most of it is the animation. If you already pay for Claude or ChatGPT, run ReelStudio on your computer and it writes on that plan instead:

```bash
npm run local
```

It opens http://localhost:3131. You need [Claude Code](https://code.claude.com/docs/en/setup) or [Codex](https://learn.chatgpt.com/codex) installed and signed in; My reels, Your own AI plan shows both, and can start the sign-in.

- Questions, scripts with sources, shot plans, animation, chat and reviews run on the plan. They count towards its limits, and nothing is billed per reel. When a limit is reached, the app says until when.
- Voices need `ELEVENLABS_API_KEY`. Pictures and composed music need `OPENROUTER_API_KEY`. Without them you read the lines yourself, and music is composed on the device. Put keys in `.env.local`.
- ReelStudio runs the official programs and never sees your sign-in. They get no tools except web search, none of the keys above, and an empty folder that is deleted afterwards.
- It listens only on this computer, so a phone cannot open it. Film on the phone and upload the clips, or connect the phone through a hosted copy (below). Reels made on a hosted copy stay in that browser.
- **It is for you alone.** Anthropic [does not allow](https://code.claude.com/docs/en/legal-and-compliance) an app to route other people's requests through a plan, so a hosted copy never uses one and needs the keys below.
- Models, with `npm run local`: `CLAUDE_PLAN_MODEL`, `CLAUDE_PLAN_SCENE_MODEL` and `CHATGPT_PLAN_MODEL`.

### As a Mac app

The same thing in a window of its own, with no terminal or Node needed:

```bash
npm run desktop
```

This writes `ReelStudio-<version>-arm64.dmg` (Apple silicon) and `-x64.dmg` (Intel) to `build/desktop`. Keys for ElevenLabs and OpenRouter are added inside the app, under My reels, Your own AI plan. They are encrypted, with the secret in the macOS keychain. Nobody's keys are built into the app: the build ships only the server, and stops if it finds an `.env` file.

- It is **not signed with an Apple Developer certificate**, so macOS blocks a downloaded copy the first time. Open it once, then allow it in System Settings, Privacy & Security, Open Anyway.
- It does not update itself. A new version replaces the old app, and reels stay.
- Before offering it to the public, ask Anthropic whether an app you distribute may run Claude Code for its users. Their terms do not say.

## Turn on AI for a hosted copy

Copy `.env.example` to `.env.local` and add an [OpenRouter](https://openrouter.ai/keys) key. One key covers writing and animation (Claude), looking facts up on the web, stock voices (ElevenLabs, unless you add your own account below), pictures (FLUX) and composed music (Lyria). Animation is the largest part: the app counts roughly 50 to 100 cents for a reel, more when you ask for many changes. Without a key those buttons are hidden and everything else works.

You pay for what visitors generate, so:

- **Set a credit limit on the key itself.** It is the only hard ceiling on spending.
- The app also limits each visitor per hour and everyone per day in approximate cents (`AI_CENTS_*`).
- On serverless hosting, add Upstash Redis so those limits are shared between instances. Without it each instance counts separately.
- Per-visitor limits rely on your host setting the client IP header. Vercel and most proxies do; a bare `next start` on the internet does not.

- Keep some credit in the account. OpenRouter holds back the most each running request could cost, so a nearly empty account refuses animations that would have been affordable.

### ElevenLabs

Add an [ElevenLabs](https://elevenlabs.io/app/settings/api-keys) key as `ELEVENLABS_API_KEY`. Stock voices are then read on that account, and fall back to OpenRouter when its letters for the month are used up. On a plan that includes instant voice cloning, people can also have unsaid lines read in their own voice. Without the key that option is hidden.

- They read aloud a consent sentence and five fresh words. The server checks that one person read that text, and little else, before copying anything.
- ElevenLabs bills you by the letter. Set a credit limit on the key as well; `AI_CENTS_PER_DAY` counts an estimate.
- The copy is kept in your ElevenLabs account, and only the device that made it can use or delete it.
- An account holds a limited number of voices. When it is full, the oldest copy made here is deleted to make room; other voices are never touched. Its owner is asked to record again.

### Posting to Instagram

Off until you make a Meta app. It has **not been tried against Meta yet**, only against stand-ins for its answers.

1. Create a [Meta app](https://developers.facebook.com/apps) with Facebook Login and the Instagram Graph API.
2. Add `<your site>/api/instagram/connect` as a valid OAuth redirect URI.
3. Set `INSTAGRAM_APP_ID` and `INSTAGRAM_APP_SECRET`.

Until Meta has reviewed the app, only people with a role in it can connect. Everyone needs a business or creator account linked to a Facebook Page. A person can then pick a song that is trending on Instagram; it is added by Instagram when posting, never put in the file. The sign-in is kept in a sealed cookie on their device. Instagram's API has no scheduling, and the app does not offer it.

### Film with a phone

On a computer, Film offers **Film with your phone**: the phone scans a code and becomes the camera, the computer becomes the prompter with a record button, and each take lands in its shot. Takes go straight from the phone to the computer over WebRTC. The server only passes on how the two find each other, and forgets it after 10 minutes.

- On serverless hosting it needs Upstash Redis, since the phone and the computer may reach different instances. Without it the app says so.
- Both devices ask a public STUN server (Google's) for their address. `PAIR_ICE_SERVERS` replaces it, and can add a TURN server. Without TURN, some networks do not let two devices meet; the same Wi-Fi usually does.
- `npm run local` and the Mac app cannot be reached by a phone. With `npm run local`, set `REELSTUDIO_PHONE_URL` to a hosted copy of this version, and the two meet there. The Mac app has no setting for it yet. The AI still runs on your plan, on your computer.
- It has been tested between two pages of one browser, **not yet with a real phone**.

## Host it

Any host that runs Next.js works, including serverless. The server only serves the page and its `/api` routes. Footage is edited on the device. When AI is used, ideas, answers, chat, script lines and words heard in a take go through the server to OpenRouter. So do small still frames: of an animation when it is checked, with a grey figure for you but with your own screenshot if the shot has one; of a take when you ask how it was; and of the whole reel when you ask for a review. What you put in your profile stays in the browser and goes along only when something is written for you. The finished video passes through only when you post it to Instagram. For styles that show photographs, the browser itself asks Wikipedia and Wikimedia Commons for them, by the name of the thing, such as "steel mill". A voice recording is sent only to copy a voice, and goes on to ElevenLabs.

## How it works

| Path | What it does |
| --- | --- |
| `src/core/draw.ts` | Paints one frame. Preview and export both use it, so they match. |
| `public/stage.js` | The locked room animation code runs in, and the drawing kit it is given. |
| `src/core/stage.ts`, `art.ts` | Open that room, and hand out frames of a scene for preview and export. |
| `src/state/workshop.tsx` | Has scenes written in the background, looks at the frames, and has mistakes repaired. |
| `src/core/graphics.ts` | Simple graphics from plain data, for when there is no AI. |
| `src/core/cutout.ts` | Cuts the person out, on the device, so a scene can play behind them. |
| `src/core/synth.ts`, `sound.ts` | Compose background music and effects on the device, and mix them under the voice. |
| `src/core/effects.ts`, `public/sounds/` | Nine recordings of real things, such as a till and a keyboard, all public domain or CC0. |
| `src/core/hindi.ts` | Matches Hindi, Hinglish and Urdu spellings of what was said. |
| `src/core/export.ts` | Decodes clips, draws, encodes H.264 and AAC with [Mediabunny](https://mediabunny.dev), then reopens the file to check it. |
| `src/core/player.ts` | Plays the edit on a canvas, driven by the audio clock. |
| `src/core/listen.ts` | Times captions. Estimates at once from the script, then listens with Whisper on the device. |
| `src/core/captions.ts` | Lines up what was said with what was written. |
| `src/core/one-take.ts` | Cuts one long take into shots. |
| `src/core/db.ts` | Saves projects and footage in IndexedDB. |
| `src/state/studio.tsx` | The state every screen uses. |
| `src/core/angles.ts` | The camera angles a shot can ask for. |
| `src/core/framing.ts` | What part of a take is seen, and what to change before recording. On the device. |
| `src/core/setup.ts` | What was chosen about layout, style, character and sound, and how it steers the plan. |
| `src/core/pair.ts`, `src/server/pairs.ts`, `src/ui/phone.tsx` | A phone as the camera. |
| `src/core/profile.ts`, `launch.ts` | What the person said about themselves, and the prompt for the agent that built their app. |
| `src/core/hooks.ts`, `src/server/openings.ts` | How a reel begins: said, heard and seen, and real first lines with their links. |
| `skills/` | What each writing agent knows, one folder per agent, in plain Markdown. Start with [its README](skills/README.md). |
| `src/server/skills.ts`, `craft.ts` | Read those folders, fill them in, and measure a script before the editor gets it. |
| `src/state/direct.ts`, `undo.ts`, `src/ui/chat.tsx` | The chat in every step: which changes it may make, and how they are taken back. |
| `src/core/formats.ts` | The 13 ways to tell a story, for the writer and for the person who asks for another. |
| `src/server/styles.ts` | The 10 editing styles: how to plan a reel in it, how to draw it, and one finished scene to learn from. |
| `src/core/commons.ts`, `photos.ts`, `isolate.ts` | Find photographs that may be used, free them from a plain background, and keep the ones a scene shows. |
| `src/state/maker.ts` | Everything AI does to a reel: questions, script, plan, voices, pictures. |
| `src/app/api/ai/route.ts` | The AI endpoint. Checks origin, input and limits. |
| `src/app/api/voice/route.ts` | Copies and deletes a person's own voice. |
| `src/app/api/instagram/` | Connects an account, finds songs and posts. |
| `src/server/own-plan.ts`, `scripts/local.mjs` | Write on your own Claude or ChatGPT plan, on your own computer only. |
| `desktop/` | The Mac app: a window, the server beside it, and saved keys. |
| `src/server/` | Prompts, limits and the calls to OpenRouter, ElevenLabs and Instagram. |

### Animation is code, and it is locked in

Every animation is a small program written by Claude for that one line, timed to its words. Since anybody's idea ends up steering that code, it is treated as hostile. It never runs on the server or in the page: it runs in a worker inside a sandboxed frame that has no origin, so no cookies, storage or access to the app, and whose policy forbids every connection. All it can do is draw. One that takes too long is stopped. `e2e/idea.spec.ts` tries to break out.

Matching captions to a recorded voice downloads a speech model of about 80 MB from Hugging Face, plus its runtime from jsDelivr, the first time. It starts by itself on computers and asks on phones. If the download fails, estimated timing stays.

### What the AI knows about reels

`src/server/craft.ts` guides the script and the openings and endings to choose from. A first draft is written with several ways to open and end; a second pass then edits it, told what was measured in it: worn-out phrases, lines too long to say, fragments in a row. The advice rests on:

- **Subject in 3 seconds, hook within 6.** [TikTok's creative guide](https://ads.tiktok.com/help/article/creative-best-practices?lang=en) says so, and its [Creative Codes](https://ads.tiktok.com/business/library/Creative_Codes_ENG.pdf) report 90% of ad recall landing within 6 seconds. That is about ads, and the studies are from 2020 to 2022.
- **Worth watching through and worth sending on.** Instagram's head named [watch time, likes and sends](https://www.socialmediatoday.com/news/instagram-shares-algorithm-insights-for-2025/738034/) as the signals that matter most, with sends counting slightly more for reaching strangers.
- **30 to 45 seconds is a choice, not a law.** In [9.8 million brand Reels](https://www.socialinsider.io/blog/instagram-reels-length/), 45 to 60 seconds did best, which is a correlation. A shorter reel is quicker to make, and people can ask for more.
- **How it begins** is one choice of three things that agree: what is said (20 ways), heard (7) and seen first (21), in `src/core/hooks.ts`. People pick a line together with its first picture; the plan, the filming and the animation keep to it.
- **A wording is not a trick.** In the [on-screen hooks of 46,605 TikToks](https://huggingface.co/datasets/benxh/tiktok-hooks-finetune) we ranked each English one among the videos of its own account (35,528 videos, 623 accounts, to January 2025). A number in it, a question, "POV", "stop", "you", long or short: none moved the average place by more than 2 in 100 with any certainty. So the writer is told to choose by the material. The accounts are apps selling themselves, and it says nothing about pictures. The set is not in this repository, since where it was first collected is unclear.
- **Real first lines.** `src/server/openings.ts` holds 38 picked by hand from the 358 in [viral-hooks-skill](https://github.com/kumard3/viral-hooks-skill) (MIT), each with its link. In that set, 81% of the 228 that were spoken have their first word within half a second, which is what a first take is held to.
- **The first pictures** come from open skills and editors' advice, not from a measurement: we found no public set that says what the first frame showed and how the video did.
- **What each part adds.** Seen, heard and read should each say something new, a claim is backed early, and a second question opens halfway: from [ThisathKR's masterclass on hooks](https://x.com/ThisathKR/status/2136830969021608295), in our own words. That is a practitioner's opinion, not a measurement.
- **Ways to open** were first adapted from the [hook-writer](https://github.com/social-media-skills/skills) and [reels-scripting](https://github.com/charlie947/social-media-skills) skills (both MIT).

Claims that circulate without a source, such as sends counting 3 to 5 times a like, are left out. How to end, and what holds in the middle, is editors' practice and not measured.

### How it is edited

Ten styles, each a skill of its own in `src/server/styles.ts`: News, Photo story, Collage, Archive, Poster, Big type, Screens, Paper, Sketch and Character. All work with you on camera or without. The rules of the cut they share, such as a picture for every noun and no even beat, stand above them.

- **Photographs** come from the Wikipedia article about the thing, then from a search on Wikimedia Commons. Only public domain, CC0 and CC BY are used. CC BY needs the maker named, so those credits go under your post text by themselves. Company logos, app screens and very recent events are mostly not there: add a screenshot of your own for those.
- **Headlines** on screen are the real titles of the pages a line takes its facts from, with the site's name. A scene is told never to make one up.
- **What the styles were learned from:** the first 20 to 26 seconds of four reels, looked at as still frames without sound ([Varun Mayya](https://www.youtube.com/shorts/EulzqBfNrvg), [again](https://www.youtube.com/shorts/SBOarpDAc9s), [Aevy TV](https://www.youtube.com/shorts/GwKusq0XdzY), [100x Engineers](https://www.youtube.com/shorts/2rxlBUlZDCc)), and the ideas, not the code, of these open skills: [vertical-video-editing-skills](https://github.com/nopefallacy/vertical-video-editing-skills), [talking-head-editor](https://github.com/jihatasika-cmd/talking-head-editor), [reels-India](https://github.com/GallivantGujju/reels-India-), [ghost-editor](https://github.com/kurbaitaev/ghost-editor), [herk-edit-kit](https://github.com/nateherkai/herk-edit-kit) (all MIT) and [motionmaxxing](https://github.com/Tejashmakwana/motionmaxxing) (Apache 2.0). That is craft by imitation. None of it has been measured on viewers.

### Limits

- Reels up to 3 minutes; clips up to 15 minutes and 2 GB.
- Export needs a browser with WebCodecs and an H.264 encoder: current Chrome, Edge and Safari.
- iPhone HEVC clips open in Safari, and in Chrome where the device can decode them. Elsewhere the app explains how to convert.
- Work is stored in one browser on one device. Clearing site data deletes it.

## Test

```bash
npm run lint
npm run typecheck
npm test              # captions, timeline, framing, pairing, AI endpoint and limits
npm run test:e2e      # the full journey, desktop and phone, checking the MP4
```

The end-to-end tests need Google Chrome and `ffmpeg`.
