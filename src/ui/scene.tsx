"use client";

import { useEffect, useRef } from "react";
import { actFor } from "@/core/art";
import { drawFrame } from "@/core/draw";
import { openPicture } from "@/core/media";
import { loadFonts } from "@/core/paint";
import type { Segment } from "@/core/timeline";
import { FRAME_W } from "@/core/types";
import { useStudio } from "@/state/studio";

const W = 216;

/** A made scene as it looks near its end, when everything in it has arrived. */
export function SceneThumb({ segment, className = "" }: { segment: Segment; className?: string }) {
  const { clips, project } = useStudio();
  const canvas = useRef<HTMLCanvasElement>(null);
  const { style, look, language, brief } = project;
  const picture = segment.shot.picture ? clips.get(segment.shot.picture) : undefined;
  useEffect(() => {
    let live = true;
    const at = Math.floor(segment.frames * 0.85);
    const act = actFor(segment, { style, look, language, brief }, clips);
    void Promise.all([picture ? openPicture(picture) : null, act?.frame(at, 0.25) ?? null, loadFonts()]).then(([pic, image]) => {
      const ctx = canvas.current?.getContext("2d");
      if (!live || !ctx) return;
      ctx.setTransform(W / FRAME_W, 0, 0, W / FRAME_W, 0, 0);
      drawFrame(ctx, segment, at, pic, { ...style, captionsOn: false }, { image });
      image?.close();
    });
    return () => {
      live = false;
    };
  }, [segment, picture, style, look, language, brief, clips]);
  return (
    <canvas ref={canvas} width={W} height={(W * 16) / 9} aria-hidden="true" className={`block object-cover ${className}`} />
  );
}
