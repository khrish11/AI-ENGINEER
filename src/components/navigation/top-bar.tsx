"use client";

import { Fragment, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronRight, Menu, Moon, Search, Sun } from "lucide-react";
import { useThemeStore } from "@/lib/stores/theme-store";
import { SyncStatusBadge } from "@/components/sync-status-badge";

function watchSystemTheme(notify: () => void) {
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

function breadcrumbLabel(segment: string) {
  const words = segment.replace(/^\d+-/, "").replace(/[-_]/g, " ");
  return (words.charAt(0).toUpperCase() + words.slice(1))
    .replace(/\b(ai|ml|llm|rag|nlp)\b/gi, (word) => word.toUpperCase());
}

export interface TopBarProps {
  onSearchClick?: () => void;
  onMenuClick?: () => void;
  drawerOpen?: boolean;
}

const actionStyle = "grid h-11 w-11 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

export function TopBar({ onSearchClick, onMenuClick, drawerOpen = false }: TopBarProps) {
  const pathname = usePathname();
  const { theme, setTheme } = useThemeStore();
  const systemDark = useSyncExternalStore(watchSystemTheme, () => window.matchMedia("(prefers-color-scheme: dark)").matches, () => false);
  const dark = theme === "dark" || (theme === "system" && systemDark);
  const segments = pathname.split("/").filter(Boolean);

  return (
    <header className="sticky top-0 z-20 w-full border-b border-border bg-background/95 backdrop-blur">
      <div className="flex h-16 items-center justify-between gap-1.5 px-2 sm:gap-4 sm:px-5 lg:px-8">
        <div className="flex min-w-0 items-center gap-1.5">
          <button onClick={onMenuClick} aria-label="Open navigation menu" aria-expanded={drawerOpen} aria-controls="workspace-navigation" aria-haspopup="dialog" className={actionStyle + " md:hidden"}>
            <Menu aria-hidden="true" size={20} />
          </button>
          <nav aria-label="Breadcrumbs" className="flex min-w-0 items-center gap-1.5 text-[13px]">
            <Link href="/dashboard" className="hidden rounded text-muted-foreground hover:text-foreground lg:inline">Workspace</Link>
            {segments.map((segment, index) => {
              const last = index === segments.length - 1;
              const href = "/" + segments.slice(0, index + 1).join("/");
              return (
                <Fragment key={href}>
                  <ChevronRight size={13} aria-hidden="true" className={`shrink-0 text-muted-foreground ${index === 0 ? "hidden lg:inline" : "hidden sm:inline"}`} />
                  {last ? <span aria-current="page" className="truncate font-semibold" title={breadcrumbLabel(segment)}>{breadcrumbLabel(segment)}</span>
                    : <Link href={href} className="hidden truncate rounded text-muted-foreground hover:text-foreground sm:inline">{breadcrumbLabel(segment)}</Link>}
                </Fragment>
              );
            })}
          </nav>
        </div>
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-2">
          <SyncStatusBadge />
          <button data-search-trigger onClick={onSearchClick} aria-label="Search workspace (Ctrl+K)" title="Search" className={actionStyle + " md:hidden"}>
            <Search size={18} aria-hidden="true" />
          </button>
          <button onClick={() => setTheme(dark ? "light" : "dark")} aria-label={`Switch to ${dark ? "light" : "dark"} mode`} className={actionStyle}>
            {dark ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
          </button>
        </div>
      </div>
    </header>
  );
}
