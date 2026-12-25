import { NotebookTemplate } from "./NotebookTemplate";

export const metadata = { title: "Notebook Template — Built to Compete" };

export default function NotebookTemplatePage() {
  return (
    <div className="mx-auto max-w-6xl px-5 py-12">
      <h1 className="text-3xl font-semibold sm:text-4xl">
        Engineering Notebook
      </h1>

      <div className="mt-8">
        <NotebookTemplate />
      </div>
    </div>
  );
}
