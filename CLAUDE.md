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
- Reference a clip from a shot before awaiting, or `forgetUnused` in `src/state/studio.tsx` removes it.
- npm is the package manager. Before finishing: `npm run lint && npm run typecheck && npm test && npm run test:e2e`.
