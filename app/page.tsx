import type { Metadata } from "next";
import { FlipLab } from "./FlipLab";

export const metadata: Metadata = {
  title: "Simulation — Deterministic Flip Lab",
  description: "Specify a coin's classical initial state, solve its trajectory, and classify its orientation at idealized first contact.",
};

export default function Home() {
  return <FlipLab />;
}
