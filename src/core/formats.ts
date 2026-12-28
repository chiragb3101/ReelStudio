/** Ways to tell a video. The writer picks one for a draft; the person can ask for another. */
export interface Format {
  id: string;
  /** What it is called in the app, and what it does, in a few words. */
  name: string;
  what: string;
  /** For the writer: when it fits, how it goes, and how it goes wrong. */
  how: string;
}

export const FORMATS: readonly Format[] = [
  {
    id: "news", name: "The news", what: "What happened, why, and what it changes for you",
    how: `For something that has just happened, a company, a law, a product, a number everybody will quote. First the event at its most surprising, with who and how much. Then the thing most people think it means, and why that is not all. Then two or three facts in a row, each naming something that can be shown: a place, a machine, a company, a figure. Then what changes for the viewer this month, in money, time or work. Every fact has a source. Trap: reading out a press release, or ending on "only time will tell".`,
  },
  {
    id: "turn", name: "The turn", what: "They fix the wrong thing. Here is the right one.",
    how: `For a point of view, a service, a brand. Put a contradiction the viewer lives with side by side ("your calendar is full, so why is nothing finished"). Name the three things they keep changing, quickly. Then the turn in one plain sentence: the real cause is somewhere else. Then what to do about it, as three or four short parallel sentences that build ("We cut the list. We pick three. We guard the morning."), and the opening picture again, changed. Trap: a turn everybody knew already.`,
  },
  {
    id: "story", name: "The story", what: "It went wrong, and then it changed",
    how: `For something that happened. Begin inside the worst moment, not at the beginning. Every line is joined to the last by "but" or "so". They want one thing, try the obvious, it makes it worse, a small odd detail changes it, and the last line is where they stand now. Times, places, what somebody said. Trap: a lesson at the end. The change is the lesson.`,
  },
  {
    id: "mistake", name: "The mistake", what: "What I got wrong, and what it cost",
    how: `For experience that others can use. The cost first, exactly. What they believed at the time, so that the viewer would have done the same. The sign they ignored. What they do now instead, small enough to copy. Trap: a mistake that is really a boast.`,
  },
  {
    id: "myth", name: "The myth", what: "What everybody says, taken apart",
    how: `For a belief that is common and wrong. Say it the way its believers do, with respect. Show where it comes from. Then one case or fact it cannot explain. Then what is true instead, and what follows from it today. Trap: a myth nobody believes, or a claim without anything behind it.`,
  },
  {
    id: "steps", name: "The how-to", what: "The result first, then each step",
    how: `For something the viewer can do. Show the finished result in line one. Two to four steps, each one action with its object and its amount, in the order hands do them. The step where people go wrong gets a line of its own. The end is the result in use. Trap: advice instead of actions ("stay consistent").`,
  },
  {
    id: "ranking", name: "The countdown", what: "A list that saves the best for last",
    how: `For several things of one kind. Promise the list and hint that the last one is the odd one. Second best comes first so that the start is strong, the best comes last, and the weakest is in the middle or gone. Three to five items, each with one line of why, each said differently. Trap: five items of equal weight.`,
  },
  {
    id: "before", name: "Before and after", what: "Two states, and the bridge between them",
    how: `For a change that can be seen. Before in two concrete lines of a normal day. After, in the same day at the same hour. Only then the bridge: the one thing that was different, and how it works. Trap: a before so bad that nobody is in it.`,
  },
  {
    id: "test", name: "The test", what: "Two ways, same job, one winner",
    how: `For a comparison or a doubt. Say the bet and what would count as winning. Do both, side by side, with the same measure. Give the loser its best moment. The result is not quite what was expected, and the last line says who should still choose the other one. Trap: a test that was decided before it began.`,
  },
  {
    id: "inside", name: "How it works", what: "Something ordinary, opened up",
    how: `For an explanation. Begin with something the viewer has seen a hundred times and one question about it they cannot answer. Follow one thing on its way through, from line to line: a coin, a letter, a drop. One comparison, kept to the end. The answer makes the first picture look different. Trap: definitions and parts lists.`,
  },
  {
    id: "launch", name: "The demo", what: "One job, done on screen",
    how: `For a product. The annoying moment, as it happens. Then the same moment with the product, done from start to finish on screen while the voice says what is happening and not how good it is. One thing it does that nothing else does. Where to try it. Trap: a tour of features.`,
  },
  {
    id: "case", name: "The case", what: "Evidence, piece by piece",
    how: `For true events, history, money, a mystery. Open with one strange piece of evidence and the question it raises. Add one piece in each line, and let each change the likely answer. Hold back what explains it until the line before the last. Every fact has a source. Trap: telling the answer in the title.`,
  },
  {
    id: "pov", name: "The scene", what: "The viewer is in it, right now",
    how: `For a feeling many people know, comedy, everyday life. Present tense, one place, a few minutes. Small actions and what people say, each a little worse or funnier than the last. The last line is what they do, not what they think. Trap: explaining the joke.`,
  },
];

/** What asking for another way of telling it says to the writer. */
export const askFor = (f: Format) => `Tell it another way, as "${f.name}": ${f.what}. Rewrite every line that needs it, and keep the facts.`;
