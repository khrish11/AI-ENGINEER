"use client";

import * as React from "react";
import Link from "next/link";
import dynamic from "next/dynamic";

const Map3D = dynamic(() => import("./spatial-map-3d"), { ssr: false });

export interface SpatialPhase {
  slug: string;
  number: number;
  title: string;
  lessonCount: number;
  status: "completed" | "current" | "started" | "upcoming";
}

// Isometric projection of the real phase sequence onto a technical grid.
// Edges encode curriculum order only — not prerequisite edges.
export function SpatialMap({ phases }: { phases: SpatialPhase[] }) {
  const [selected, setSelected] = React.useState<number | null>(null);
  const [use3d, setUse3d] = React.useState(false);
  const [glFailed, setGlFailed] = React.useState(false);
  React.useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const q = window.matchMedia("(min-width: 900px) and (prefers-reduced-motion: no-preference)");
    const update = () => setUse3d(q.matches);
    update();
    q.addEventListener("change", update);
    return () => q.removeEventListener("change", update);
  }, []);
  const cols = 5;
  const nodes = phases.map((phase, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = 60 + col * 132 + (row % 2 === 1 ? 66 : 0);
    const y = 56 + row * 74;
    return { phase, x, y, i };
  });
  const edges = nodes.slice(1).map((n, i) => [nodes[i], n]);
  const sel = selected !== null ? nodes[selected] : null;
  const stroke = "rgb(var(--depth) / .55)";
  const mesh = "rgb(var(--accent-cyan))";
  const action = "rgb(var(--action))";
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      {use3d && !glFailed ? (
        <div className="relative">
          <Map3D phases={phases} selected={selected} onSelect={setSelected}
            onUnavailable={() => setGlFailed(true)} />
          <p className="absolute bottom-2 left-3 font-mono text-[10px] text-muted-foreground">SEQUENCE EDGES · NOT PREREQUISITES — drag to orbit, scroll to zoom, click a node</p>
        </div>
      ) : (
      <div className="rounded-lg border border-border bg-surface/50 p-3 overflow-x-auto" role="region" tabIndex={0}
        aria-label="Spatial map of the curriculum sequence. Edges show phase order, not prerequisites. Use the adjacent list to select a phase.">
        <svg viewBox="0 0 700 340" className="min-w-[540px] w-full h-auto">
          {[-1, 0, 1, 2, 3, 4].map((r) => (
            <line key={`h${r}`} x1={30} y1={56 + r * 74} x2={680} y2={56 + r * 74} stroke={stroke} strokeWidth={0.5} />
          ))}
          {edges.map(([a, b], i) => (
            <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
              stroke={a.phase.status === "completed" && b.phase.status === "completed" ? mesh : stroke}
              strokeWidth={1.4} strokeDasharray={b.phase.status === "upcoming" ? "3 4" : undefined} />
          ))}
          {nodes.map(({ phase, x, y, i }) => {
            const st = phase.status;
            const isSel = selected === i;
            const fill = st === "completed" ? mesh : st === "current" ? action : "rgb(var(--surface))";
            return (
              <g key={phase.slug}>
                <line x1={x} y1={y} x2={x} y2={y + 26} stroke={stroke} strokeWidth={0.8} />
                <circle cx={x} cy={y} r={isSel ? 15 : st === "current" ? 13 : 10}
                  fill={fill} stroke={isSel || st === "current" ? action : st === "completed" ? mesh : stroke}
                  strokeWidth={isSel ? 3 : 1.5} opacity={st === "upcoming" ? 0.55 : 1} />
                <text x={x} y={y - 22} textAnchor="middle" fontSize={11} fontFamily="ui-monospace,monospace"
                  fill="rgb(var(--muted-foreground))">{String(phase.number).padStart(2, "0")}</text>
              </g>
            );
          })}
        </svg>
      </div>
      )}
      <div className="space-y-3">
        <ol className="grid grid-cols-2 gap-1.5 lg:grid-cols-1 max-h-72 overflow-y-auto pr-1" aria-label="Select a phase on the map">
          {nodes.map(({ phase, i }) => (
            <li key={phase.slug}>
              <button type="button" aria-pressed={selected === i} onClick={() => setSelected(i)}
                className={`w-full rounded-md border px-2.5 py-1.5 text-left text-xs min-h-11 ${
                  selected === i ? "border-accent-cyan bg-accent-cyan/10 text-foreground" : "border-border bg-surface text-muted-foreground hover:text-foreground"}`}>
                <span className="font-mono text-[10px] text-accent-cyan">{String(phase.number).padStart(2, "0")}</span>{" "}
                {phase.title}
              </button>
            </li>
          ))}
        </ol>
        <div className="rounded-lg border border-border bg-card p-3" aria-live="polite">
          {sel ? (
            <>
              <p className="text-xs font-semibold uppercase tracking-wide text-accent-cyan">
                {sel.phase.status === "completed" ? "Completed" : sel.phase.status === "current" ? "Current phase" : sel.phase.status === "started" ? "In progress" : "Upcoming"}
              </p>
              <h3 className="mt-1 text-sm font-semibold text-foreground">{sel.phase.title}</h3>
              <p className="mt-1 text-xs text-muted-foreground">{sel.phase.lessonCount} lessons · sequence position {sel.i + 1} of {nodes.length}</p>
              <Link href={`/curriculum/${sel.phase.slug}`}
                className="mt-2.5 inline-flex min-h-11 items-center rounded-lg bg-action px-3 text-sm font-semibold text-action-foreground">
                Open phase →
              </Link>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">Select a phase node or list item to see its status and open it. Edges encode sequence order only.</p>
          )}
        </div>
      </div>
    </div>
  );
}
