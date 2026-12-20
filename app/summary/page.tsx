import type { Metadata } from "next";
import { SummaryView } from "./SummaryView";

export const metadata: Metadata = { title: "Coach / clinician summary · Steady" };

export default function SummaryPage() {
  return <SummaryView />;
}
