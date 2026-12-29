import { connection } from "next/server";
import type { ComponentType } from "react";
import { analysisMode } from "@/features/intelligence/server";
import type { AnalysisMode } from "@/shared/contracts";
import { LandingPage } from "@/features/workspace";

const Landing: ComponentType<{ mode: AnalysisMode }> = LandingPage;

export default async function Home() {
  await connection();
  return <Landing mode={analysisMode()} />;
}
