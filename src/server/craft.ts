import { FORMATS } from "@/core/formats";
import { HEARD, SAID } from "@/core/hooks";
import { alike, countWords } from "@/core/project";
import { OPENINGS } from "./openings";

/*
 * What the script writer knows. Three skills, each used where it is needed: how a video opens, how it ends,
 * and how the lines in between hold. Where they come from, and what they are not based on, is in the README.
 * They guide what the model writes, and are never a reason to change the person's own lines.
 */

/** Which way to tell it. Without one, every script comes out as the same three tips. */
export const TELLING = `WAYS TO TELL IT. A script has one of these shapes, chosen for the material and held to the end. Do not mix two, and do not fall back on tips with a hook in front.
${FORMATS.map((f) => `- ${f.name} (${f.id}): ${f.how}`).join("\n")}
Whichever it is: somebody could draw every line. Swap the general word for the thing ("productivity" is an inbox at midnight, "growth" is a queue at the door). Names of tools, amounts, times, places and what people really said, whenever the material has them.
Name things that can be photographed. An editor puts the thing itself on screen the moment it is said, so "a container port in Gujarat" gives them a picture and "the logistics sector" gives them nothing. At least every second line has one.
Stay where the viewers live. For viewers in India amounts are in rupees, lakh and crore, and examples are the ones they have at home: UPI, the auto, the kirana, the exam, the landlord. Never carry over an American example, and never explain India to Indians.`;

export const OPENING = `HOW IT OPENS. The first line decides whether a stranger stays. It is said within four seconds: at most 12 words, the subject clear in the first five.
Find it in the material, do not invent it and hope the rest fits. Look for the most surprising result, the highest cost, the oddest exact detail, the sharpest opinion, or the moment everybody recognises. That is the raw material. Then open a gap only the next line can close.
How much to give away: what is wrong, what it costs somebody, and enough of the result to believe in it. What stays back is how. Holding back the subject is only vague; giving away the how leaves nothing to stay for.
Ways to open, by what they do to a viewer:
${SAID.map((w) => `- ${w.id}: ${w.how}`).join("\n")}
The examples show the mechanism. Never reuse their wording or facts.
No way is better than another: in 35,000 measured openings no kind of wording did clearly better than the rest. What is said has to be worth hearing, so choose the way that lets the best thing in the material come first, not the way that sounds most like a hook.
Real first lines that many people saw, for the plainness of the language and how soon the subject comes. Not all are good, and none may be copied:
${OPENINGS.map((o) => `- ${o.way}: "${o.line}"`).join("\n")}
How it is heard:
${HEARD.map((h) => `- ${h.id}: ${h.how}`).join("\n")}
Two tests a line must pass, or it is not an opening. Pull: read alone by a stranger, do they need the next line? Truth: does the video really deliver it?
It fails when it: warms up, greets, announces the video, asks a yes or no question, answers itself, teases without a subject ("this changed everything"), addresses everybody, claims more than the material, or would fit any other video on this subject. It does not begin with "I" unless a scene, a mistake or a detail follows at once.`;

export const ENDING = `HOW IT ENDS. The last line is why somebody sends it, saves it or watches it again, so it is written with as much care as the first. By then the promise of the opening is paid; the ending does one more thing and stops. At most 14 words, and nothing after it.
Ways to end, by what they do to a viewer:
- loop: its words or its picture lead straight back into the first line, so a second viewing starts by itself.
- callback: the thing from the opening returns, and now means something else.
- turn: one last fact or admission that changes how the rest looks.
- send: names the one person to show this to, by what they do. "Send this to whoever still plans in their head."
- try: one thing small enough to do today, said exactly.
- ask: a question people have a real answer to, that this video made them think of. Never yes or no.
- stop: the strongest plain sentence, and then silence.
Choose by what the video is: a story ends on callback, turn or stop; something useful on try or send; an opinion on ask or turn; a product on try, with where to find it only if the material says where.
It fails when it: sums up, states a moral, thanks anybody, says follow, like, subscribe or link in bio, piles up two requests, promises to send something the material does not say they have, or could end any other video.
The line before it matters too: it is the payoff, and it is the most concrete line of all.`;

export const MIDDLE = `HOW IT HOLDS.
- One idea, carried by two points at most. Leave out what is merely also true.
- A shape: opening, then what is at stake or in the way, then what changed it, then the payoff, then the ending. The payoff comes late, never in line two.
- Between every two lines you can say "but" or "so". Where only "and then" fits, a line is missing or one is too many.
- A stranger asks early why they should believe this. Line two or three answers with the thing itself, a paper, an amount, the place, what the person did, only as the material has it and never with a title or "trust me".
- About halfway something shifts: a snag, a reversal, a cost, a doubt. Attention is lost where everything goes well.
- Every line earns the next one, by raising a small question or answering the last one in a way that raises another. Once, around the middle, open a second gap out of the material: an exception, the step that went wrong, the case it does not fit. The next line or two must close it, and it is a fact, never an announcement that something good is coming.
- Each line is one shot and gives it something to see: a thing, a place, a person doing something, an amount. Cut lines that only comment.
- Speech, not writing. Contractions, plain verbs, one thought to a line, the word that matters last. Vary the length: a long line, then one of three to six words. Never three fragments in a row. The one exception, once in a video: a run of three or four short whole sentences built the same way, for a list that grows.
- Say it the way this person would to a friend across a table. If a line would look good on a poster, it is wrong.`;

/** Phrases that tell a listener a machine wrote it, or that they have heard a thousand times. */
export const STALE = [
  "here's the thing", "nobody talks about", "no one talks about", "let that sink in", "game changer", "game-changer", "changed everything", "changes everything",
  "you won't believe", "the secret to", "in today's video", "in this video", "let's dive in", "dive into", "buckle up", "level up", "unlock", "unleash", "supercharge",
  "revolutionize", "seamless", "effortless", "in a world where", "imagine a world", "at the end of the day", "the truth is", "the reality is", "spoiler alert",
  "plot twist", "and honestly", "and that's when it hit me", "it hit me", "little did i know", "stop scrolling", "wait for it", "trust me", "follow for more", "link in bio", "smash that",
  "like and subscribe", "let me know in the comments", "drop a comment", "hope this helps", "thanks for watching", "the best part", "but here's",
  "tapestry", "testament to", "elevate your", "harness the", "navigate the", "ever-evolving", "fast-paced world", "transform your", "next level", "take control of", "the key is", "simple but powerful",
  "here's how", "here's why", "gets interesting", "wait until you see", "one worth stealing", "sound familiar", "what if i told you", "we've all been there", "it's that simple", "that's the power of", "ready to", "say goodbye to", "and the result",
];

/** What can be measured in a draft without a model. Handed to the editor, who decides what to do about it. */
export function faultsOf(lines: readonly string[]): string[] {
  const found: string[] = [];
  const counts = lines.map(countWords);
  const total = counts.reduce((a, b) => a + b, 0);
  if (!lines.length) return found;
  if (counts[0] > 13) found.push(`Line 1 has ${counts[0]} words; an opening has at most 12.`);
  if (counts.length > 1 && counts[counts.length - 1] > 16) found.push(`Line ${counts.length} has ${counts[counts.length - 1]} words; an ending has at most 14.`);
  const copied = OPENINGS.find((o) => Math.abs(countWords(o.line) - counts[0]) < 4 && alike(o.line, lines[0]) > 0.75);
  if (copied) found.push(`Line 1 is somebody else's: "${copied.line}" Write your own.`);
  counts.forEach((n, i) => {
    if (n > 20 && i > 0) found.push(`Line ${i + 1} has ${n} words and cannot be said in one breath.`);
  });
  if (total > 125) found.push(`${total} words in total is too long; stay under 110.`);
  for (let i = 0; i + 2 < counts.length; i++) {
    if (counts[i] < 4 && counts[i + 1] < 4 && counts[i + 2] < 4) {
      found.push(`Lines ${i + 1} to ${i + 3} are three fragments in a row.`);
      break;
    }
  }
  // Lines of one length, read one after another, are what a machine sounds like.
  if (counts.length > 4 && Math.max(...counts) - Math.min(...counts) < 5) found.push(`Every line has ${Math.min(...counts)} to ${Math.max(...counts)} words. Make one of them very short, and let another run.`);
  const first = lines.map((l) => l.toLowerCase().match(/[\p{L}\p{N}']+/u)?.[0] ?? "");
  const often = first.find((w) => w && first.filter((x) => x === w).length > Math.max(3, lines.length / 2));
  if (often) found.push(`More than half of the lines begin with "${often}".`);
  lines.forEach((line, i) => {
    const plain = line.toLowerCase().replaceAll("’", "'");
    for (const phrase of STALE) if (plain.includes(phrase)) found.push(`Line ${i + 1} says "${phrase}", which is worn out.`);
    if (/\b(it|this|that)('s| is| was) ?n[o']t (just |only )?[^.]{2,60}[.,;—-]+ ?(it|this|that)('s| is| was)\b/.test(plain)) found.push(`Line ${i + 1} uses "it's not this, it's that". Say what it is.`);
    if (/—|–/.test(line)) found.push(`Line ${i + 1} has a dash, which cannot be heard. Use a full stop or a comma.`);
  });
  return found.slice(0, 12);
}

/** For something being launched: what makes people want a product, on top of the rest. */
export const LAUNCH = `THIS ANNOUNCES SOMETHING THEY MADE.
- The viewer's problem comes before the product, and the product before its features. Its name is said once it is wanted, usually in line three or four.
- Show it working by the third line at the latest, on their own screen. One thing it does, done from start to finish, beats a list.
- Say what is different in a way a user would, never in the words of a changelog. No version numbers, frameworks or model names unless the viewers are developers and that is the news.
- Only results, numbers and users the material gives. What it cannot do yet, said openly, makes the rest believable.
- End with where to get it, exactly as the material says, or with trying one thing.`;
