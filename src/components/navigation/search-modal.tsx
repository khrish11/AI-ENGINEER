"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUpRight, BookOpen, Search, X } from "lucide-react";
import { navigationGroups } from "./workspace-links";

interface Result {
  title: string;
  href: string;
  kind: string;
}

interface PhaseRow { title: string; slug: string }
interface LessonRow extends PhaseRow { phaseSlug: string; phaseNumber: number }

const pages: Result[] = navigationGroups.flatMap(group => group.links.map(link => ({
  title: link.label, href: link.href, kind: "Workspace",
})));

async function readRows<T>(url: string, signal: AbortSignal): Promise<T[]> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error("Search unavailable");
  const body = await response.json();
  if (!Array.isArray(body.data)) throw new Error("Invalid catalog response");
  return body.data;
}

export interface SearchModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function SearchModal({ open, onOpenChange }: SearchModalProps) {
  return open ? <WorkspaceSearch onClose={() => onOpenChange(false)} /> : null;
}

function WorkspaceSearch({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [query, setQuery] = useState("");
  const [phases, setPhases] = useState<Result[]>([]);
  const [phaseError, setPhaseError] = useState(false);
  const [lookup, setLookup] = useState<{ term: string; rows: Result[]; failed: boolean }>();
  const term = query.trim().toLowerCase();
  const findLessons = term.length >= 2;

  useLayoutEffect(() => {
    const el = dialog.current;
    const opener = document.activeElement as HTMLElement | null;
    el?.showModal();
    input.current?.focus();
    return () => {
      el?.close();
      if (opener && opener !== document.body && opener !== document.documentElement && opener.isConnected && opener.checkVisibility()) {
        opener.focus();
      } else {
        Array.from(document.querySelectorAll<HTMLButtonElement>("[data-search-trigger]"))
          .find(button => button.checkVisibility())?.focus();
      }
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    readRows<PhaseRow>("/api/v1/phases", controller.signal).then(rows => {
      setPhases(rows.map(row => ({ title: row.title, href: "/curriculum/" + encodeURIComponent(row.slug), kind: "Phase" })));
    }).catch(() => { if (!controller.signal.aborted) setPhaseError(true); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!findLessons) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const rows = await readRows<LessonRow>("/api/v1/lessons?limit=7&query=" + encodeURIComponent(term), controller.signal);
        if (!controller.signal.aborted) setLookup({ term, failed: false, rows: rows.map(row => ({
          title: row.title, kind: "Lesson · Phase " + String(row.phaseNumber).padStart(2, "0"),
          href: "/curriculum/" + encodeURIComponent(row.phaseSlug) + "/" + encodeURIComponent(row.slug),
        })) });
      } catch {
        if (!controller.signal.aborted) setLookup({ term, failed: true, rows: [] });
      }
    }, 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [findLessons, term]);

  const catalog = term ? [...pages, ...phases].filter(row => (row.title + " " + row.href).toLowerCase().includes(term)) : pages;
  const currentLookup = findLessons && lookup?.term === term ? lookup : undefined;
  const results = [...catalog.slice(0, 9), ...(currentLookup?.rows ?? [])];
  const searching = findLessons && !currentLookup;
  return (
    <dialog ref={dialog} aria-labelledby="workspace-search-title" onCancel={event => { event.preventDefault(); onClose(); }}
      onClick={event => { if (event.target === dialog.current) onClose(); }}
      onKeyDown={event => {
        const links = Array.from(list.current?.querySelectorAll("a") ?? []);
        if (!links.length) return;
        if (event.key === "Enter" && event.target === input.current) {
          event.preventDefault(); links[0].click(); return;
        }
        if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
        event.preventDefault();
        const from = links.findIndex(link => link === document.activeElement);
        if (event.key === "ArrowUp" && from === 0) { input.current?.focus(); return; }
        const next = event.key === "ArrowDown" ? (from + 1) % links.length : from < 0 ? links.length - 1 : from - 1;
        links[next].focus();
      }}
      className="fixed inset-x-0 top-[8dvh] mx-auto my-0 max-h-[82dvh] w-[min(38rem,calc(100%-2rem))] overflow-y-auto rounded-xl border border-border bg-surface p-0 text-foreground shadow-2xl backdrop:bg-black/60">
      <div className="p-4 sm:p-5">
        <div className="flex items-center justify-between">
          <h2 id="workspace-search-title" className="text-xl font-semibold tracking-tight">Search your workspace</h2>
          <button type="button" onClick={onClose} className="grid h-11 w-11 place-items-center rounded-lg hover:bg-muted" aria-label="Close search"><X size={18} /></button>
        </div>
        <label className="mt-2 flex items-center gap-3 rounded-lg border border-border bg-background px-3 focus-within:border-accent-cyan">
          <Search size={18} className="text-muted-foreground" aria-hidden="true" />
          <input ref={input} type="search" aria-label="Search AI Engineer OS" placeholder="Search pages, phases and lessons" value={query} onChange={event => setQuery(event.target.value)}
            className="h-12 w-full min-w-0 bg-transparent text-base outline-none placeholder:text-muted-foreground focus-visible:ring-0" />
        </label>
        <p role="status" className="my-3 text-xs text-muted-foreground">{searching ? "Searching lessons…" : !(query.trim()) ? "Workspace pages" : currentLookup?.failed || phaseError ? "Some catalog results are unavailable." : results.length ? `${results.length} results` : "No matches. Try a phase name, lesson or topic."}</p>
        <ul ref={list} className="space-y-0.5">
          {results.map(row => <li key={row.href}><Link href={row.href} prefetch={false} onClick={onClose}
            className="flex min-h-11 items-center gap-3 rounded-md px-2.5 py-2 hover:bg-muted focus-visible:bg-muted">
            <BookOpen size={15} className="shrink-0 text-accent-cyan" aria-hidden="true" />
            <span className="min-w-0 flex-1 text-sm font-medium">{row.title}</span>
            <span className="shrink-0 text-xs text-muted-foreground">{row.kind}</span><ArrowUpRight size={14} aria-hidden="true" />
          </Link></li>)}
        </ul>
      </div>
    </dialog>
  );
}
