import type { Metadata } from "next";
import { FlipLab } from "./FlipLab";

export const metadata: Metadata = {
  title: "Simulation — Deterministic Flip Lab",
  description: "Set a coin's release phase and initial state, inspect every millisecond, and predict its orientation at first contact.",
};

export default function Home() {
  return <FlipLab />;
}
