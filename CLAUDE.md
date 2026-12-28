# CLAUDE.md

@AGENTS.md

ReelStudio helps a person make a reel in minutes, with them in it: questions and requests for their own screenshots, a script drafted and improved together, a shot list with camera angles, then an automatic edit of their footage, their pictures, animation written for each line, captions and music, rendered in the browser. English, Hindi and Hinglish, on camera or without. It makes people faster; it is not a box that makes reels for them. AI voices and pictures only fill what the person chose not to do. Never cut the AI features to simplify. Read README.md for the map of the code and the commands.

## Rules that keep it working

- No key, account or service may be required to get from Write to a downloaded MP4. The e2e suite runs with none.
- Anything visible in the reel is drawn in `src/core/draw.ts`, never only in the preview.
- Segments are whole frames at 30 fps and 1600 audio samples per frame. Do not introduce fractional lengths.
- `Word` times are seconds in the source clip, not in the reel.
- Throw `UserError` for anything the person can act on; its message is shown as is.
- Nothing is planned or made before the script is approved; a line changed afterwards needs approving again (`planned` on `Shot`). Never replace what the person filmed, said or added.
- After approval the person chooses once per reel (`src/ui/setup.tsx`, kept in `Project.setup`): layout, animation style, character, sound. What they chose beats what the plan says (`fitRecipe` in `src/core/setup.ts`). "Choose for me" must always be there.
- What a writing agent knows is in `skills/<agent>/`, not in TypeScript. A script is made in order: outline (five beats) → hook → writer → editor, who gets `faultsOf`. Each agent sees its own folder and what the one before handed over. The outline and the hook are the person's to change; a hook they picked is used word for word. If the editor fails, the draft stands. `skills/` must ship with every build (`next.config.ts`, `desktop/build.mjs`).
- The way back to the idea, the answers, the outline, the hook and the language is always on screen in Write.
- The chat is in every step. In Write it changes the script; in Film, Cut and Finish it goes through `changed` in `src/state/direct.ts`, which only makes changes listed in `src/core/ai-contract.ts`. It never touches footage, and every change can be undone (`src/state/undo.ts`).
- How a reel begins is in `src/core/hooks.ts`: said, heard, seen. The opening somebody picked (`Shot.opening`) belongs to its line; ask `openingOf`. The plan may add a sound to it, never change its picture. Lines in `src/server/openings.ts` are other people's: each has its link, and none may end up in a script.
- Coaching ends: past `MAX_TAKES` a usable take is kept, and one take is never scored twice (`Shot.coached`).
- `src/core/framing.ts` repeats how `src/core/draw.ts` crops a take for each layout. Change them together.
- A phone's takes go device to device (`src/core/pair.ts`); the server only holds the offer and one answer. The code stays in the address after `#`.
- The profile (`src/core/profile.ts`) stays in the browser and goes only into writing requests.
- A fact the AI added carries its source. Links come only from pages the server really found, never from the model's text.
- A voice is copied only after the server heard the consent and that day's words. Only signed voice ids are ever used.
- Never show canned text as AI output.
- The app talks English. The chosen language is the language of the video: its lines, on-screen words, cover and post text. Questions, replies, directions and reviews stay in English (`inLanguage` in `src/server/prompts.ts`).
- Animations (`Shot.art`) are code a model wrote, steered by strangers, so treat it as hostile: it runs only in `public/stage.js`, in a worker inside the sandboxed frame of `src/core/stage.ts` with no origin and no network. Never on the server, never in the page, never with `allow-same-origin`. The e2e test "written code cannot reach…" must keep passing. `Graphic` data is what is drawn when there is no AI.
- What `public/stage.js` offers a scene and what `src/server/scene-prompt.ts` tells the model must match. Scenes that exist in people's reels keep calling the old names.
- Where an animation goes is `Shot.layout`; ask `placeOf` in `src/core/timeline.ts`. Captions, Instagram's buttons and the person each have their place in `src/core/safe.ts`; the prompt and the drawing both read it.
- An editing style is one entry in `src/server/styles.ts` (`plan`, `scene`, a finished `example`) plus a sample and a name in `src/ui`. `styleOf` in `src/core/setup.ts` says which one a reel is in. `e2e/styles.spec.ts` draws every example; an example must also work when no photograph is found. Ways to tell a story are in `src/core/formats.ts`.
- Photographs come only from `src/core/commons.ts`: public domain, CC0 or CC BY, never SA, NC or ND. A CC BY one keeps its `credit`, and whatever copies or posts the text uses `wholePost`, not `postText`. A real person is shown only when the line names them, as they are.
- A headline on screen is the title of one of the line's `sources`, drawn by `receipt()`. Never let a scene type its own.
- `src/state/workshop.tsx` makes scenes in the background, and each one costs money: never start one twice for the same `order`, and keep failures so they are not retried by themselves.
- Sound effects are composed (`synth.ts`) or public domain or CC0 recordings listed with their source in `public/sounds/README.md`. They ship with the app and are never searched for while a reel is made: Openverse allows 10 anonymous searches a day.
- Music in the file is composed on the device, composed by AI, or the person's own. A song from Instagram is only ever named (`Music.song`) and added by Instagram.
- What Meta gives us to act for a person stays in the sealed HTTP-only cookie of `src/server/instagram.ts`. Never log it or send it to the browser's scripts.
- A drawn frame depends only on the segment and the frame number, so preview, seek and export agree.
- Every file a reel uses, in a shot or in `Brief.assets`, goes through `mediaOf` in `src/core/project.ts`, or saving deletes it.
- `/api/ai` is open to strangers: every task needs a cost in `CENTS`, and pictures are drawn only from prompts the server signed.
- A person's own Claude or ChatGPT plan (`src/server/own-plan.ts`) is used only by `npm run local` and the Mac app, for requests from that same computer, never on a hosted server. The official programs are run without tools (web search for facts aside), without our keys, in an empty folder.
- The Mac app (`desktop/`) keeps reels under `http://localhost:47031`; changing that address loses them. Its build must never contain an `.env` file or a key, and a saved key never goes back to the page.
- Reference a clip from a shot before awaiting, or `forgetUnused` in `src/state/studio.tsx` drops it.
- Design for a 390px phone first, then check desktop. White page, near-black text; yellow only for the main button, the current step and the win screens. One main action per screen, at the bottom. Other actions are visible, each an icon with its name (`Tools` in `src/ui/kit.tsx`), next to what they act on; never behind "More". A sheet is for choosing among options after an action was tapped. Progress feels like closing rings: `src/ui/ring.tsx` and real numbers. No mascots, faces, stickers, cartoon icons or confetti.
- A step closes its arc once per reel, and only when it is complete (`complete` in `src/ui/rewards.tsx`): a line written, every shot filled, every shot watched. People may move on without it. A finished file closes all four.
- Footage and project are saved together by `saveReel` in `src/core/db.ts`; old footage goes only when the new save lands. A tab that is behind another tab never overwrites it: its version becomes a separate reel.
- Anything that opens over a step uses `useBackGuard` (`src/ui/kit.tsx`), so the browser's Back closes it first.
- npm is the package manager. Before finishing: `npm run lint && npm run typecheck && npm test && npm run test:e2e`.
