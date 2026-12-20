import type { Metadata } from "next";
import { CommunityView } from "./CommunityView";

export const metadata: Metadata = { title: "Peer rooms · Steady" };

export default function CommunityPage() {
  return <CommunityView />;
}
