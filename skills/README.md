# Skills

What each writing agent knows, in plain Markdown. Change a file, restart the app, and the next reel is written by it.

| Folder | Agent | Gets | Gives |
| --- | --- | --- | --- |
| `outline/` | Outline | The idea, the answers | Five beats: hook, trigger, outcome, result, action. Says which detail only the person has. |
| `hook/` | Hook | The approved outline | Five first lines, each with its first picture |
| `writer/` | Writer | The outline, the chosen hook, facts that were looked up | The script, one line per shot. `ways.md` are the shapes, `ending.md` the last line, `launch.md` for announcing something. |
| `editor/` | Editor | The script, and what was measured in it | The script that is shown. `hindi.md` comes on top for Hindi and Hinglish. |
| `director/` | Director | The chat in Film, Cut and Finish | An answer, and the changes to make |
| `languages/` | | | How Hindi and Hinglish are spoken, for whoever writes lines |

Every agent sees only its own folder and what the one before it handed over. The person can change what is handed over: that is why the outline and the hook are screens of their own.

- The header between `---` is for people. The model gets what follows it.
- `{{name}}` is filled in by `src/server/craft.ts`. An unknown one stops the server.
- What a model has to return is fixed in `src/core/ai-contract.ts`; describing another format here has no effect.
- How scenes are drawn is in `src/server/scene-prompt.ts` and `src/server/styles.ts`, because it must match the drawing code.
