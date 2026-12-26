"use client";

import { useEffect, useRef } from "react";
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
  const { style } = project;
  const picture = segment.shot.picture ? clips.get(segment.shot.picture) : undefined;
  useEffect(() => {
    let live = true;
    void Promise.all([picture ? openPicture(picture) : null, loadFonts()]).then(([pic]) => {
      const ctx = canvas.current?.getContext("2d");
      if (!live || !ctx) return;
      ctx.setTransform(W / FRAME_W, 0, 0, W / FRAME_W, 0, 0);
      drawFrame(ctx, segment, Math.floor(segment.frames * 0.85), pic, { ...style, captionsOn: false });
    });
    return () => {
      live = false;
    };
  }, [segment, picture, style]);
  return (
    <canvas ref={canvas} width={W} height={(W * 16) / 9} aria-hidden="true" className={`block object-cover ${className}`} />
  );
}
