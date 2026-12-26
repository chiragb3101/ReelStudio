# CLAUDE.md

@AGENTS.md

ReelStudio turns one idea into a finished vertical MP4: AI script, voice, pictures, motion graphics and edit, rendered in the browser. Making it from an idea alone is the point of the product; never cut the AI features to simplify. Read README.md for the map of the code and the commands.

## Rules that keep it working

- No key, account or service may be required to get from Write to a downloaded MP4. The e2e suite runs with none.
- Anything visible in the reel is drawn in `src/core/draw.ts`, never only in the preview.
- Segments are whole frames at 30 fps and 1600 audio samples per frame. Do not introduce fractional lengths.
- `Word` times are seconds in the source clip, not in the reel.
- Throw `UserError` for anything the person can act on; its message is shown as is.
- Never show canned text as AI output, and never run model output as code. Motion graphics are `Graphic` data, animated by `src/core/graphics.ts`.
- A drawn frame depends only on the segment and the frame number, so preview, seek and export agree.
- Every file a shot uses goes through `mediaOf` in `src/core/project.ts`, or saving deletes it.
- `/api/ai` is open to strangers: every task needs a cost in `CENTS`, and pictures are drawn only from prompts the server signed.
- Reference a clip from a shot before awaiting, or `forgetUnused` in `src/state/studio.tsx` drops it.
- Design for a 390px phone first, then check desktop. White page, near-black text; yellow only for the main button, the current step and the win screens. One main action per screen, at the bottom; anything secondary goes in a sheet (`Dialog` with `Row`s in `src/ui/kit.tsx`). Adding something to a screen means taking something off it. Progress feels like closing rings: `src/ui/ring.tsx` and real numbers. No mascots, faces, stickers, cartoon icons or confetti.
- A step closes its arc once per reel, and only when it is complete (`complete` in `src/ui/rewards.tsx`): a line written, every shot filled, every shot watched. People may move on without it. A finished file closes all four.
- Footage and project are saved together by `saveReel` in `src/core/db.ts`; old footage goes only when the new save lands. A tab that is behind another tab never overwrites it: its version becomes a separate reel.
- Anything that opens over a step uses `useBackGuard` (`src/ui/kit.tsx`), so the browser's Back closes it first.
- npm is the package manager. Before finishing: `npm run lint && npm run typecheck && npm test && npm run test:e2e`.
