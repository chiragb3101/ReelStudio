# CLAUDE.md

@AGENTS.md

ReelStudio turns a script into a captioned vertical MP4, in the browser. Read README.md for the map of the code and the commands.

## Rules that keep it working

- No key, account or service may be required to get from Write to a downloaded MP4. The e2e suite runs with none.
- Anything visible in the reel is drawn in `src/core/draw.ts`, never only in the preview.
- Segments are whole frames at 30 fps and 1600 audio samples per frame. Do not introduce fractional lengths.
- `Word` times are seconds in the source clip, not in the reel.
- Throw `UserError` for anything the person can act on; its message is shown as is.
- Never show canned text as AI output, and never run model output as code.
- Reference a clip from a shot before awaiting, or `forgetUnused` in `src/state/studio.tsx` drops it.
- Design for a 390px phone first, then check desktop. Yellow, white and near-black; soft shapes, no hard boxes. Progress feels like closing rings: the four-arc ring in `src/ui/ring.tsx` and real numbers. No mascots, faces, stickers, cartoon icons or confetti.
- A step closes its arc once per reel, and only when it is complete (`complete` in `src/ui/rewards.tsx`): a line written, every shot filled, every shot watched. People may move on without it. A finished file closes all four.
- Footage and project are saved together by `saveReel` in `src/core/db.ts`; old footage goes only when the new save lands. A tab that is behind another tab never overwrites it: its version becomes a separate reel.
- Anything that opens over a step uses `useBackGuard` (`src/ui/kit.tsx`), so the browser's Back closes it first.
- npm is the package manager. Before finishing: `npm run lint && npm run typecheck && npm test && npm run test:e2e`.
