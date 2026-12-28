"use client";

import { useEffect, useRef } from "react";
import { rehearse } from "@/core/art";
import { DEFAULT_LOOK } from "@/core/look";
import { heroOptions } from "@/core/setup";
import type { Setting } from "@/core/stage";
import { FRAME_H, FRAME_W, type Hero, type Motion } from "@/core/types";

const SECONDS = 3;
const SCALE = 0.25;
const SETTING: Setting = {
  w: FRAME_W,
  h: FRAME_H,
  seconds: SECONDS,
  words: [],
  levels: Array.from({ length: SECONDS * 30 }, () => 0),
  colours: { ...DEFAULT_LOOK, bg: "#FFDC32", alt: "#FFFDF7", ink: "#17150F", pop: "#E4572E", accent: "#FFDC32", onAccent: "#17150F" },
  type: "condensed",
  safe: { x: 60, y: 60, w: 960, h: 1800 },
  band: null,
  solid: true,
  locale: "en-US",
};

/** One small scene per style, written by hand, so people see a style instead of reading about it. The tile shows y 285 to 1635. */
export const STYLE_SAMPLES: Record<Exclude<Motion, "auto">, string> = {
  news: `const pics=[(w,h)=>{ rect(0,0,w,h,{fill:"#9EC4DB"}); rect(0,h*.72,w,h,{fill:"#4F6470"}); for(let i=0;i<4;i++) rect(90+i*190,h*(.2+rnd(i+3)*.22),130,h,{fill:"#2E3C45"}); }];
    function draw(t){ ground("#0E1116"); card(pics[0],540,1080,960,640,{r:44}); receipt(t,"The factory shut overnight",540,650,960,{hi:"shut overnight",when:-1,size:120});
    rect(230,1450,620,140,{r:30,fill:"#F5B324"}); text("and nobody",540,1520,{size:96,font:"body",color:"#17150F"}); }`,
  essay: `function draw(t){ const g=(w,h)=>{ rect(0,0,w,h,{fill:"#E8A15C"}); circle(w*.64,h*.36,h*.13,{fill:"#FFE3B0"}); path("M-700 0L-340 -260L-60 -60L240 -330L700 40V900H-700Z",w/2,h*.62,{fill:"#7B4A3A"}); path("M-700 60L-200 -120L260 40L700 -80V900H-700Z",w/2,h*.78,{fill:"#3A2A2A"}); };
    g(W,H); rect(0,0,W,H,{fill:"rgba(20,12,10,.6)"}); text("Where the",540,430,{size:110,font:"body",color:"#FFFFFF"}); text("smoke begins",540,590,{size:150,font:"accent",color:"#FFC861",max:1000,height:200}); card(g,540,1140,820,860,{r:10,edge:10}); }`,
  collage: `function draw(t){ ground("#F1EFE9",{kind:"paper"});
    torn(470,1230,1020,700,{fill:"#F5B324",seed:4,rough:34}); torn(120,1600,460,280,{fill:"#17150F",seed:9});
    group(600,1130,{rotate:-.06},()=>{ rect(-250,-380,500,760,{fill:"#FBFAF6",shadow:40}); for(let i=0;i<9;i++) rect(-195,-290+i*68,240+rnd(i)*150,20,{fill:"#1A1815"}); });
    text("All of it",80,400,{size:150,font:"body",align:"left",color:"#17150F"}); strip("changed",430,610,{size:260,fill:"#17150F",rotate:-.02});
    strip("same results",560,1560,{size:170,fill:"#E03A2A",rotate:-.05}); scribble("circle",640,1010,560,300,{p:1,color:"#E03A2A",width:20,t}); }`,
  docu: `function draw(t){ ground("#12100E",{kind:"film",t});
    group(640,520,{rotate:.06},()=>{ rect(-330,-250,660,500,{fill:"#E9E1D0"}); rect(-300,-220,600,440,{fill:"#4A4338"}); path("M-300 220V40L-190 -40L-90 40V-120H30V60L130 -30L300 90V220Z",0,0,{fill:"#17130F"}); });
    group(500,1150,{rotate:-.04},()=>{ torn(0,0,900,800,{fill:"#EFE6D2",seed:6,dots:false,rough:14}); rect(-350,-235,690,150,{fill:"#F5B324"});
      text("One night",0,-160,{size:190,font:"accent",color:"#1B1712",max:680}); for(let i=0;i<18;i++) rect(-380+(i%3)*262,20+Math.floor(i/3)*52,190+rnd(i)*45,18,{fill:"rgba(27,23,18,.35)"}); });
    scribble("circle",500,1000,860,270,{p:1,color:"#D8412F",width:16,t}); grain(t,.3); }`,
  poster: `function draw(t){ ground("#E5391F"); rect(0,0,W,1010,{fill:"#F4F1E8"});
    text("40%",60,665,{font:"poster",size:560,align:"left",color:"#E5391F",max:960,height:620});
    for(let i=0;i<50;i++) rect(60+(i%10)*97,1080+Math.floor(i/10)*97,82,82,{fill:i<20?"#F4F1E8":"rgba(0,0,0,.22)"}); }`,
  type: `function draw(t){ ground("#17150F");
    group(60,590,{sy:1.3},()=>text("STOP",0,0,{font:"poster",size:420,align:"left",color:"#FFFFFF",max:960}));
    text("planning",60,980,{font:"accent",size:260,align:"left",color:C.accent,max:960});
    for(let i=0;i<4;i++) text("MORE",60,1220+i*200,{font:"poster",size:240,align:"left",color:"#FFFFFF",alpha:i===3?1:.3}); }`,
  screens: `function draw(t){ ground("#EEF1F5");
    phone(540,980,760,(w,h)=>{ rect(0,0,w,h,{fill:"#FFFFFF"}); text("Today",28,100,{size:44,align:"left",color:C.ink,font:"body"});
      for(let i=0;i<5;i++){ rect(24,150+i*112,w-48,92,{r:22,fill:i===1?C.accent:"#F3F4F6"}); circle(70,196+i*112,18,{fill:i===1?C.ink:"#C9CDD4"}); rect(108,182+i*112,180-i*18,28,{r:14,fill:i===1?C.ink:"#C9CDD4"}); } });
    cursor(690,930,0); }`,
  paper: `function cut(d,x,y,f){ path(d,x+16,y+22,{fill:"rgba(0,0,0,.22)"}); path(d,x,y,{fill:f}); }
    function draw(t){ ground("#8FC7C2");
    cut("M-210 -205L190 -220L215 200L-200 215Z",700,560,C.accent);
    cut("M-560 260L-330 -240L-90 90L130 -330L560 260Z",540,1240,"#2F6F6A");
    cut("M-560 220L-250 -110L60 60L300 -170L560 220V520H-560Z",540,1560,"#FFFDF7");
    cut("M-130 60L0 -170L140 70L120 260L-110 250Z",380,1290,C.pop); }`,
  sketch: `function draw(t){ ground("#FFFDF7"); const o={color:C.ink,width:16,curve:true,p:1};
    line([[300,1180],[318,760],[540,560],[770,770],[784,1180]],o); line([[290,1190],[540,1202],[800,1184]],o);
    line([[470,1190],[476,980],[540,930],[612,985],[610,1188]],o); line([[150,1210],[430,1222],[940,1204]],{...o,curve:false});
    line([[250,1420],[520,1388],[860,1430]],{...o,color:C.pop,width:22}); line([[830,420],[900,360],[960,430],[890,490],[828,424]],{...o,color:C.pop}); }`,
  story: `function draw(t){ ground("#F4B79C"); rect(0,1380,W,540,{fill:"#C9654A"});
    rect(660,420,280,360,{r:16,fill:"#FFFDF7"}); rect(690,450,220,300,{r:8,fill:"#8FC7C2"});
    person(460,1440,900,{t,mood:"happy",arms:"phone",hair:"bun",skin:3,top:"#2E7D6B"});
    rect(90,1400,900,70,{r:20,fill:"#7A3A2A"}); }`,
};

export const heroSample = (h: Hero) => `function draw(t){ ground("#EFECE4"); person(540,1920,1180,{t,mood:"happy",...${heroOptions(h)}}); }`;

/** A frame of a scene, drawn on the same sealed stage as the ones in the reel. */
export function Sample({ code, tall = true, className = "" }: { code: string; tall?: boolean; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const width = FRAME_W * SCALE;
  const height = (tall ? FRAME_H : FRAME_W * 1.25) * SCALE;
  useEffect(() => {
    let live = true;
    const act = rehearse(code, SETTING, new Map());
    void act.frame(Math.floor(SECONDS * 30 * 0.6), SCALE).then((image) => {
      // From the bottom up: a character stands there.
      if (live && image) canvas.current?.getContext("2d")?.drawImage(image, 0, height - image.height);
      image?.close();
      act.drop();
    });
    return () => {
      live = false;
    };
  }, [code, height]);
  return <canvas ref={canvas} width={width} height={height} aria-hidden="true" className={`block w-full bg-rule ${className}`} />;
}
