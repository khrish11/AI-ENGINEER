import Link from "next/link";
import {
  BarChart3, Bookmark, BookOpen, Compass, FlaskConical,
  FolderKanban, Layers3, LayoutDashboard, Route, Settings, UserRound,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuthStatus } from "@/hooks/useAuthStatus";

export const navigationGroups = [
  { label: "Study", links: [
    { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
    { href: "/roadmap", label: "Roadmap", icon: Route },
    { href: "/curriculum", label: "Curriculum", icon: BookOpen },
    { href: "/practice", label: "Practice", icon: FlaskConical },
    { href: "/projects", label: "Projects", icon: FolderKanban },
  ] },
  { label: "Library", links: [
    { href: "/resources", label: "Resources", icon: Compass },
    { href: "/saved", label: "Saved", icon: Bookmark },
  ] },
  { label: "Workspace", links: [
    { href: "/analytics", label: "Analytics", icon: BarChart3 },
    { href: "/settings", label: "Settings", icon: Settings },
  ] },
];

export function isCurrentSection(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(href + "/");
}

export function WorkspaceBrand({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <Link href="/dashboard" aria-label="AI Engineer OS dashboard" title={collapsed ? "AI Engineer OS" : undefined} className="inline-flex min-w-0 items-center gap-2.5 rounded-md">
      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-[10px] bg-accent-cyan text-[rgb(var(--action-foreground))]">
        <Layers3 aria-hidden="true" size={21} strokeWidth={2} />
      </span>
      {!collapsed && <span className="whitespace-nowrap text-[15px] font-bold tracking-[-.045em]">AI Engineer <span className="text-[12px] font-medium tracking-tight text-muted-foreground">OS</span></span>}
    </Link>
  );
}

export function WorkspaceLinks({ pathname, collapsed = false, onNavigate }: {
  pathname: string;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  return (
    <nav aria-label="Workspace pages" className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
      {navigationGroups.map((group, index) => (
        <div key={group.label} className={cn("space-y-0.5", index && "mt-4")}>
          <p className={cn("mb-2 px-3 text-xs font-semibold text-muted-foreground", collapsed && "sr-only")}>{group.label}</p>
          {group.links.map(({ href, label, icon: Icon }) => {
            const active = isCurrentSection(pathname, href);
            return (
              <Link key={href} href={href} onClick={onNavigate} title={collapsed ? label : undefined}
                aria-current={active ? "page" : undefined}
                className={cn("flex min-h-10 items-center gap-3 rounded-lg px-3 text-[13px] font-medium transition-colors",
                  collapsed && "justify-center px-1", active
                    ? "bg-accent-cyan/10 text-accent-cyan"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground")}>
                <Icon className="h-[17px] w-[17px] shrink-0" strokeWidth={1.7} aria-hidden="true" />
                <span className={collapsed ? "sr-only" : "truncate"}>{label}</span>
                {active && !collapsed && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-accent-cyan" aria-hidden="true" />}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function WorkspaceAccount({ collapsed = false, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const { authStatus, loading } = useAuthStatus();
  const signedIn = authStatus.authenticated;
  const name = signedIn ? authStatus.user?.name || authStatus.user?.email || "Learner" : "Guest workspace";
  return (
    <Link href="/settings" onClick={onNavigate} title={collapsed ? name : undefined} aria-label={collapsed ? `${name}, account settings` : undefined}
      className={cn("flex min-h-11 items-center gap-2.5 rounded-lg px-2 hover:bg-muted", collapsed && "justify-center px-0")}>
      <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-border bg-muted font-mono text-sm text-foreground">
        {signedIn ? name.charAt(0).toUpperCase() : <UserRound aria-hidden="true" size={15} />}
      </span>
      {!collapsed && <>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-xs font-semibold">{loading ? "Workspace" : name}</span>
          <span className="text-[11px] text-muted-foreground">{signedIn || loading ? "Account settings" : "Sign in via Settings"}</span>
        </span>
        
      </>}
    </Link>
  );
}
