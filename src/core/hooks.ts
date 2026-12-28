import type { SoundKind } from "./types";

/*
 * How a reel begins, in three parts that have to agree: what is said, what is heard and what is seen.
 * Where they come from, and how little a wording alone was found to do, is in the README.
 */

interface Hook {
  id: string;
  /** What it is, for the writer. */
  how: string;
}

/** What the first line does. Real ones for most of them are in `src/server/openings.ts`. */
export const SAID = [
  { id: "gap", how: `say what happened, hold back why. "My best week at work started with deleting my calendar."` },
  { id: "against", how: `a belief the person really holds and can defend. "Your to-do list is the reason you are late."` },
  { id: "cost", how: `what it took or lost, plainly. "This spreadsheet cost me my sister's birthday."` },
  { id: "detail", how: `one thing so exact it must be true. "At 11:40 every night I rewrote the same list."` },
  { id: "scene", how: `in the middle of something, no run-up. "I am hiding in the office toilet with my laptop."` },
  { id: "mistake", how: `what they got wrong, before what they learned. "I built the wrong app for five months."` },
  { id: "change", how: `two states far apart, believable. "Mondays used to take me until Wednesday."` },
  { id: "viewer", how: `who exactly this is for, by something they do and not by a job title. "If you plan your week on Sunday and drop it by Tuesday, watch."` },
  { id: "proof", how: `the finished thing or the result first, how later. "This is my whole week, on one screen."` },
  { id: "bet", how: `a task with a limit that could fail, already begun. "One notebook, thirty days, no phone at my desk."` },
  { id: "everyday", how: `a question about something everybody has seen and nobody can answer. "Why does the lift mirror face the door?"` },
  { id: "likeness", how: `a hard idea as one small scene. "Your inbox is a door that every stranger has a key to."` },
  { id: "exhibit", how: `point at one thing and say why it matters. "This receipt is why my landlord called me back."` },
  { id: "overheard", how: `a line somebody really said, with no introduction. "'You are paying for that every month?'"` },
  { id: "doing", how: `the first step of the job, said while the hands do it. "Fold it here, and do not press yet."` },
  { id: "warning", how: `what not to do, and at which exact moment. "Do not sign before you have read the last page aloud."` },
  { id: "meanwhile", how: `what goes on in the world while this plays, only with a sourced figure. "While you watch this, the kettle uses more power than your fridge does all night."` },
  { id: "you", how: `the viewer inside the story, present tense. "You open the letter, and the rent is already due."` },
  { id: "news", how: `who did what, at its most surprising, with the name first. "Kolkata just took the last of its trams off this road."` },
  { id: "riddle", how: `one fact that seems impossible, with its subject named. "This shop has no door, and it has never been robbed."` },
] as const satisfies readonly Hook[];

/** How the first second sounds. */
export const HEARD = [
  { id: "at once", how: "the first word lands within a quarter of a second, at full energy, no breath, no greeting. The default, and nearly always right." },
  { id: "the thing", how: "half a second of the real sound of what this is about, under the first word: a till, keys, a knife on a board. Never before the voice for longer." },
  { id: "low", how: "closer to the phone and quieter than expected, as if telling one person. For a secret, a loss, late at night." },
  { id: "one word", how: "the single strongest word first, then a short stop, then the line. Only when the word is a thing or a figure." },
  { id: "two voices", how: "the line somebody else said, in their manner, then the person's own voice." },
  { id: "hands", how: "the work itself is heard while they talk over it: scraping, folding, typing." },
  { id: "hit and quiet", how: "one hit on the first picture, and nothing under the words after it." },
] as const satisfies readonly Hook[];

interface Seen extends Hook {
  /** The same picture filmed with a phone, and drawn. Without one of them, it cannot be done that way. */
  film?: string;
  draw?: string;
}

/** What the first frame shows. Each has to work on a phone lying next to somebody, with the sound off. */
export const SEEN = [
  { id: "result", how: "the finished thing, before any of the work", film: "hold the finished thing close to the lens, already turning it", draw: "the finished state fills the stage, already moving; it is taken apart or rewound to the start as the line goes on" },
  { id: "action", how: "the busiest moment of the job, with no beginning", film: "hands already in the middle of the job, close, camera still", draw: "the machine, hand or crowd is in full motion at t = 0, cropped by the edges, and the motion ends on the word that matters" },
  { id: "wrong place", how: "a normal thing where it does not belong", film: "put the object somewhere it never is, a laptop in the sink, and do not explain it", draw: "one familiar object at a wrong place or size, everything around it normal and calm" },
  { id: "too near", how: "so close that it takes a moment to see what it is", film: "start with the lens almost touching it, then pull back slowly", draw: "a detail fills the whole stage; pull out on the noun until the thing is whole" },
  { id: "too many", how: "an amount that can be seen", film: "all of them at once on a table or floor, one hand for scale", draw: "the amount as things, filling the stage edge to edge and still arriving; never as a number alone" },
  { id: "scale", how: "two things of very different size, side by side", film: "hold the small one next to the big one, in one frame", draw: "the small thing first at full size, then the camera pulls out until the big one dwarfs it" },
  { id: "uncover", how: "something is hidden and a hand is about to show it", film: "a hand on the lid, cloth or door, already moving", draw: "a cover, flap or shutter already half open at t = 0, fully open on the noun" },
  { id: "destroy", how: "something is torn, crossed out, dropped or binned", film: "tear, drop or bin it in the first second, close enough to hear", draw: "the thing everybody believes in stands whole for a blink, then is torn or struck through on the verb" },
  { id: "split", how: "two versions of the same moment", film: "the same place and angle twice, before and after, cut hard between them", draw: "the stage cut in two by one strong line, same thing in both halves, one difference; the line moves on the turn" },
  { id: "missing", how: "a row, a set or a picture with a hole in it", film: "a full row of the same thing with one taken out", draw: "a strict grid or row with one empty place that everything points to" },
  { id: "evidence", how: "a paper, message, bill or headline with one part marked", film: "the paper or screen close up, a finger already on the line that matters", draw: "one real document or screen, large; the marker runs over the part as it is said. Only a receipt() of a real source, or the person's own picture, may look like proof" },
  { id: "screen", how: "an app or page in the middle of being used", film: "the phone in the hand, over the shoulder, thumb already moving", draw: "a phone or window large on the stage, something arriving or being tapped at t = 0" },
  { id: "figure", how: "one number as an object in the picture", film: "the number written big on paper or a wall, being underlined", draw: "one figure larger than the stage is comfortable with, standing in the world: things lean on it, fall off it, push it" },
  { id: "route", how: "something is on its way from here to there", film: "walk with the thing in the hand, camera at the height of the thing", draw: "one object travels along a path through the frame, the camera going with it; the place it came from is already leaving" },
  { id: "inside", how: "something ordinary, cut open", film: "open the back, the bag or the box in the first second, straight from above", draw: "the ordinary outside on one side, its working inside on the other, one part already moving" },
  { id: "face", how: "somebody reacting to what we cannot see yet", film: "look at the thing outside the frame first, then into the lens on the second half of the line", draw: "a face or two eyes very large, looking at something off the stage; it comes in on the noun. Not when the speaker is filmed" },
  { id: "enter", how: "the person or the thing breaks into a still frame", film: "an empty place for a blink, then step into it already talking", draw: "a calm composition that something enters fast and knocks out of order" },
  { id: "point of view", how: "what the viewer would see with their own eyes", film: "the phone at eye height, hands reaching into the picture from below", draw: "the viewer's own hands or windscreen at the lower edge, the situation in front of them" },
  { id: "clock", how: "a limit that is already running", film: "a timer or clock in the frame, already going", draw: "a bar, fuse or clock already half gone at t = 0, and still going when the shot ends" },
  { id: "place", how: "one strong photograph of the real place or thing", film: "stand where it happened, the place large behind them, already walking", draw: "one photograph edge to edge with a slow push, and at most four words on it; what the line is about is marked. Only when a photograph was found, otherwise draw the place" },
  { id: "words", how: "at most four words, as big as the picture", draw: "at most four words, not the whole line, set as large as the stage allows, touched by the thing they name. When no picture is stronger" },
] as const satisfies readonly Seen[];

export type SeenHook = (typeof SEEN)[number]["id"];
export const SEEN_IDS = SEEN.map((s) => s.id) as [SeenHook, ...SeenHook[]];

/** The opening of a reel, as chosen. It belongs to this line and no other. */
export interface Opening {
  line: string;
  seen: SeenHook;
  /** What exactly is in the first frame, told to the person. */
  see: string;
  /** What is heard with it, on top of the voice. */
  sound: SoundKind | "";
}

/** The opening that was chosen for this line, unless the line has been changed since. */
export const openingOf = (shot: { line: string; opening?: Opening }): Opening | null => (shot.opening && shot.opening.line === shot.line.trim() ? shot.opening : null);

/** The first pictures that can be made this way. */
export function firstPictures(ways: { film: boolean; draw: boolean }): string {
  return (SEEN as readonly Seen[]).flatMap((s) => {
    const by = [ways.film && s.film && `Filmed: ${s.film}.`, ways.draw && s.draw && `Drawn: ${s.draw}.`].filter(Boolean);
    return by.length ? [`- ${s.id}: ${s.how}. ${by.join(" ")}`] : [];
  }).join("\n");
}

export const drawnAs = (id: SeenHook): string => (SEEN as readonly Seen[]).find((s) => s.id === id)?.draw ?? "";
