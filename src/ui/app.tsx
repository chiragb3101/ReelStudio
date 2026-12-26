"use client";

import { useStudio } from "@/state/studio";
import { CutStep } from "./cut";
import { FinishStep } from "./finish";
import { ShootStep } from "./shoot";
import { WriteStep } from "./write";

export function App() {
  const { project } = useStudio();
  const Step = { write: WriteStep, shoot: ShootStep, cut: CutStep, finish: FinishStep }[project.step];
  return <Step />;
}
