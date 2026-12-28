import type { Motion } from "@/core/types";

/*
 * What the director and the motion designer know about each style. One skill to a style: `plan` steers the whole
 * reel, `scene` the drawing of one line, and `example` is a finished scene at the level that is expected.
 * The examples are real scenes: e2e/styles.spec.ts draws every one of them.
 */
export interface StyleSkill {
  plan: string;
  scene: string;
  example: { line: string; code: string };
}

/** How a cut of a good reel differs from a row of animated slides. Used whatever the style. */
export const EDITING = `HOW IT IS CUT. A viewer should feel one hand behind the whole reel.
- One world. The same ground, two or three colours and the same lettering from the first frame to the last. What changes is the thing on it, never the wallpaper.
- One exception, once: at the turn of the story a single shot flips the world, such as a light reel going dark for one line. It works because nothing else does it.
- A fixed home for words. Headlines start at the same place in every scene, and the picture has its own place under them. Viewers stop searching and start reading.
- Every shot has one hero thing, a concrete noun that a stranger names in half a second: a chess pawn, a full inbox, a price tag, a door. Before you settle for an icon, a chart, a generic phone or floating shapes, find the noun hidden in the line or a plain metaphor for it.
- Build, do not reveal. A list grows one piece per spoken word until the frame is full; a number piles up; a clean picture gets marked. The last state of the shot says the line even with the sound off.
- Pictures are proof, not decoration. When the voice names a thing, a place, a product or a person, that very thing is on screen within two tenths of a second, and leaves when the next one is named. A picture that only fits the mood is left out.
- Cut unevenly. Three quick pictures in a second and a half, then one that is held. An even beat puts people to sleep.
- Rhythm in threes: two shots of the same kind set an expectation, the third breaks it, by size (tiny after huge), by amount (one thing after fifty) or by stillness after speed.
- Call back. Something from the first three shots returns in the last two, changed: the pawn now wears a crown, the empty column is full.
- Cuts carry meaning. whip joins shots that belong to one run of thought, and is the usual one where scenes share a ground. cut is for a contradiction or a joke. zoom is for one surprise. wipe opens a chapter. fade is for the very end. Never a different one each time.`;

const PAPER = "#F1EFE9";

export const STYLES: Record<Motion, StyleSkill> = {
  auto: {
    plan: `They left the style to you. Choose the one that fits what is said, name it in look.style, and hold to it in every visual:
news: something that happened, companies, technology, money, people in public life, anything with a source. essay: places, society, nature, how the world got this way, a mood. collage: opinions, brands, business, culture, anything with real things and a point of view. docu: true stories, history, money, a mystery, stakes. poster: a list, a rule, a comparison, a bold claim, few words. type: a rant, a quote, comedy, speed. screens: software and how to do something in it. paper: gentle explaining, children, nature, health. sketch: teaching an idea step by step, plans, how something works.
Then plan the reel as that style is described:
news: evidence cards above the speaker, a new picture for every thing that is named, real headlines with a marker running through them. bg "#0E1116", alt "#FFFFFF", ink "#FFFFFF". Up to three photos in most shots, transition cut.
essay: photographs that fill the frame or stand sharp before their own blur, one large sentence in mixed lettering. bg "#101312", alt "#F3EFE6", ink "#FFFFFF". Up to three photos in most shots, transition cut or whip.
collage: textured light paper, torn coloured paper, real photographs in black and white, headline strips, red marker. bg "${PAPER}", ink "#14120F", pop "#E03A2A". Photos in most shots, transition whip.
docu: near black, old photographs that slowly push in, newspaper cuttings with a marked line, one serif headline. bg "#12100E", alt "#EFE6D2", ink "#F4EDE0". Photos in most shots, transition cut or fade.
poster: flat hard colour blocks, gigantic figures and capitals on a strict grid, one duotone photograph at most. bg one strong colour, transition whip or cut.
type: lettering is the picture, two colours and the accent. screens: recreated interfaces on a pale ground. paper: layered cut-outs with a hard shadow. sketch: marker lines on white.`,
    scene: "",
    example: {
      line: "I checked my phone ninety times a day",
      code: `const people = at("phone", 0.6), hit = at("ninety", 1.2), day = at("day", 2.2);
function screen(t) {
  return (w, h) => {
    rect(0, 0, w, h, { fill: C.alt });
    text("9:41", w / 2, 150, { size: 96, color: C.ink });
    for (let i = 0; i < 7; i++) {
      const p = spring(t - people - i * 0.13, 22, 0.6);
      group(w / 2, 280 + i * 84, { scale: p, alpha: p }, () => {
        rect(-170, -34, 340, 68, { r: 20, fill: "#fff" });
        circle(-134, 0, 18, { fill: i % 2 ? C.pop : C.accent });
        rect(-100, -15, 150 + rnd(i) * 60, 10, { r: 5, fill: "#22262E" });
        rect(-100, 5, 90 + rnd(i + 9) * 90, 9, { r: 5, fill: "#B9BEC8" });
      });
    }
  };
}
function draw(t) {
  const n = Math.round(90 * out(prog(t, hit - 0.35, hit + 0.45)));
  const away = inOut(prog(t, hit - 0.4, hit));
  camera({ zoom: 1 + t * 0.02 }, () => {
    ground(C.bg, { kind: "rays", with: "rgba(255,255,255,.05)", t, y: 900 });
    shake(t, hit, () => {
      phone(W / 2 + away * 250, lerp(900, 1080, away), 560, screen(t), { rotate: wave(t, 5, 0.03) * (1 - away) + away * 0.16, scale: 1 - away * 0.25 });
      if (t > hit - 0.4) {
        text(String(n), W / 2, 620, { size: 620, color: C.accent, stroke: C.bg, width: 40, scale: spring(t - hit + 0.4, 20) });
        text("times a day", W / 2, 960, { size: 170, stroke: C.bg, width: 26, scale: spring(t - day + 0.3, 24) });
      }
    });
  });
  flash(t, hit, C.accent);
}`,
    },
  },

  news: {
    plan: `The motion style is creator news: somebody who knows the story tells it to camera, and proof of every claim turns up above their head as they say it.
- look: bg "#0E1116", alt "#FFFFFF", ink "#FFFFFF", pop "#E5352B". lettering condensed. accent is the marker that runs through headlines, amber or yellow.
- With a person: layout above for lines with something to show, so that the evidence stands over the speaker, for two shots in three. full for an opinion, a doubt or the punchline, with nothing on it at all: the change back to only a face is what gives the pictures their force. Role graphic, full screen, once or twice, for a list or for the one picture that explains everything.
- Each visual is a list of what is on screen on which word: "on Tata: the steel works. On ships: a container port. On 2030: only the figure." One picture for each noun, each there for .7 to 1.5 seconds. Never one picture for a whole long line.
- A line with a source opens with that page's headline as a card, and the marker runs through the phrase that matters while it is being said. Never more than one headline in a shot, and never made up.
- When the line lists or adds up ("for decades", "in every city"), the frame fills with a grid of pictures, one per beat.
- Their own screenshots and recordings are the best evidence there is: ask for the post, the chart, the product page the story is about, and give them the longest time.
- photos in nearly every shot, up to three, cut false: the thing itself, today, in colour. transition is cut. music drive or tense, low; energy stop under the fact that surprises.`,
    scene: `Style: creator news. Quick, factual, modern. The evidence is the design:
- ground(C.bg,{kind:"photo",pic,t}) with the picture that is being shown, so the frame is never flat. A shot that is all drawing or lettering still uses photo1 as its ground, dark .8, when it has one; ground(C.bg) only where there is none.
- One piece of evidence at a time, nearly as wide as the stage: card(photo,...) 940 to 980 wide with r 34, or a receipt() with a card under it that overlaps it slightly. In a half stage a card is 960 by 560 to 640.
- Hard cuts between pieces: write a list of [second, what] from at() and draw only the current one, each with its own picture. At each cut the new card starts at scale 1.05 and settles in .2 s with out(), then pushes in slowly by zoom (1 to 1.08) for as long as it stands. Alternate size and place a little: full width, then a tall one, then two side by side.
- receipt(t,0,...) whenever SOURCES has a page: first in the shot, hi is the 2 to 5 words of its title that the line is about, when is at() of the matching word.
- A list or a crowd is a grid of 2 by 3 card()s with gaps of 24 on C.bg, filled one per beat.
- A figure from the line: font "display", 300 or more, C.ink on the ground with one plain line under it in "body"; no card around it.
- label only for the name of a place, a thing or a person that the viewer would not recognise. The captions carry the sentence, so speaks is false and no line is written out.
- No tilt, torn paper, emoji, icons, glow, frames within frames, or "breaking news". sounds: one, on the cut that matters: shutter, pop, or whoosh for a receipt.`,
    example: {
      line: "Steel just got cheaper but the car you want will not",
      code: `const cheap = at("cheaper", 0.9), car = at("car", 2), not = at("not", 3.2);
// What is seen from which second on.
const cuts = [[0, "photo1"], [car - 0.1, "photo2"], [not - 0.05, ""]];
function draw(t) {
  const i = cuts.findLastIndex(([s]) => t >= s);
  const [since, pic] = cuts[i];
  const age = t - since;
  const settle = i === 0 ? 1 : lerp(1.05, 1, out(age / 0.2));
  ground(C.bg, { kind: "photo", pic: pic || "photo2", t, dark: pic ? 0.6 : 0.82 });
  if (i === 0) {
    const mill = card("photo1", W / 2, 960, 960, 700, { r: 34, zoom: 1 + age * 0.03 });
    receipt(t, SOURCES.length ? 0 : "Steel just got cheaper", W / 2, mill ? 530 : 760, 960, { hi: "got cheaper", when: cheap - 0.35, size: 92 });
  } else if (i === 1) {
    if (!card("photo2", W / 2, 750, 960, 1040, { r: 34, scale: settle, zoom: 1.02 + age * 0.05 }))
      group(W / 2 - age * 40, 800, { scale: settle }, () => {
        path("M-440 90V0C-440 -50 -320 -60 -260 -76L-150 -190H110L250 -76C370 -60 440 -40 440 30V90Z", 0, 0, { fill: C.accent });
        path("M-205 -76L-125 -158H-30V-76ZM0 -76V-158H95L190 -76Z", 0, 0, { fill: C.bg });
        for (const x of [-250, 250]) circle(x, 90, 84, { fill: C.bg, stroke: C.ink, width: 26 });
      });
  } else {
    group(W / 2, 700, { scale: settle }, () => {
      text("Same", 0, -170, { size: 380, color: C.ink });
      text("price", 0, 170, { size: 380, color: C.accent });
    });
  }
}`,
    },
  },

  essay: {
    plan: `The motion style is a photo essay: a magazine story that moves. Real photographs, one large sentence in mixed lettering, and time to look.
- look: bg "#101312", alt "#F3EFE6" (a pale page), ink "#FFFFFF", pop one colour out of the pictures. lettering serif. accent sets the one word that matters.
- The reel goes between three kinds of picture, never the same twice in a row: a photograph that fills the frame while the camera moves in; a card that stands sharp before its own blur, with the headline over it; and the pale page, on which photographs lie and are joined by one line, and the camera travels from one to the next as they are named.
- Match what follows: a round thing after a round thing, smoke after steam, a hand after a hand, the same horizon. Say in each visual what of the last picture is still there.
- With a person: behind or corner for the pictures, full for the lines that are theirs alone.
- From wide to near to one detail over three shots. The first picture is the most beautiful one there is.
- photos in nearly every shot, up to three, cut false except for single things on the pale page. transition is cut inside one place, whip between places, fade for the end. music calm or lofi.`,
    scene: `Style: photo essay. The photographs do the work and everything else keeps quiet:
- Three compositions; use the one the director names. FULL: photo(id,0,0,W,H,{zoom}) edge to edge, zoom from 1.04 to 1.2 over the shot, a rect() of rgba(0,0,0,.25) over it. BLUR: ground(C.bg,{kind:"photo",pic,t}) and the same picture in a card() of 860 to 960 by 900 to 1100, edge 6, r 8, that moves in slowly. PAGE: ground(C.alt,{kind:"paper",grid:false}), two or three card()s with r 0 and edge 14 at different sizes, far apart on a sheet larger than the stage, joined by one thin line({curve,p}); the whole sheet moves inside a group() so that the one being named is in the middle, with inOut() over .5 s.
- Lettering is one headline(), align "center" or "left", over the card or in the calm part of the photograph: hi on the one or two words that carry the line, hiFill:null, no tag. White on pictures, C.bg on the page. It shows every spoken word, so speaks is true; in FULL it may also be left away, and then speaks is false.
- Several photographs in one line follow each other by hard cuts on their words, each in the same place at the same size, so that only the picture changes.
- Slow and exact: out() and inOut(), no bounce, no tilt, no shadows on lettering, no icons or drawn objects. grain(t,.12) last over FULL.`,
    example: {
      line: "The smoke over our winters begins in these fields",
      code: `const winter = at("winters", 1), fields = at("fields", 2.4);
function draw(t) {
  const near = t > fields - 0.12;
  if (near && PICS.includes("photo2")) {
    // The picture the sentence was leading to takes the whole frame.
    photo("photo2", 0, 0, W, H, { zoom: 1.06 + (t - fields) * 0.05 });
    rect(0, 0, W, H, { fill: "rgba(0,0,0,.28)" });
    text("these fields", W / 2, 420, { size: 210, font: "accent", color: C.accent, scale: lerp(1.06, 1, out((t - fields + 0.12) / 0.3)) });
    grain(t, 0.12);
    return;
  }
  ground(C.bg, { kind: "photo", pic: "photo1", t, dark: 0.5 });
  const h = headline(t, { x: 90, y: 230, w: 900, h: 460, size: 108, align: "center", color: "#FFFFFF", hi: ["smoke", "winters"], hiFill: null });
  const top = Math.max(720, h.bottom + 60);
  if (!card("photo1", W / 2, (top + 1660) / 2, 900, 1660 - top, { r: 8, edge: 6, zoom: 1.03 + t * 0.03, fx: 0.4 + 0.1 * inOut(prog(t, 0, D)) }))
    for (let i = 0; i < 7; i++) line(Array.from({ length: 9 }, (_, k) => [90 + k * 112, 1500 - i * 95 + wave(t + k * 0.5 + i, 0.2, 34)]), { color: C.alt, width: 26 - i * 3, curve: true, alpha: 0.9 - i * 0.11 });
}`,
    },
  },

  collage: {
    plan: `The motion style is a mixed-media collage, the way a good agency cuts a brand film from paper, print and photographs.
- look: bg "${PAPER}" (paper; every scene stands on it), alt "#14120F", ink "#14120F", pop "#E03A2A" (the marker). lettering condensed. accent is the one paint colour everything is torn from.
- Each visual names: the headline's one or two loud words; ONE hero photograph, cut out and larger than life on torn coloured paper; what joins it, piece by piece, on which words (photo prints, small paper labels, app-like cards, a recreated screen); and the red marker's gesture, such as a circle round the empty column, an arrow, a crown.
- Pick heroes like an art director: the thing itself or a blunt metaphor. "position" is a chess pawn. "they skip strangers" is a crowd seen from behind. "launch" is a rocket leaving a cloud. An eye, a hand, a megaphone, a landmark, a tool. Old and tactile beats new and shiny.
- photos in nearly every shot, one or two each; the hero has cut true.
- One shot at the turn goes dark: the photograph fills the frame edge to edge, almost black, with only a few words on it.
- transition is whip, because every scene lies on the same sheet of paper; cut into and out of the dark one.`,
    scene: `Style: mixed-media collage. Paper, print, photographs, marker. This is what makes it look made and not generated:
- ground(C.bg,{kind:"paper"}) first, always the same, never moved by camera. Only the one dark shot differs: photo or torn edge to edge under rgba(0,0,0,.55), words in white with hiFill:null.
- Words are one headline() at x SAFE.x, y SAFE.y, the same corner in every scene: quiet words plain, and exactly one loud thing, either hi (an idea or a feeling, in italics) or tag (a hard noun, a number, a shout, on a strip). It shows every spoken word itself, so speaks is true. Vary tagFill between C.ink, C.accent and C.pop. No second title anywhere.
- Below it, from y 740 to 1660, the picture, built like a real collage, back to front: a torn() sheet in C.accent wider than the hero and running off one side; the hero, cutout() 750 to 950 high, overlapping its edge; then two to five smaller pieces that overlap the hero: print() with a short caption, strip() labels, cards. Sizes differ by a factor of three. Everything is tilted by up to .12, nothing is centred twice, some of it leaves the frame.
- Pieces arrive one per spoken word with land(), then only drift. The hero is there within .3 s. Later pieces come from different sides.
- When all of it lies there, scribble() in C.pop marks the one thing that matters, late in the line. Once.
- At most three colours beside black and white. No rounded shapes, gradients, icons, emoji, outlines, glow or flat vector people. If there is no photograph, the hero is a big object built from path() on the torn paper, a recreated screen or document, or a wall of small paper labels that fills up.`,
    example: {
      line: "You changed the creative, even the freelancer",
      code: `const made = at("creative", 0.8), who = at("freelancer", 1.9);
function draw(t) {
  ground(C.bg, { kind: "paper" });
  land(t, 0, 470, 1190, () => torn(0, 0, 1010, 640, { fill: C.accent, seed: 4, rough: 34 }), { from: "left" });
  land(t, 0, 90, 1500, () => torn(0, 0, 420, 260, { fill: C.alt, seed: 9 }), { from: "left" });
  land(t, 0, 560, 1640, () => {
    if (!cutout("photo1", 0, 0, 900)) {
      group(0, -420, { rotate: -0.05 }, () => {
        rect(-300, -400, 600, 800, { fill: "#FBFAF6", shadow: 40 });
        for (let i = 0; i < 9; i++) rect(-240, -310 + i * 70, 300 + rnd(i) * 180, 16, { fill: "#1A1815" });
      });
    }
  });
  land(t, made, 225, 1080, () => print("photo2", 0, 0, 330, { caption: "Version 9" }), { from: "above", rotate: -0.09 });
  land(t, made + 0.25, 840, 960, () => strip("new colours", 0, 0, { size: 84, fill: "#FBFAF6", rotate: 0 }), { from: "right", rotate: 0.06 });
  land(t, who, 620, 1560, () => strip("same results", 0, 0, { size: 150, fill: C.pop, rotate: 0 }), { from: "close", rotate: -0.05 });
  scribble("underline", 620, 1690, 640, 60, { p: prog(t, who + 0.35, who + 0.75), t });
  headline(t, { size: 118, tag: "the creative", hi: "freelancer", tagFill: C.ink });
}`,
    },
  },

  docu: {
    plan: `The motion style is a documentary: evidence on a dark table, shown by somebody who has gone through the archive.
- look: bg "#12100E", alt "#EFE6D2" (old paper), ink "#F4EDE0", pop "#D8412F" (the pencil). lettering serif. The accent marks evidence and nothing else.
- Each visual is one piece of evidence and what the camera does with it: an old photograph it slowly moves in on, a newspaper cutting where one line gets marked, a map or timeline with a red line crawling along it, a figure alone in the dark, a page from a file with a name struck out.
- Withhold. Show the detail before the whole and the question before the answer. One or two scenes hold almost still.
- Cuttings and files are obviously illustrative: they repeat words of the line, and never name a real newspaper, person or date that the script does not have.
- photos in most shots: places, objects, hands, streets, machines, always cut false except for one object on black.
- transition is cut, with whip never and fade once, before the turn. music calm or tense; energy stop under the line that hurts.`,
    scene: `Style: documentary. Restraint is what makes it look expensive:
- ground(C.bg,{kind:"film",t}) or a photograph that fills the frame, tone "mono" or "warm", darkened with rect(0,0,W,H,{fill:"rgba(10,8,6,.45)"}). grain(t,.3) over everything, last.
- The camera is the animation: one slow move per shot, camera({zoom:lerp(1.02,1.14,inOut(t/D)),x,y}), towards the detail the line is about. Things do not bounce, spin or pop. They come up with out() over .4 s.
- Evidence lies on the table: a torn() sheet in C.alt with a printed column of grey bars for body text and one real sentence taken from the line, in font "display", size 70 to 110, ink "#1B1712". On the word that matters a marker sweeps behind that sentence, rect growing with prog(), colour C.accent, and the camera moves in. Or a print() held by tape. Or a map: two or three land shapes, and a line({p,dash,curve}) in C.pop.
- Words: at most one short headline() with hiFill:null and hi on one word, or a single figure 300 or larger in font "display", low contrast around it. The rest is left to the captions, so speaks is false unless the headline has every word.
- Two colours: old paper and black, with C.accent once and C.pop once. Lots of black. No icons, cards, rounded corners or capitals on strips.`,
    example: {
      line: "In one night the whole street lost its savings",
      code: `const night = at("night", 0.5), street = at("street", 1.2), lost = at("lost", 1.7);
function draw(t) {
  const near = inOut(prog(t, street, lost + 0.5));
  ground(C.bg, { kind: "film", t });
  camera({ zoom: lerp(1, 1.1, near) + t * 0.008, x: W / 2, y: lerp(H / 2, 1000, near), rotate: lerp(-0.03, 0, near) }, () => {
    if (PICS.includes("photo1")) print("photo1", 640, 560, 760, { h: 620, tone: "warm", rotate: 0.05, tape: true });
    group(500, 1080, { rotate: -0.03 }, () => {
      torn(0, 0, 880, 760, { fill: C.alt, seed: 6, dots: false, rough: 14 });
      text("MORNING EDITION", 0, -310, { size: 40, font: "body", color: "#6B6152" });
      rect(-390, -274, 780, 4, { fill: "#1B1712" });
      const w = 700 * inOut(prog(t, lost - 0.1, lost + 0.5));
      rect(-360, -118, w, 104, { fill: C.accent, alpha: 0.9 });
      text("A whole street", 0, -180, { size: 104, color: "#1B1712", max: 760 });
      text("loses its savings", 0, -66, { size: 88, color: "#1B1712", max: 720 });
      for (let i = 0; i < 24; i++) rect(-380 + (i % 3) * 262, 40 + Math.floor(i / 3) * 34, 190 + rnd(i) * 45, 11, { fill: "rgba(27,23,18,.32)" });
    });
    scribble("circle", 500, 1012, 800, 180, { p: prog(t, lost + 0.5, lost + 1.1), color: C.pop, width: 9 });
  });
  rect(0, 0, W, H, { fill: "#000", alpha: 0.35 * (1 - out(prog(t, 0, 0.3))) });
  grain(t, 0.3);
}`,
    },
  },

  poster: {
    plan: `The motion style is a poster: a strict grid, hard blocks of flat colour, and things so big that they leave the frame.
- look: bg is one confident colour, saturated and not pastel, such as "#E5391F", "#1F3BD8" or "#0C7A4B"; alt is "#F4F1E8" or near black; ink stands out on both. pop is the third colour. Three colours in the whole reel, and each scene uses two of them. lettering condensed.
- Each visual is one composition with one gigantic element: a figure 900 high, a single word cropped by the edge, an arrow across the frame, one object in two colours, a circle that is the pie chart. Say what it does on which word: it slides, splits, stacks, is cut in half, gets counted up.
- Blocks change places from shot to shot so that the frame seems to be refolded: what was the ground becomes the bar, the bar becomes the ground.
- photos rarely, one thing with cut true, printed in two colours.
- transition is whip or cut.`,
    scene: `Style: poster. The grid does the work:
- ground(C.bg) plain, or split hard in two with one rect to the very edges. Grid: 6 columns of 160 from x 60. Everything starts on a column and at the left edge; nothing is centred by habit.
- One giant: text(...,{font:"poster",caps:true,size:500 to 1100}) or a single primitive (a circle of r 400, a bar the height of the frame), cropped by an edge on purpose if it can still be read. Beside it one small thing in font "body", 44 to 60, so the jump in size is at least 8 to 1.
- Motion is mechanical and exact: blocks slide along the grid and stop dead, out() over .25 s, one after another 2 to 3 frames apart. Lettering is uncovered by a moving block or arrives cut in slices that lock together. No wobble, no spring, no tilt except one single thing.
- Data is the picture: 40 of 100 is a hundred squares of which forty turn; twice as much is a bar twice as long. Only figures from the line.
- A photograph is cutout(...,{tone:"duo",outline:0}), big, standing on a block.
- No shadows, gradients, textures, rounded corners, icons or outlines.`,
    example: {
      line: "People guess task times wrong by 40 percent",
      code: `const wrong = at("wrong", 1), hit = at("40", 1.5);
function draw(t) {
  const up = out(prog(t, hit - 0.12, hit + 0.16));
  ground(C.bg);
  const top = 1060;
  // The frame is full from the first moment: the word fills what the block will take.
  if (up < 1) group(0, 850, { sy: 1.5 }, () => text("guess", 60, -215, { font: "poster", caps: true, size: 440, align: "left", color: C.ink, max: 960 }));
  for (let i = 0; i < 50; i++) {
    const [col, row] = [i % 10, Math.floor(i / 10)];
    const on = i < 20 && t > wrong + i * 0.022;
    rect(60 + col * 97, top + row * 97, 87, 87, { fill: on ? C.alt : "rgba(0,0,0,.18)" });
  }
  rect(0, lerp(-900, 0, up), W, 900, { fill: C.alt });
  if (up > 0.02) {
    c.save();
    c.beginPath();
    c.rect(0, 0, W, 900 * up);
    c.clip();
    for (let i = 0; i < 4; i++) {
      const slide = (1 - out(prog(t, hit + i * 0.05, hit + 0.26 + i * 0.05))) * (i % 2 ? 1 : -1) * 700;
      c.save();
      c.beginPath();
      c.rect(0, 215 + i * 150, W, 150);
      c.clip();
      text("40%", 60 + slide, 530, { font: "poster", size: 600, align: "left", color: C.bg, max: 940, height: 700 });
      c.restore();
    }
    c.restore();
  }
  text("How far off a guess is", 60, 985, { size: 56, font: "body", align: "left", color: C.ink });
}`,
    },
  },

  type: {
    plan: `The motion style is big type: lettering is the picture. Every word lands as it is said, and how it lands says what it means: "slow" crawls, "broke" snaps in two, "more" stacks up to the ceiling, "nobody" is tiny in an empty frame. At most one object to a scene. Two colours and the accent; the ground swaps between bg and alt with the argument. Each visual names the one word that is acted out and how. transition is cut on hard consonants, whip in a run.`,
    scene: `Style, chosen by the person: big type. The words are the actors:
- Set the line in two to four blocks that follow each other, each filling the width: font "poster" with caps for the hard words, "accent" for the soft one, "body" for the small ones between. Sizes jump: 90 beside 520.
- One word is acted out: it is struck through and replaced, stretched with sx, cut in slices that slip, repeated down the frame as an echo, shrinks to nothing, falls over the edge and pushes the others.
- Words arrive on their own time with at() and within 4 frames. When a block is full the camera jumps to the next with a cut, not a fade.
- Lines sit tight, one left edge or full width, stacked from the {h} that text() returns. Only C.bg, C.ink and C.accent. No boxes behind every word, no icons.`,
    example: {
      line: "Stop planning more, you are just hiding",
      code: `const plan = at("planning", 0.4), more = at("more", 0.8), you = at("you", 1.3), hide = at("hiding", 1.9);
function draw(t) {
  // Lettering this tall is squeezed to fill the frame, not padded with something else.
  const tall = (str, y, h, color, o = {}) => group(60, y, { sy: h / 320, ...o }, () => text(str, 0, 0, { font: "poster", caps: true, size: 400, align: "left", max: 960, height: 420, color }));
  if (t < you - 0.05) {
    ground(C.bg);
    const n = Math.floor(clamp((t - more) / 0.05, 0, 5));
    const up = out(prog(t, plan, plan + 0.12));
    tall("stop", lerp(960, 420, up), lerp(1300, 420, up), C.ink);
    if (t >= plan) text("planning", 60, 780, { font: "accent", size: 250, align: "left", color: C.accent });
    for (let i = 0; i < n; i++) text("more", 60, 1040 + i * 200, { font: "poster", caps: true, size: 230, align: "left", color: C.ink, alpha: i === n - 1 ? 1 : 0.3 });
    return;
  }
  ground(C.accent);
  // Three words build a wall; the fourth takes the whole frame from them.
  if (t < hide - 0.03) ["you", "are", "just"].forEach((w, i) => t >= at(w, you + i * 0.15) - 0.04 && text(w, 60, 420 + i * 400, { font: "accent", size: 460, align: "left", max: 940, height: 480, color: C.onAccent }));
  else tall("hiding", 900, 1250, C.onAccent);
  // And then it does what it says.
  const p = inOut(prog(t, hide + 0.2, hide + 0.65));
  rect(0, lerp(H + 20, 760, p), W, H, { fill: C.bg });
}`,
    },
  },

  screens: {
    plan: `The motion style is clean screens: recreated apps, chats, notifications and windows on a calm, light ground, with a cursor or a tap that does something. bg is nearly white or a pale tint, and ink is dark. Each visual is one small task done on one screen from start to finish, with believable contents: what is typed, what is tapped, what changes. The camera goes to where it happens. Between shots the same screen comes back, further along. No bare phone with nothing going on.`,
    scene: `Style, chosen by the person: clean screens. It looks like a product film, not a template:
- One screen, large: a phone() 700 or wider that leaves the frame at the bottom, or a browser() wider than the stage, seen from close by. Contents are specific to the line: real labels, real times, a half-typed sentence. Never grey placeholder bars for the part the line is about.
- Cause and effect: cursor() or a tap goes to a control, the control answers within 2 frames (scale .96), and then the result happens. The camera({zoom,x,y}) moves in on that spot with inOut() before the tap and stays.
- What matters is taken out of the screen: the one card or number lifts off, grows to 900 wide and the rest dims with rgba(255,255,255,.7).
- Calm ground, r 24 to 40, hairlines, one soft shadow, C.accent only on the thing being used. Lettering in font "body". Moves are smooth and exact, without wobble.`,
    example: {
      line: "You type the task and it finds the hour",
      code: `const type = at("type", 0.3), finds = at("finds", 1.4), hour = at("hour", 1.9);
const said = "Call the bank";
function draw(t) {
  const near = inOut(prog(t, 0, type + 0.3)), away = inOut(prog(t, finds - 0.2, finds + 0.35));
  ground(C.bg);
  camera({ zoom: lerp(1, 1.12, near) - away * 0.1, x: W / 2, y: lerp(H / 2, 860, near) + away * 120 }, () => {
    phone(W / 2, 1090, 800, (w, h) => {
      rect(0, 0, w, h, { fill: "#fff" });
      text("Tuesday", 26, 92, { size: 38, font: "body", align: "left", color: "#15181C" });
      rect(20, 128, w - 40, 58, { r: 16, fill: "#F2F3F5", stroke: C.accent, width: 3 });
      const n = Math.floor(clamp((t - type) / 0.045, 0, said.length));
      text(said.slice(0, n) + (Math.floor(t * 3) % 2 ? "|" : " "), 36, 157, { size: 24, font: "body", align: "left", color: "#15181C" });
      for (let i = 0; i < 6; i++) {
        const y = 226 + i * 82;
        text(9 + i + ":00", 24, y, { size: 18, font: "body", align: "left", color: "#8A9099" });
        line([[80, y], [w - 20, y]], { color: "#E6E8EC", width: 2 });
        if (i !== 3) rect(84, y + 8, w - 108, 62, { r: 12, fill: "#EEF0F3" });
        if (i !== 3) text(["Stand-up", "Design review", "Lunch with Sam", "", "Write proposal", "School run"][i], 98, y + 39, { size: 20, font: "body", align: "left", color: "#5C636E" });
      }
      const p = out(prog(t, finds, finds + 0.35));
      if (p > 0) group(lerp(w / 2, 84 + (w - 108) / 2, p), lerp(157, 226 + 3 * 82 + 39, p), { scale: 1 + 0.06 * (1 - spring(t - hour, 20)) }, () => {
        rect(-(w - 108) / 2, -31, w - 108, 62, { r: 12, fill: C.accent, shadow: 18 });
        text(said, -(w - 108) / 2 + 14, 0, { size: 22, font: "body", align: "left", color: C.onAccent });
      });
    });
  });
}`,
    },
  },

  paper: {
    plan: "The motion style is paper cut-outs: layered flat shapes with a hard offset shadow, in a warm limited palette, sliding and folding in like a pop-up book. One place is built up through the whole reel, in layers: far hills or walls, the middle, and what is near. Each visual says what folds up, what slides in front of it, and what the thing does there.",
    scene: `Style, chosen by the person: paper cut-outs. Every shape is flat with a hard offset copy of itself in rgba(0,0,0,.22), 14 right and 18 down, and slightly irregular edges made with path(). At least four layers of depth that move at different speeds, layers overlap like a pop-up book; things fold up from the ground with sy from 0 to 1, slide in from the edges, tilt a little and settle. Move by step(t) so that it looks moved by hand. ground(...,{kind:"paper",grid:false}). No outlines, no soft shadows. Objects are built from three to eight pieces, not from one icon.`,
    example: {
      line: "Plant it once and it feeds you for years",
      code: `const once = at("once", 0.5), feeds = at("feeds", 1.2);
function cut(d, x, y, fill, o = {}) {
  path(d, x + 14, y + 18, { ...o, fill: "rgba(0,0,0,.22)" });
  path(d, x, y, { ...o, fill });
}
function draw(t) {
  const k = step(t), grow = out(prog(k, once, once + 0.7));
  ground(C.bg, { kind: "paper", grid: false });
  cut("M-190 -10C-190 -120 -90 -190 0 -190S190 -110 190 0 100 190 0 188 -188 100 -190 -10Z", 800, 520 - k * 8, C.accent);
  cut("M-700 420L-420 -60L-180 130L120 -190L430 90L700 -40V420Z", 540 - k * 6, 1050, C.alt);
  group(540, 1330, { sy: grow, sx: 0.7 + grow * 0.3 }, () => {
    cut("M-34 0L-22 -430L26 -430L40 0Z", 0, 0, "#7A4A2B");
    cut("M-300 -20C-330 -190 -150 -240 -120 -330C-20 -430 150 -390 170 -270C320 -240 330 -70 240 -10C120 70 -190 70 -300 -20Z", 0, -470, "#3F7D4E");
    for (let i = 0; i < 7; i++) {
      const p = spring(k - feeds - i * 0.1, 18, 0.55);
      if (p > 0) cut("M-46 -6C-46 -52 46 -52 46 -4S20 48 0 46 -46 34 -46 -6Z", -200 + rnd(i + 2) * 420, -700 + rnd(i + 20) * 260, C.pop, { scale: p });
    }
  });
  cut("M-700 40C-380 -60 -120 50 200 -20S520 -30 700 10V700H-700Z", 540, 1360, "#C98B4E");
  cut("M-700 40C-400 -10 -160 70 160 10S520 60 700 0V600H-700Z", 540 + k * 8, 1560, "#8F5A30");
}`,
    },
  },

  sketch: {
    plan: "The motion style is hand-drawn: a marker explaining something on paper. Lines draw themselves as the words are said, and the drawing keeps growing: arrows, underlines, simple objects, short handwritten labels. bg is a paper white, ink is nearly black, and pop is one marker colour. Each visual is one diagram or little drawing that ends up explaining the line by itself: what is drawn first, what is added on which word, and what gets circled or crossed out.",
    scene: `Style, chosen by the person: hand-drawn. ground(C.bg,{kind:"paper",grid:false}); everything is a marker line of width 8 to 14 that draws itself with line({p,curve:true}), scribble() or path() strokes, a little uneven using rnd(); few flat fills, C.pop as the one marker colour. Redraw the wobble about 6 times a second with rnd(Math.floor(t*6)+i), at most 3 pixels. The drawing explains: two things and what is between them, a before and an after, a loop that closes, a scale that tips. It grows in the order it is spoken, fills at least 900 by 900, and is finished by one mark in C.pop. Labels are at most 3 words, 60 to 100 large. No typed panels, no icons, no rounded boxes.`,
    example: {
      line: "Work grows until it fills the time you give it",
      code: `const grows = at("grows", 0.4), fills = at("fills", 1), time = at("time", 1.4);
const j = (i, t) => (rnd(Math.floor(t * 6) * 13 + i) - 0.5) * 5;
function box(x, y, w, h, t, o) {
  line([[x + j(1, t), y + j(2, t)], [x + w + j(3, t), y + j(4, t)], [x + w + j(5, t), y + h + j(6, t)], [x + j(7, t), y + h + j(8, t)], [x - 6, y - 14]], o);
}
function draw(t) {
  ground(C.bg, { kind: "paper", grid: false });
  box(150, 620, 780, 760, t, { color: C.ink, width: 13, p: t < 0.1 ? 1 : 1 });
  const p = out(prog(t, grows, fills + 0.5));
  const r = lerp(70, 372, p);
  line(Array.from({ length: 19 }, (_, i) => [540 + Math.cos(i * 0.35) * (r + j(i, t) * 2), 1000 + Math.sin(i * 0.35) * (r + j(i + 30, t) * 2)]), { color: C.pop, width: 14, curve: true });
  for (let i = 0; i < 12; i++) line([[540 - r * 0.7 + i * r * 0.12, 1000 - r * 0.55 + j(i, t)], [540 - r * 0.75 + i * r * 0.12 + 20, 1000 + r * 0.6]], { color: C.pop, width: 7, alpha: 0.55 });
  text("work", 540, 1000, { size: lerp(80, 240, p), color: C.ink });
  if (t > time) {
    text("two hours? two weeks?", 540, 470, { size: 96, color: C.ink });
    scribble("arrow", 240, 510, 70, 90, { p: prog(t, time + 0.2, time + 0.5), color: C.ink, t });
  }
  scribble("underline", 540, 1460, 700, 60, { p: prog(t, time + 0.4, time + 0.8), t });
}`,
    },
  },

  story: {
    plan: "The motion style is a character story: the hero lives through what the lines say, scene after scene, like a small cartoon with objects and places. Each visual is one moment with a want and an obstacle: where they are, what they are holding, what goes wrong on which word, and how their face changes. The place has at least three objects that belong to it. Alternate wide shots with one very near, such as only the hands or only the eyes.",
    scene: "Style, chosen by the person: a character story. The hero is in the picture, doing or feeling what the line says in a place with depth: something near that is cropped by the frame, the hero in the middle, a wall or street behind. Three to five telling objects, built with real detail. Mood and arms change on the word that causes it, and an object reacts too: it falls, rings, fills up, breaks. The camera is wide, then cuts close for the feeling.",
    example: {
      line: "By Tuesday my whole plan was gone",
      code: `const day = at("Tuesday", 0.3), gone = at("gone", 1.3);
function draw(t) {
  const close = t > gone;
  camera(close ? { zoom: 1.5 + (t - gone) * 0.05, x: 470, y: 860 } : { zoom: 1 + t * 0.03 }, () => {
    rect(-200, -200, W + 400, H + 400, { fill: C.bg });
    rect(-200, 1330, W + 400, 900, { fill: C.alt });
    group(790, 560, { rotate: 0.02 }, () => {
      rect(-210, -270, 420, 540, { fill: "#FFFDF7", shadow: 24 });
      rect(-210, -270, 420, 90, { fill: C.pop });
      text("Tuesday", 0, -225, { size: 62, color: "#FFFFFF", scale: 1 + 0.12 * (1 - spring(t - day, 20)) });
      for (let i = 0; i < 6; i++) {
        rect(-170, -140 + i * 62, 34, 34, { stroke: "#17150F", width: 5 });
        rect(-115, -132 + i * 62, 150 + rnd(i) * 110, 16, { fill: "#B9B2A4" });
        scribble("strike", 0, -124 + i * 62, 360, 30, { p: prog(t, gone + i * 0.06, gone + 0.15 + i * 0.06), color: C.pop, width: 10 });
      }
    });
    person(430, 1440, 1000, { t, talk: loud(t), mood: close ? "shock" : "calm", arms: close ? "up" : "down", look: close ? 1 : 0, hair: "bun", skin: 3, top: "#2E7D6B" });
    rect(-60, 1400, W + 120, 900, { fill: "#7A3A2A" });
    const tip = inOut(prog(t, gone, gone + 0.35));
    group(860, 1400, { rotate: tip * 1.5 }, () => {
      rect(-65, -150, 130, 150, { r: 16, fill: "#FFFDF7" });
      circle(74, -80, 34, { stroke: "#FFFDF7", width: 16 });
    });
    if (tip > 0) path("M0 0C60 -30 190 -20 230 10S120 50 40 40 -30 20 0 0Z", 890, 1392, { fill: "#5A3420", scale: tip });
  });
}`,
    },
  },
};

/** What a scene may borrow from a style when it is only allowed to point things out. */
export const LIGHT_TOUCH: Partial<Record<Motion, string>> = {
  news: "Made of evidence: one small card() of what is named, or a receipt(), up to 420 wide, beside the head, there for a second.",
  essay: "One word in font \"accent\" in C.accent, or one small card() with edge 5.",
  collage: "Made of paper and marker: a strip() with one word, a small print() or cutout(), a scribble() round something. Each comes with land().",
  docu: "Made of evidence: one word in font \"accent\" with a shadow, a small torn() note in C.alt, a scribble(\"underline\"). Nothing bounces.",
  poster: "Flat and exact: one figure or word in font \"poster\" at the edge, a hard bar that slides in and out.",
  type: "One word in font \"poster\", large, that acts out what it says.",
  sketch: "Only marker: scribble() and line({p}) in C.pop.",
};
