export type FigureKind = "gradient-descent" | "matrix-transform" | "attention" | "embeddings";

export function figureKindForLesson(lessonSlug: string): FigureKind | null {
  const s = lessonSlug.toLowerCase();
  if (s.includes("gradient") || s.includes("descent") || s.includes("optimiz")) return "gradient-descent";
  if (s.includes("matrix") || s.includes("linear-algebra") || s.includes("transform")) return "matrix-transform";
  if (s.includes("attention") || s.includes("transformer")) return "attention";
  if (s.includes("embedding") || s.includes("vector") || s.includes("rag") || s.includes("retriev")) return "embeddings";
  return null;
}
