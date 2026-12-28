import { FORMATS } from "@/core/formats";
import { HEARD, SAID } from "@/core/hooks";
import { alike, countWords } from "@/core/project";
import { OPENINGS } from "./openings";
import { skill } from "./skills";

/*
 * What the writing agents know. The rules are in `skills/`, one folder for each agent; the lists the app itself
 * also uses are filled in here. What can be measured in a script without a model is below.
 * Where the rules come from, and what they are not based on, is in the README.
 */

const list = (items: readonly { id: string; how: string }[]) => items.map((i) => `- ${i.id}: ${i.how}`).join("\n");

export const OUTLINE = skill("outline/SKILL.md");
export const WAYS = skill("writer/ways.md", { ways: FORMATS.map((f) => `- ${f.name} (${f.id}): ${f.how}`).join("\n") });
export const HOOK = skill("hook/SKILL.md", { said: list(SAID), heard: list(HEARD), examples: OPENINGS.map((o) => `- ${o.way}: "${o.line}"`).join("\n") });
export const WRITER = skill("writer/SKILL.md");
export const ENDING = skill("writer/ending.md");
export const LAUNCH = skill("writer/launch.md");
export const EDITOR = skill("editor/SKILL.md");
export const EDITOR_HINDI = skill("editor/hindi.md");
export const HINDI_SPEECH = skill("languages/hindi-speech.md");
export const DIRECTOR = skill("director/SKILL.md");

/** What gives away translated or worn-out Hinglish, in Latin letters. */
const STALE_HINDI = [
  "doston", "dosto,", "kya aap jaante", "kya aapko pata hai", "kya tum jaante", "chaliye shuru", "aaj ke is video", "aaj ki video", "is video mein", "baat karte hain", "baat karenge", "sach bataun", "sach yeh hai", "sach ye hai",
  "yakeen nahi", "game changer", "zindagi badal", "life badal", "sab kuch badal", "koi nahi batata", "koi nahi bolta", "like aur subscribe", "follow kar", "comment mein batao", "comments mein batao", "ant tak", "end tak dekh",
  "mahatvapurn", "avashyak", "prayaas", "kintu", "parantu", "vyakti ", "dhanyavaad", "strong asset",
];
export const SPELLING = `Spell it the way most people text, the same way every time: hai, hain, nahi, mein (in), main (I), maine, mujhe, kya, kyun, yeh, woh, toh, bhi, ab, abhi, phir, zyada, thoda, accha, kaise, wahan, yahan, log, paise, raha, rahi, gaya, gayi, liye, wala, pehle.`;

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
  if (total > 155) found.push(`${total} words in total is too long; stay under 145.`);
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
    for (const phrase of [...STALE, ...STALE_HINDI]) if (plain.includes(phrase)) found.push(`Line ${i + 1} says "${phrase.trim()}", which is worn out.`);
    if (/\b(it|this|that)('s| is| was) ?n[o']t (just |only )?[^.]{2,60}[.,;—-]+ ?(it|this|that)('s| is| was)\b/.test(plain)) found.push(`Line ${i + 1} uses "it's not this, it's that". Say what it is.`);
    if (/—|–/.test(line)) found.push(`Line ${i + 1} has a dash, which cannot be heard. Use a full stop or a comma.`);
  });
  return found.slice(0, 12);
}
