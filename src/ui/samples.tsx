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

/** One small scene per style, written by hand, so people see a style instead of reading about it. */
export const STYLE_SAMPLES: Record<Exclude<Motion, "auto">, string> = {
  type: `function draw(t){ ground("#17150F");
    text("SAY",540,480,{size:520,color:"#FFFFFF",max:1000});
    rect(0,740,W,440,{fill:C.accent}); text("IT",540,970,{size:520,color:C.ink,max:1000});
    text("BIG",540,1460,{size:520,color:"#FFFFFF",max:1000}); }`,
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
    const act = rehearse(code, SETTING, []);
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
