/*
 * First lines that were really used, by what they do (see SAID in src/core/hooks.ts). Picked by hand from the
 * 358 in https://github.com/kumard3/viral-hooks-skill, data to 2026-11-08, and sorted by us.
 * The words belong to whoever said them: they are shown to the writer as examples and never put in a script.
 *
 * MIT License, Copyright (c) 2026 Cyphen Innovations Private Limited. Permission is hereby granted, free of charge,
 * to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the
 * Software without restriction, including without limitation the rights to use, copy, modify, merge, publish,
 * distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished
 * to do so, subject to the following conditions: The above copyright notice and this permission notice shall be
 * included in all copies or substantial portions of the Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY
 * OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A
 * PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM,
 * DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN
 * CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
 */
import type { SAID } from "@/core/hooks";

export interface RealOpening {
  way: (typeof SAID)[number]["id"];
  line: string;
  /** What is known about how it did. It says that people saw it, not that the line was why. */
  proof: string;
  url: string;
}

export const OPENINGS: readonly RealOpening[] = [
  { way: "gap", line: "We were just three friends that had no expectations of where we would end up.", proof: "663.6K views", url: "https://www.youtube.com/shorts/RXIEBs50ln8" },
  { way: "gap", line: "What? Who stole my carrots?", proof: "12.8M views", url: "https://www.youtube.com/shorts/5_tHneDEXfk" },
  { way: "against", line: "Microwaves don't heat your food.", proof: "28K likes", url: "https://www.instagram.com/reel/DeZbnOgNP7v/" },
  { way: "against", line: "Brands don't need content.", proof: "3.7K likes", url: "https://www.instagram.com/reel/DZYB6Voo_Ai/" },
  { way: "cost", line: "How's my rent up 30%?", proof: "3.3M views", url: "https://www.instagram.com/reel/Dd9V_hJB91M/" },
  { way: "cost", line: "My water heater flooded the basement.", proof: "Ad running 173 days", url: "https://www.facebook.com/ads/library/?id=1688014555534016" },
  { way: "scene", line: "Riding to a convenience store at 2 AM", proof: "3.9M views", url: "https://www.youtube.com/watch?v=SR__amDl1c8" },
  { way: "riddle", line: "My first girlfriend turned into the moon.", proof: "1.5M views", url: "https://www.youtube.com/watch?v=F8H1wi3uVWI" },
  { way: "change", line: "I gone from this to this and then this to this.", proof: "Ad running 171 days", url: "https://www.facebook.com/ads/library/?id=1388353856660184" },
  { way: "viewer", line: "Okay, be honest, do you also wear the same five outfits every time you go out?", proof: "Ad running 144 days", url: "https://www.facebook.com/ads/library/?id=989998817117830" },
  { way: "viewer", line: "If you play an instrument but can't identify the chords by ear, this is for you.", proof: "Ad running 122 days", url: "https://www.facebook.com/ads/library/?id=1765876801443541" },
  { way: "viewer", line: "You're bored because you haven't developed a skill set that allows you to take on interesting challenges.", proof: "78.3K views", url: "https://www.youtube.com/watch?v=xybpfL1GnEQ" },
  { way: "proof", line: "This is called the ghost effect, and it got me over 1.5 million views.", proof: "Ad running 173 days", url: "https://www.facebook.com/ads/library/?id=1994415981436673" },
  { way: "proof", line: "Your old van was struggling, so we turned it into something mighty.", proof: "Ad running 628 days", url: "https://www.facebook.com/ads/library/?id=596329506718261" },
  { way: "bet", line: "This is a penny, and I'm going to use it across America in the next 30 days.", proof: "31.3M views", url: "https://www.youtube.com/watch?v=JEqi3VVLYkg" },
  { way: "bet", line: "Today I wanna see if my skin actually improves in six weeks.", proof: "Ad running 141 days", url: "https://www.facebook.com/ads/library/?id=2426602921184989" },
  { way: "bet", line: "We're hiding a million dollar home somewhere on the Redfin app.", proof: "24.5M views", url: "https://www.youtube.com/shorts/r2iiJqPcPHU" },
  { way: "everyday", line: "How do the gates at the supermarket exit know you didn't pay?", proof: "326.6K likes", url: "https://www.instagram.com/reel/DfGMrtQMnJS/" },
  { way: "everyday", line: "Tesla isn't the first car company, then how is it a $1 trillion brand?", proof: "91K likes", url: "https://www.instagram.com/reel/DM5EqooNNOP/" },
  { way: "likeness", line: "If ten neighbors each drop a coin in a jar, you've built insurance.", proof: "204.4K likes", url: "https://www.instagram.com/reel/DeuXXLfFePf/" },
  { way: "exhibit", line: "This might be the most important photo in startup history.", proof: "18.7K likes", url: "https://www.instagram.com/reel/DfFsUfUx0dZ/" },
  { way: "exhibit", line: "This is what a whole cow from a small farm looks like.", proof: "Ad running 127 days", url: "https://www.facebook.com/ads/library/?id=1772509270397384" },
  { way: "overheard", line: "La, la, la. La, la, la Your bag is too big, sir.", proof: "466.7K views", url: "https://www.youtube.com/shorts/Xz93Jk7YWmo" },
  { way: "overheard", line: "And what do you plan to do if this whole dream of yours doesn't work out?", proof: "96.2K likes", url: "https://www.instagram.com/reel/DbuFz6KPmM5/" },
  { way: "overheard", line: "Black Cat Frappuccino this, Black Cat Frappuccino that.", proof: "4.9M views", url: "https://www.instagram.com/reel/DezCqjpDeri/" },
  { way: "doing", line: "We'll take the middle of the rope, and we're gonna cut that with a pair of scissors like this.", proof: "5.6M views", url: "https://www.youtube.com/shorts/n1D2VMIljSs" },
  { way: "doing", line: "Let's remove my makeup.", proof: "124.5K likes", url: "https://www.instagram.com/reel/DF0yS1fOaHD/" },
  { way: "warning", line: "Never sign a contract if you see these phrases.", proof: "60.9K likes", url: "https://www.instagram.com/reel/Dd9WIiChNkl/" },
  { way: "warning", line: "If you see one roach, there are thousands more hiding.", proof: "Ad running 149 days", url: "https://www.facebook.com/ads/library/?id=1011164318018186" },
  { way: "you", line: "You were on your way home when you died.", proof: "36.5M views", url: "https://www.youtube.com/watch?v=h6fcK_fRYaI" },
  { way: "you", line: "It's seven AM on a Saturday, and you've got five lawns to knock out before lunch.", proof: "Ad running 70 days", url: "https://www.facebook.com/ads/library/?id=1335901951866806" },
  { way: "news", line: "There's a new iPhone that unfolds.", proof: "814.7K views", url: "https://www.youtube.com/watch?v=VNzl-q0EGfg" },
  { way: "news", line: "Cursor now has a mobile app.", proof: "6.6M views", url: "https://x.com/cursor_ai/status/2071641103191998810" },
  { way: "meanwhile", line: "By the time you finish watching this video, 8 million cups of coffee will have been drunk all over the world.", proof: "4.5M views", url: "https://www.youtube.com/watch?v=62wEk02YKs0" },
  { way: "riddle", line: "What do Virat Kohli, MS Dhoni, Kapil Dev have in common?", proof: "Ad running 197 days", url: "https://www.facebook.com/ads/library/?id=844028544724357" },
  { way: "riddle", line: "So six balls, how many sixes?", proof: "3.5M views", url: "https://www.youtube.com/shorts/Qf6zTe12OU4" },
  { way: "scene", line: "Nothing humbles you more than a full travel day and then coming home and realizing you have zero food.", proof: "Ad running 65 days", url: "https://www.facebook.com/ads/library/?id=3056230971248588" },
  { way: "change", line: "Just a moment ago, I was a nobody, but guess what?", proof: "Ad running 86 days", url: "https://www.facebook.com/ads/library/?id=1370464194467308" },
];
