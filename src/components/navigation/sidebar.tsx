"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { WorkspaceAccount, WorkspaceBrand, WorkspaceLinks } from "./workspace-links";

export interface SidebarProps {
  onSearchClick?: () => void;
}

export function Sidebar({ onSearchClick }: SidebarProps) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const collapseLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";

  useEffect(() => {
    try {
      if (localStorage.getItem("sidebar-collapsed") === "true") setCollapsed(true);
    } catch { /* Presentation preference only. */ }
  }, []);
  useEffect(() => {
    try {
      localStorage.setItem("sidebar-collapsed", String(collapsed));
    } catch { /* Presentation preference only. */ }
  }, [collapsed]);

  return (
    <aside aria-label="Sidebar navigation" className={cn(
      "sticky top-0 z-30 hidden h-screen h-[100dvh] shrink-0 flex-col border-r border-border bg-surface md:flex",
      collapsed ? "w-[68px]" : "w-52 lg:w-56"
    )}>
      <div className={cn("flex h-16 shrink-0 items-center px-5", collapsed && "justify-center px-0")}>
        <WorkspaceBrand collapsed={collapsed} />
      </div>
      <div className="px-3 pb-5 pt-2">
        <button data-search-trigger onClick={onSearchClick} title="Search (Ctrl or Command + K)" aria-label={collapsed ? "Quick search (Ctrl+K)" : undefined}
          className={cn("flex h-10 w-full items-center gap-2.5 rounded-lg border border-border bg-background px-3 text-xs text-muted-foreground transition-colors hover:border-accent-cyan/50 hover:text-foreground", collapsed && "justify-center px-1")}>
          <Search size={15} aria-hidden="true" />
          {!collapsed && <><span>Quick search</span><kbd aria-hidden="true" className="ml-auto rounded border border-border bg-muted px-1 font-mono text-[10px]">Ctrl/⌘ K</kbd></>}
        </button>
      </div>
      <WorkspaceLinks pathname={pathname} collapsed={collapsed} />
      <footer className="space-y-1 border-t border-border p-3">
        <button onClick={() => setCollapsed(!collapsed)} aria-label={collapseLabel} title={collapseLabel} aria-expanded={!collapsed}
          className={cn("flex min-h-8 w-full items-center gap-3 rounded-lg px-2 text-xs text-muted-foreground hover:bg-muted hover:text-foreground", collapsed && "justify-center")}>
          {collapsed ? <PanelLeftOpen size={15} /> : <><PanelLeftClose size={15} /><span>Collapse sidebar</span></>}
        </button>
        <WorkspaceAccount collapsed={collapsed} />
      </footer>
    </aside>
  );
}
