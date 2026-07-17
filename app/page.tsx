import type { Metadata } from "next";
import { FlipLab } from "./FlipLab";

export const metadata: Metadata = {
  title: "Simulation — Deterministic Flip Lab",
  description: "Set a coin's initial state and watch a deterministic 3D classical-mechanics solver predict its final face.",
};

export default function Home() {
  return <FlipLab />;
}
