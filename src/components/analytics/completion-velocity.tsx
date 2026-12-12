import type { LessonProgress } from "@/lib/progress/db";

export function weeklyCompletions(lessons: Pick<LessonProgress, "lessonId" | "status" | "completedAt">[], end: Date, start?: Date | null) {
  const endDay = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate()));
  const weeks = Array.from({ length: 8 }, (_, index) => {
    const to = new Date(endDay.getTime() + 86400000 - (7 - index) * 7 * 86400000);
    return { from: new Date(to.getTime() - 7 * 86400000), to, count: 0 };
  });
  const seen = new Set<string>();
  for (const lesson of lessons) {
    if (!lesson.completedAt || !["completed", "mastered"].includes(lesson.status) || seen.has(lesson.lessonId)) continue;
    const at = new Date(lesson.completedAt);
    if (start && at < start) continue;
    const week = weeks.find(w => at >= w.from && at < w.to);
    if (week) { week.count++; seen.add(lesson.lessonId); }
  }
  return weeks.filter(w => !start || w.to > start);
}

export function CompletionVelocity({ lessons, periodStart }: { lessons: LessonProgress[]; periodStart: Date | null }) {
  const weeks = weeklyCompletions(lessons, new Date(), periodStart);
  const max = Math.max(1, ...weeks.map(w => w.count));
  return <figure className="border-t border-border py-6">
    <h3 className="text-lg font-semibold">Completion velocity</h3>
    <p className="mt-1 text-sm text-muted-foreground">Lessons completed per seven-day interval, ending today (UTC). Up to eight weeks within your selected period.</p>
    <div className="mt-5 flex h-36 items-end gap-3 border-b border-border pb-1" aria-hidden="true">
      {weeks.map((w, idx) => <div key={w.from.toISOString()} className="flex h-full flex-1 flex-col justify-end gap-1 text-center">
        <span className="font-mono text-xs">{w.count}</span>
        <div className={idx === weeks.length - 1 ? "min-h-px bg-action" : "min-h-px bg-depth"} style={{ height: `${w.count / max * 75}%` }} />
        <span className="font-mono text-[10px] text-muted-foreground">{w.from.toISOString().slice(5, 10)}</span>
      </div>)}
    </div>
    <details className="mt-4 text-sm"><summary className="min-h-10 cursor-pointer">View completion data</summary>
      <table className="w-full text-left"><caption className="sr-only">Weekly completion totals</caption><thead><tr><th scope="col">Interval starting (UTC)</th><th scope="col">Completed</th></tr></thead><tbody>
        {weeks.map(w => <tr key={w.from.toISOString()}><th scope="row" className="py-2 font-normal">{w.from.toISOString().slice(0, 10)}</th><td className="font-mono">{w.count}</td></tr>)}
      </tbody></table>
    </details>
  </figure>;
}
