import type { Metadata } from "next";
import { WordSearch } from "./WordSearch";

export const metadata: Metadata = {
  title: "Word list — Built to Compete",
  description: "What robotics words mean at the workbench, from alliance to traction wheel.",
};

export default function WordsPage() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-10 sm:py-14">
      <h1 className="text-3xl font-semibold sm:text-4xl">Word list</h1>
      <p className="club-lead mt-3">What each word means at the workbench.</p>
      <WordSearch />
    </div>
  );
}
