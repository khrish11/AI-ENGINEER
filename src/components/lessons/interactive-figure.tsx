"use client";

import * as React from "react";

// Deterministic, locally-computed supplemental figures. Pure math only —
// no model inference, no curriculum or completion changes.
export type FigureKind = "gradient-descent" | "matrix-transform" | "attention" | "embeddings";

export function figureKindForLesson(lessonSlug: string): FigureKind | null {
  const s = lessonSlug.toLowerCase();
  if (s.includes("gradient") || s.includes("descent") || s.includes("optimiz")) return "gradient-descent";
  if (s.includes("matrix") || s.includes("linear-algebra") || s.includes("transform")) return "matrix-transform";
  if (s.includes("attention") || s.includes("transformer")) return "attention";
  if (s.includes("embedding") || s.includes("vector") || s.includes("rag") || s.includes("retriev")) return "embeddings";
  return null;
}

const W = 560, H = 240, PAD = 30;

function polyline(points: number[][]) {
  return points.map((p) => p.map((v) => v.toFixed(1)).join(",")).join(" ");
}

function GradientDescentFigure() {
  const [lr, setLr] = React.useState(0.15);
  const [start, setStart] = React.useState(2.4);
  const [steps, setSteps] = React.useState(8);
  const reset = () => { setLr(0.15); setStart(2.4); setSteps(8); };
  // L(w) = w^2, w <- w - 2ηw — computed locally.
  const xs = Array.from({ length: 121 }, (_, i) => -3 + (i * 6) / 120);
  const toXY = (w: number) => [PAD + ((w + 3) / 6) * (W - 2 * PAD), H - PAD - (w * w / 9) * (H - 2 * PAD - 10)];
  const curve = xs.map((w) => toXY(w));
  const iterates: number[][] = [];
  let w = start;
  for (let i = 0; i <= steps; i++) { iterates.push(toXY(w)); w = w - 2 * lr * w; }
  const final = iterates[iterates.length - 1];
  const finalW = Math.abs((final[0] - PAD) / (W - 2 * PAD) * 6 - 3);
  const diverged = Math.abs(1 - 2 * lr) >= 1;
  return (
    <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_13rem]">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto rounded-lg border border-border bg-surface/60" role="img"
        aria-label={`Quadratic loss L(w) = w squared with ${steps} gradient descent steps at learning rate ${lr}. Final weight ${finalW.toFixed(2)}.`}>
        {curve.length > 1 && <polyline points={polyline(curve)} fill="none" stroke="var(--accent-cyan, #52b9b4)" strokeWidth={2} />}
        {iterates.length > 1 && <polyline points={polyline(iterates)} fill="none" stroke="var(--action, #f4bd62)" strokeWidth={2} strokeDasharray="4 3" />}
        {iterates.map((p, i) => (
          <circle key={i} cx={p[0]} cy={p[1]} r={i === iterates.length - 1 ? 6 : 3.5}
            fill={i === iterates.length - 1 ? "var(--action, #f4bd62)" : "var(--surface, #211f19)"}
            stroke="var(--action, #f4bd62)" strokeWidth={1.5} />
        ))}
      </svg>
      <div className="space-y-3 text-xs">
        <p className="font-mono text-foreground">L(w) = w² · w ← w − 2ηw</p>
        {([["Learning rate η", lr, setLr, 0.01, 0.49, 0.01], ["Initial w₀", start, setStart, -3, 3, 0.1], ["Steps", steps, setSteps, 1, 15, 1]] as const).map(([label, val, set, min, max, step]) => (
          <label key={label} className="block space-y-1 text-muted-foreground">
            <span className="flex justify-between"><span>{label}</span><output className="font-mono text-foreground">{val}</output></span>
            <input type="range" min={min} max={max} step={step} value={val} onChange={(e) => set(Number(e.target.value))}
              aria-label={label} className="w-full accent-[var(--action)]" />
          </label>
        ))}
        <button type="button" onClick={reset} className="min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm font-medium text-foreground hover:border-accent-cyan">Reset parameters</button>
        <p className="text-muted-foreground" aria-live="polite">
          {diverged ? "η ≥ 0.5 — iterates do not converge; increase step size reduces weight." : `After ${steps} steps w ≈ ${finalW.toFixed(3)} — computed locally from the formula shown.`}
        </p>
      </div>
    </div>
  );
}

function MatrixTransformFigure() {
  const [angle, setAngle] = React.useState(35);
  const rad = (angle * Math.PI) / 180;
  const m = [Math.cos(rad), -Math.sin(rad), Math.sin(rad), Math.cos(rad)];
  const apply = (x: number, y: number) => [m[0] * x + m[1] * y, m[2] * x + m[3] * y];
  const cx = W / 2, cy = H / 2, s = 60;
  const pt = (v: number[]) => [cx + v[0] * s, cy - v[1] * s];
  const square = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([x, y]) => pt(apply(x, y)));
  const axes = [-2, -1, 0, 1, 2].flatMap((g) => [
    [pt([g, -2]), pt([g, 2])], [pt([-2, g]), pt([2, g])],
  ]);
  return (
    <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_13rem]">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto rounded-lg border border-border bg-surface/60" role="img"
        aria-label={`Unit square rotated by ${angle} degrees via a 2 by 2 rotation matrix.`}>
        {axes.map((l, i) => <line key={i} x1={l[0][0]} y1={l[0][1]} x2={l[1][0]} y2={l[1][1]} stroke="rgb(var(--depth) / .4)" strokeWidth={0.7} />)}
        {[[0, 0, 1, 0], [0, 0, 0, 1]].map(([x1, y1, x2, y2], i) => {
          const a = pt([x1, y1]), b = pt([x2, y2]);
          return <line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="var(--muted-foreground,#beb6a6)" strokeWidth={1.2} />;
        })}
        <polygon points={polyline(square)} fill="rgb(var(--depth) / .25)" stroke="var(--accent-cyan, #52b9b4)" strokeWidth={2} />
        <circle cx={square[1][0]} cy={square[1][1]} r={5} fill="var(--action, #f4bd62)" />
      </svg>
      <div className="space-y-3 text-xs">
        <p className="font-mono text-foreground">R(θ) = [[cosθ, −sinθ], [sinθ, cosθ]]</p>
        <label className="block space-y-1 text-muted-foreground">
          <span className="flex justify-between"><span>Rotation θ</span><output className="font-mono text-foreground">{angle}°</output></span>
          <input type="range" min={0} max={360} step={5} value={angle} onChange={(e) => setAngle(Number(e.target.value))}
            aria-label="Rotation angle" className="w-full accent-[var(--action)]" />
        </label>
        <button type="button" onClick={() => setAngle(35)} className="min-h-11 w-full rounded-lg border border-border bg-surface px-3 text-sm font-medium text-foreground hover:border-accent-cyan">Reset parameters</button>
        <p className="text-muted-foreground" aria-live="polite">Basis vectors rotate rigidly — lengths and angles are preserved (orthogonal matrix).</p>
      </div>
    </div>
  );
}

function AttentionFigure() {
  const tokens = ["the", "agent", "reads", "the", "tool", "output"];
  const [focus, setFocus] = React.useState(1);
  // Deterministic toy weights: softmax of a fixed relevance kernel — an
  // illustration of attention weighting, not a model's real scores.
  const scores = tokens.map((_, j) => Math.exp(-Math.abs(j - focus) * 0.9 + (j === focus ? 0.8 : 0)));
  const total = scores.reduce((a, b) => a + b, 0);
  const weights = scores.map((v) => v / total);
  const cellW = (W - 2 * PAD) / tokens.length;
  return (
    <div className="space-y-3">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto rounded-lg border border-border bg-surface/60" role="img"
        aria-label={`Illustrative attention weights when attending to "${tokens[focus]}".`}>
        {tokens.map((t, j) => (
          <g key={j}>
            <rect x={PAD + j * cellW} y={H - PAD - weights[j] * (H - 2 * PAD - 30)} width={cellW - 8}
              height={weights[j] * (H - 2 * PAD - 30)} rx={4}
              fill={j === focus ? "var(--action, #f4bd62)" : "var(--accent-cyan, #52b9b4)"} opacity={j === focus ? 1 : 0.55} />
            <text x={PAD + j * cellW + (cellW - 8) / 2} y={H - PAD + 16} textAnchor="middle" fontSize={12}
              fill="var(--foreground, #f6f1e7)">{t}</text>
            <text x={PAD + j * cellW + (cellW - 8) / 2} y={H - PAD - weights[j] * (H - 2 * PAD - 30) - 6}
              textAnchor="middle" fontSize={10} fontFamily="ui-monospace,monospace" fill="var(--muted-foreground,#beb6a6)">{weights[j].toFixed(2)}</text>
          </g>
        ))}
      </svg>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Attend to token">
        {tokens.map((t, j) => (
          <button key={j} type="button" aria-pressed={focus === j} onClick={() => setFocus(j)}
            className={`min-h-11 rounded-md border px-3 text-sm ${focus === j ? "border-accent-cyan bg-accent-cyan/10 text-foreground" : "border-border bg-surface text-muted-foreground"}`}>
            {t}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted-foreground" aria-live="polite">Illustrative softmax weights sum to 1.0 — real models compute QKᵀ scores per head.</p>
    </div>
  );
}

function EmbeddingsFigure() {
  const clusters = [
    { label: "optimizers", pts: [[70, 60], [95, 82], [62, 95], [110, 60], [88, 45]], c: "var(--accent-cyan,#52b9b4)" },
    { label: "attention", pts: [[300, 90], [330, 70], [315, 120], [350, 95]], c: "var(--action,#f4bd62)" },
    { label: "serving", pts: [[180, 190], [215, 170], [200, 210], [165, 170]], c: "var(--muted-foreground,#beb6a6)" },
  ] as const;
  const q = [292, 150];
  const nearest = clusters[1].pts.reduce((a, b) => (Math.hypot(b[0] - q[0], b[1] - q[1]) < Math.hypot(a[0] - q[0], a[1] - q[1]) ? b : a));
  return (
    <div className="space-y-2">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto rounded-lg border border-border bg-surface/60" role="img"
        aria-label="Illustrative embedding space with three semantic clusters and a query point nearest to the attention cluster.">
        {clusters.map((cl) => cl.pts.map((p, i) => (
          <circle key={`${cl.label}${i}`} cx={p[0]} cy={p[1]} r={7} fill={cl.c} opacity={0.8} />
        )))}
        <line x1={q[0]} y1={q[1]} x2={nearest[0]} y2={nearest[1]} stroke="var(--action,#f4bd62)" strokeWidth={1.6} strokeDasharray="4 3" />
        <circle cx={q[0]} cy={q[1]} r={9} fill="none" stroke="var(--action,#f4bd62)" strokeWidth={2.5} />
        <text x={q[0] + 14} y={q[1] - 8} fontSize={11} fontFamily="ui-monospace,monospace" fill="var(--foreground,#f6f1e7)">query</text>
        {clusters.map((cl) => (
          <text key={cl.label} x={cl.pts[0][0]} y={cl.pts[0][1] - 16} fontSize={11} fill="var(--muted-foreground,#beb6a6)">{cl.label}</text>
        ))}
      </svg>
      <p className="text-xs text-muted-foreground">Nearest-neighbour retrieval: the query (amber ring) resolves to the attention cluster — an illustration of embedding geometry.</p>
    </div>
  );
}

const TITLES: Record<FigureKind, string> = {
  "gradient-descent": "Supplemental figure — gradient descent on L(w) = w²",
  "matrix-transform": "Supplemental figure — rotation matrix acting on a basis",
  attention: "Supplemental figure — attention weighting (illustrative)",
  embeddings: "Supplemental figure — embedding space and retrieval (illustrative)",
};

export function InteractiveFigure({ kind }: { kind: FigureKind }) {
  return (
    <figure className="rounded-[var(--radius-content)] border border-border bg-card p-4 sm:p-5">
      <figcaption className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-[0.12em] text-accent-cyan">{TITLES[kind]}</span>
        <span className="font-mono text-[10px] text-muted-foreground">LOCAL COMPUTATION · OPTIONAL</span>
      </figcaption>
      {kind === "gradient-descent" && <GradientDescentFigure />}
      {kind === "matrix-transform" && <MatrixTransformFigure />}
      {kind === "attention" && <AttentionFigure />}
      {kind === "embeddings" && <EmbeddingsFigure />}
    </figure>
  );
}
