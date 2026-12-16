import type { ReactNode } from "react";
import type { ProjectDefinition } from "@/lib/projects/schema";

// Original procedural SVG artwork per project family. Static by default —
// no GPU context, theme-aware via RGB-triplet tokens.
type ArtKind = "network" | "vectors" | "pipeline" | "infra";

function kindFor(project: ProjectDefinition): ArtKind {
  const hay = [project.slug, project.title, ...project.skills, ...project.relevantTracks]
    .join(" ")
    .toLowerCase();
  if (/attention|transformer|model|neural|train|llm|fine-tun/.test(hay)) return "network";
  if (/vector|rag|retriev|search|embed|index/.test(hay)) return "vectors";
  if (/data|pipeline|etl|eval|preprocess|feature/.test(hay)) return "pipeline";
  return "infra";
}

const mesh = "rgb(var(--depth))";
const ink = "rgb(var(--foreground))";
const line = "rgb(var(--border))";
const amber = "rgb(var(--action))";

const ART: Record<ArtKind, ReactNode> = {
  network: (
    <>
      <g stroke={mesh} fill="none" opacity={0.45}>
        <path d="M40 38L100 25L170 40M40 38L100 70L170 40M40 70L100 25L170 70M40 70L100 70L170 70M40 102L100 115L170 102M40 102L100 70L170 102M100 25L170 102M100 115L170 40" />
      </g>
      <g fill="rgb(var(--card))" stroke={mesh} strokeWidth={1.6}>
        {[38, 70, 102].map((y) => <circle key={y} cx={40} cy={y} r={6} />)}
        {[25, 70, 115].map((y) => <circle key={y} cx={100} cy={y} r={6} />)}
        {[40, 70, 102].map((y) => <circle key={y} cx={170} cy={y} r={6} />)}
      </g>
      <path d="M40 70L100 70L170 70" stroke={amber} strokeWidth={2} fill="none" />
      <circle cx={100} cy={70} r={4.5} fill={amber} />
    </>
  ),
  vectors: (
    <>
      <g stroke={line} fill="none">
        <path d="M20 83L110 35L200 83L110 130Z M20 60L110 12L200 60L110 107Z M20 60V83M110 107V130M200 60V83" />
      </g>
      <g fill={mesh}>
        {[[70, 58], [96, 42], [120, 65], [146, 52], [103, 83], [162, 75]].map(([x, y]) => (
          <circle key={`${x}${y}`} cx={x} cy={y} r={4} />
        ))}
      </g>
      <path d="M55 76L120 65L162 75" stroke={amber} fill="none" strokeWidth={2} />
      <circle cx={120} cy={65} r={9} fill="none" stroke={amber} strokeWidth={1.5} />
    </>
  ),
  pipeline: (
    <>
      <g fill="rgb(var(--card))" stroke={mesh} strokeWidth={1.6}>
        {[25, 85, 145].map((x) => <rect key={x} x={x} y={52} width={36} height={36} rx={6} />)}
      </g>
      <path d="M61 70L85 70M121 70L145 70" stroke={ink} strokeWidth={1.4} fill="none" />
      <path d="M61 70L85 70" stroke={amber} strokeWidth={2.2} fill="none" />
      <g stroke={line} fill="none">
        <path d="M30 105L180 105" strokeDasharray="2 5" />
      </g>
      <circle cx={43} cy={70} r={4} fill={mesh} />
      <circle cx={103} cy={70} r={4} fill={mesh} />
      <circle cx={163} cy={70} r={4} fill={amber} />
    </>
  ),
  infra: (
    <>
      <g stroke={line} fill="none">
        {[30, 62, 94].map((y, i) => (
          <path key={i} d={`M30 ${y + 22}L110 ${y}L190 ${y + 22}L110 ${y + 44}Z`} />
        ))}
      </g>
      <g fill={mesh}>
        {[[70, 74], [110, 52], [150, 74], [110, 96]].map(([x, y]) => (
          <circle key={`${x}${y}`} cx={x} cy={y} r={4.5} />
        ))}
      </g>
      <path d="M70 74L110 52L150 74" stroke={mesh} fill="none" strokeWidth={1.2} opacity={0.6} />
      <circle cx={110} cy={74} r={8} fill="none" stroke={amber} strokeWidth={1.6} />
    </>
  ),
};

export function ProjectArt({ project }: { project: ProjectDefinition }) {
  return (
    <svg
      viewBox="0 0 220 140"
      className="mb-3 h-24 w-full rounded-md border border-border/60 bg-surface/60"
      role="img"
      aria-label={`Illustrative technical motif for ${project.title}`}
    >
      {ART[kindFor(project)]}
    </svg>
  );
}
