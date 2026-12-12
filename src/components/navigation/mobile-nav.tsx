"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BookOpen, Compass, FolderKanban, LayoutDashboard, Search, Settings, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { isCurrentSection, WorkspaceAccount, WorkspaceBrand, WorkspaceLinks } from "./workspace-links";

const bottomLinks = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/curriculum", label: "Curriculum", icon: BookOpen },
  { href: "/resources", label: "Resources", icon: Compass },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/settings", label: "Settings", icon: Settings },
];

export interface MobileNavProps {
  drawerOpen?: boolean;
  onDrawerClose?: () => void;
  onSearchClick?: () => void;
}

export function MobileNav({ drawerOpen = false, onDrawerClose, onSearchClick }: MobileNavProps) {
  const pathname = usePathname();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || !drawerOpen) return;
    dialog.showModal();
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const desktop = window.matchMedia("(min-width: 768px)");
    const closeOnDesktop = () => { if (desktop.matches) onDrawerClose?.(); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => {
      desktop.removeEventListener("change", closeOnDesktop);
      document.body.style.overflow = originalOverflow;
      dialog.close();
    };
  }, [drawerOpen, onDrawerClose]);

  return (
    <>
      <dialog ref={dialogRef} aria-label="Navigation drawer" id="workspace-navigation"
        onCancel={(event) => { event.preventDefault(); onDrawerClose?.(); }}
        onClick={(event) => { if (event.target === event.currentTarget) onDrawerClose?.(); }}
        className="fixed inset-0 m-0 h-[100dvh] max-h-none w-full max-w-none overflow-hidden border-0 bg-transparent p-0 text-foreground backdrop:bg-black/50">
        {drawerOpen && <div className="flex h-full w-72 max-w-[88vw] flex-col bg-surface shadow-2xl">
          <div className="flex h-16 shrink-0 items-center justify-between px-4">
            <WorkspaceBrand />
            <button type="button" onClick={onDrawerClose} aria-label="Close menu" className="grid h-11 w-11 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground">
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          <div className="px-3 pb-5 pt-1">
            <button type="button" onClick={() => { onDrawerClose?.(); onSearchClick?.(); }}
              className="flex h-11 w-full items-center gap-3 rounded-lg border border-border bg-background px-3 text-sm text-muted-foreground hover:text-foreground">
              <Search size={16} aria-hidden="true" /> Quick search
            </button>
          </div>
          <WorkspaceLinks pathname={pathname} onNavigate={onDrawerClose} />
          <div className="border-t border-border p-3 pb-[max(.75rem,env(safe-area-inset-bottom))]">
            <WorkspaceAccount onNavigate={onDrawerClose} />
          </div>
        </div>}
      </dialog>
      <nav aria-label="Mobile bottom navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface px-1 pb-[env(safe-area-inset-bottom)] md:hidden">
        <div className="grid grid-cols-5">
          {bottomLinks.map(({ href, label, icon: Icon }) => {
            const active = isCurrentSection(pathname, href);
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined}
                className={cn("relative flex min-h-[58px] min-w-0 flex-col items-center justify-center gap-1 rounded-md text-[10px] font-medium",
                  active ? "text-accent-cyan" : "text-muted-foreground hover:text-foreground")}>
                {active && <span aria-hidden="true" className="absolute inset-x-1/4 top-0 h-0.5 rounded-full bg-accent-cyan" />}
                <Icon aria-hidden="true" size={18} strokeWidth={active ? 2 : 1.65} />
                {label}
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}
