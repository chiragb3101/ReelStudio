/** What a person gives the coding agent that built their app, so that it briefs us. */
export const AGENT_PROMPT = `I am making a short vertical video (about 30 seconds) to announce what we built in this project. Write the brief for it. You know this code; the person writing the script does not.

Read the README, the docs, the recent commits and the main screens first. Then answer in plain text, under 3,000 characters in total, with exactly these parts:

1. What it is: one sentence a stranger understands, without jargon.
2. Who it is for, and what they do today without it.
3. What is new in this release: at most three things, each as something a user can now do.
4. The one moment to show: the single most convincing thing it does, step by step, from the first tap to the result.
5. What is different about it, in words a user would use.
6. Real numbers, only if they are in this repository or I gave them to you. Say where each one comes from. If there are none, write "none".
7. What it cannot do yet.
8. Where people get it: the exact name and address, if the project has one.
9. Screens to capture: up to four, each with the route or steps to get there and the state it should be in, using made-up example data.

Rules: do not invent users, results, quotes or numbers. Leave out keys, passwords, internal addresses, customer names and anything that is not public. If you are unsure about something, say so in brackets. Give only the brief.`;
