"use client";

import * as React from "react";
import Link from "next/link";
import { signIn, signOut } from "next-auth/react";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PageLayout } from "@/components/page-layout";
import { useThemeStore } from "@/lib/stores/theme-store";
import {
  exportProgress,
  previewImport,
  importProgress,
  resetLocalLearningData,
  estimateLocalStorageBytes,
  type ExportData,
  type ImportPreview,
} from "@/lib/progress/export-import";
import {
  getOrCreateDeviceId,
  getLocalProfile,
  shortenDeviceId,
  markGuest,
} from "@/lib/progress/device";
import { ensureProfileReconciled } from "@/lib/progress/sync/coordinator";
import { fetchAuthStatus, type ClientAuthStatus } from "@/lib/auth/client-status";
import type { MergeSummary } from "@/lib/progress/merge";
import { useSyncStatus } from "@/hooks/useSyncStatus";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { ApiKeysSection } from "@/components/settings/api-keys-section";
import { AnalyticsOptOut } from "@/components/settings/analytics-opt-out";
import { useConflicts } from "@/hooks/useConflicts";
import {
  Layers3,
  Moon,
  Sun,
  Laptop,
  Download,
  Upload,
  Database,
  CheckCircle2,
  RefreshCw,
  LogOut,
  GitBranch,
  Globe,
  Cloud,
  HardDrive,
  AlertTriangle,
} from "lucide-react";

type AuthStatus = ClientAuthStatus;

const EMPTY_AUTH: AuthStatus = {
  configured: false,
  providers: [],
  developmentHint: null,
  authenticated: false,
  user: null,
};

function formatBytes(bytes: number): string {
  if (bytes <= 0) return "0 KB";
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatTime(iso: string | null): string {
  if (!iso) return "Never";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Never";
  return date.toLocaleString();
}

export function SettingsWorkspace({ destination, initialTab = "account" }: { destination?: string; initialTab?: "account" | "sync" }) {
  const { theme, setTheme } = useThemeStore();
  const [mounted, setMounted] = React.useState(false);
  const [deviceId, setDeviceId] = React.useState<string | null>(null);
  const [authStatus, setAuthStatus] = React.useState<AuthStatus>(EMPTY_AUTH);
  const [authStatusSettled, setAuthStatusSettled] = React.useState(false);
  const [profileAuthenticated, setProfileAuthenticated] = React.useState(false);
  const [accountMismatch, setAccountMismatch] = React.useState(false);
  const [exportNotice, setExportNotice] = React.useState(false);
  const [importPreviewState, setImportPreviewState] = React.useState<ImportPreview | null>(null);
  const [importFile, setImportFile] = React.useState<File | null>(null);
  const [importMode, setImportMode] = React.useState<"merge" | "replace">("merge");
  const [importNotice, setImportNotice] = React.useState<string | null>(null);
  const [storageBytes, setStorageBytes] = React.useState<number>(0);
  const [mergeSummary, setMergeSummary] = React.useState<MergeSummary | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const { status, pendingCount, conflictCount, lastSuccessfulSync, lastError, refresh: refreshSync, syncNow, retryFailed } =
    useSyncStatus();
  const { conflicts, resolve: resolveConflict, refetch: refreshConflicts } = useConflicts();

  const refreshIdentity = React.useCallback(async () => {
    const id = await getOrCreateDeviceId();
    setDeviceId(id);
    const profile = await getLocalProfile();
    setProfileAuthenticated(Boolean(profile?.isAuthenticated));
    const bytes = await estimateLocalStorageBytes();
    setStorageBytes(bytes);
  }, []);

  const loadAuthStatus = React.useCallback(async () => {
    const json = await fetchAuthStatus();
    setAuthStatus(json);
    setAuthStatusSettled(true);
    return json;
  }, []);

  React.useEffect(() => {
    setMounted(true);
    void (async () => {
      await refreshIdentity();
      // Profile <-> session reconciliation and the guest->account merge live in
      // the global sync coordinator (shared with the root-layout host). The
      // settings page is the explicit sign-in surface, so it forces the
      // cloud-snapshot merge even when this device has no local rows yet.
      const result = await ensureProfileReconciled({ forceMerge: true });
      setAccountMismatch(Boolean(result.accountMismatch));
      setAuthStatus(result.status);
      setAuthStatusSettled(true);
      if (result.summary) setMergeSummary(result.summary);
      await refreshIdentity();
      await refreshSync();
      await refreshConflicts();
    })();
  }, [refreshConflicts, refreshIdentity, refreshSync]);

  const handleExport = async () => {
    setBusy(true);
    setError(null);
    try {
      const data: ExportData = await exportProgress();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `ai-engineer-os-export-${new Date().toISOString().split("T")[0]}.json`;
      anchor.click();
      URL.revokeObjectURL(url);
      setExportNotice(true);
      setTimeout(() => setExportNotice(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Export failed");
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async (file: File) => {
    setBusy(true);
    setError(null);
    try {
      const preview = await previewImport(file);
      setImportPreviewState(preview);
      setImportFile(file);
      setImportNotice(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import preview failed");
    } finally {
      setBusy(false);
    }
  };

  const handleImportApply = async () => {
    if (!importFile) return;
    setBusy(true);
    setError(null);
    try {
      const result = await importProgress(importFile, importMode);
      if (!result.success) {
        setError(result.errors.join("; ") || "Import rejected");
        return;
      }
      setImportNotice(`Import applied (${importMode}). A backup of your previous data was saved.`);
      setImportPreviewState(null);
      setImportFile(null);
      await refreshIdentity();
      await refreshSync();
      await refreshConflicts();
      setTimeout(() => setImportNotice(null), 5000);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed");
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async () => {
    if (!window.confirm("This will delete all local learning data. A backup is kept. Continue?")) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await resetLocalLearningData();
      setExportNotice(false);
      setImportNotice("Local learning data reset. A pre-reset backup was retained locally.");
      await refreshIdentity();
      await refreshSync();
      await refreshConflicts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reset failed");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteCloudAccount = async () => {
    if (
      !window.confirm(
        "Delete your cloud account and all synchronized learning data? This cannot be undone."
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/account/delete", { method: "DELETE" });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as { error?: string } | null;
        throw new Error(body?.error ?? "Account deletion failed");
      }
      await resetLocalLearningData();
      await signOut({ callbackUrl: "/settings" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Account deletion failed");
    } finally {
      setBusy(false);
    }
  };

  const handleSignIn = async (provider: "github" | "google") => {
    setError(null);
    try {
      const callbackUrl = destination ? `/settings?resume=${encodeURIComponent(destination)}#account` : "/settings";
      await signIn(provider, { callbackUrl });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sign-in failed");
    }
  };

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await signOut({ redirect: false });
      await markGuest();
      setProfileAuthenticated(false);
      setMergeSummary(null);
      await loadAuthStatus();
      await refreshSync();
    } finally {
      setBusy(false);
    }
  };

  const syncStateMeta: Record<string, { label: string; variant: "success" | "warning" | "error" | "secondary" | "default"; dot: string }> = {
    synced: { label: "Synced with cloud", variant: "success", dot: "bg-status-success" },
    syncing: { label: "Syncing now", variant: "default", dot: "bg-action" },
    pending: { label: "Pending upload", variant: "warning", dot: "bg-status-warning" },
    conflict: { label: "Sync conflict", variant: "warning", dot: "bg-status-warning" },
    sync_error: { label: "Sync error", variant: "error", dot: "bg-status-error" },
    offline: { label: "Offline — queued locally", variant: "warning", dot: "bg-status-warning" },
    local_only: { label: "Local only", variant: "secondary", dot: "bg-depth" },
    never_synced: { label: "Not synced yet", variant: "secondary", dot: "bg-depth" },
  };
  const currentSyncMeta = syncStateMeta[status] ?? { label: status.replace("_", " "), variant: "secondary" as const, dot: "bg-depth" };

  const providerActions = (
    <div className="flex flex-wrap gap-2">
      <Button data-testid="sign-in-google" disabled={!authStatus.configured || !authStatus.providers.includes("google") || busy}
        onClick={() => void handleSignIn("google")}>
        <Globe size={16} aria-hidden="true" /> Sign in with Google
      </Button>
      <Button variant="outline" data-testid="sign-in-github" disabled={!authStatus.configured || !authStatus.providers.includes("github") || busy}
        onClick={() => void handleSignIn("github")}>
        <GitBranch size={16} aria-hidden="true" /> Sign in with GitHub
      </Button>
    </div>
  );

  if (destination && !authStatus.authenticated) {
    return (
      <main id="main-content" tabIndex={-1} className="mx-auto flex min-h-[100svh] max-w-6xl flex-col px-5 sm:px-10">
        <header className="flex min-h-16 items-center justify-between border-b border-border">
          <Link href="/" className="inline-flex min-h-11 items-center gap-2 font-semibold tracking-tight"><Layers3 className="text-accent-cyan" size={22} aria-hidden="true" /> AI Engineer OS</Link>
          <Link href="/settings" className="inline-flex min-h-11 items-center text-sm text-muted-foreground hover:text-foreground">Device settings</Link>
        </header>
        <section id="account" className="m-auto w-full max-w-md py-16">
          <div className="rounded-2xl border border-border bg-surface/70 px-8 py-10 shadow-[0_18px_60px_rgba(0,0,0,0.35)]">
            <h1 className="text-3xl font-semibold leading-tight tracking-[-.045em] sm:text-4xl">Sign in to continue.</h1>
            <p className="mb-7 mt-4 leading-relaxed text-muted-foreground">Use your learning account to open the workspace and pick up your roadmap, lessons and notes.</p>
            {providerActions}
            {!authStatusSettled && <p role="status" className="mt-4 text-sm text-muted-foreground">Checking sign-in options…</p>}
            {authStatusSettled && !authStatus.configured && <p role="status" data-testid="auth-config-hint" className="mt-4 text-sm text-muted-foreground">Sign-in is unavailable on this installation. Open device settings for configuration details.</p>}
            {error && <p role="alert" className="mt-4 text-sm text-status-error">{error}</p>}
          </div>
          <Link href="/" className="mt-6 inline-flex min-h-11 items-center text-sm font-medium text-accent-cyan hover:underline">Back to course overview</Link>
        </section>
      </main>
    );
  }

  return (
    <PageLayout>
      <div className="container mx-auto px-4 md:px-6 py-6 md:py-8 space-y-8 max-w-5xl">
        <div className="pb-4 border-b border-border">
          <p className="obs-eyebrow mb-1">Device workspace</p>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Settings</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage your learning data, sync status, and account preferences.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-status-error/10 border border-status-error/30 text-status-error text-xs flex items-center gap-2"
          >
            <AlertTriangle className="w-4 h-4" /> {error}
          </div>
        )}

        <Tabs defaultValue={initialTab} className="settings-tabs">
          <TabsList aria-label="Settings sections" className="h-auto flex-wrap justify-start gap-1 bg-transparent border-b border-border rounded-none p-0 pb-2">
            {['Appearance', 'Account', 'Sync', 'Data', 'Privacy'].map(label => <TabsTrigger key={label} value={label.toLowerCase()} className="min-h-11">{label}</TabsTrigger>)}
          </TabsList>
          <TabsContent value="account" className="space-y-5">
            {/* Account */}
            <Card id="account" className="scroll-mt-20">
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-lg">Account</CardTitle>
                    <CardDescription>
                      {profileAuthenticated ? "Manage your account and connected device." : "Sign in to open your workspace and sync learning progress across devices."}
                    </CardDescription>
                  </div>
                  <Badge variant={profileAuthenticated ? "success" : "muted"}>
                    {profileAuthenticated ? "Authenticated" : "Not Signed In"}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="account-display-name" className="text-xs font-medium text-muted-foreground">
                      Display Name
                    </label>
                    <Input
                      id="account-display-name"
                      readOnly
                      value={
                        authStatus.user?.name ??
                        authStatus.user?.email ??
                        (profileAuthenticated ? "Authenticated learner" : "Guest Learner")
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="account-device-id" className="text-xs font-medium text-muted-foreground">Device ID</label>
                    <Input
                      id="account-device-id"
                      readOnly
                      data-testid="device-id"
                      value={deviceId ? `${shortenDeviceId(deviceId)}…` : "Loading…"}
                    />
                  </div>
                </div>

                {accountMismatch && (
                  <div role="alert" className="rounded-lg border border-status-warning/40 bg-status-warning/10 p-3 text-sm text-foreground">
                    This browser session belongs to a different account than the learning data saved on this device. Synchronization is blocked. Sign out to switch back, or reset local learning data after exporting a backup.
                  </div>
                )}

                {!authStatus.authenticated ? providerActions : (
                  <div className="space-y-5">
                    <div className="flex flex-wrap gap-3 items-center">
                      <div className="flex items-center gap-2 px-3 py-2 rounded-[var(--radius-control)] bg-muted/40 border border-border">
                        <span className="text-xs text-muted-foreground">Signed in as:</span>
                        <span className="text-xs font-semibold text-foreground">
                          {authStatus.user?.email || authStatus.user?.name || "User"}
                        </span>
                      </div>
                      <Button variant="outline" onClick={() => void handleSignOut()} disabled={busy}>
                        <LogOut className="w-4 h-4" /> Sign out
                      </Button>
                    </div>
                    <div className="mt-6 pt-5 border-t border-status-error/30 flex flex-wrap items-center justify-between gap-3 rounded-[var(--radius-content)] bg-status-error/5 border border-status-error/40 p-4">
                      <div>
                        <h4 className="text-sm font-semibold text-status-error">Danger zone: Delete cloud account</h4>
                        <p className="text-xs text-muted-foreground">Permanently remove your cloud account and synchronized learning history.</p>
                      </div>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => void handleDeleteCloudAccount()}
                        disabled={busy}
                        data-testid="delete-cloud-account"
                      >
                        Delete cloud account and learning data
                      </Button>
                    </div>
                  </div>
                )}

                {authStatusSettled && authStatus.authenticated && destination && (
                  <Link href={destination} className="inline-flex min-h-11 items-center rounded-[var(--radius-control)] bg-action px-4 font-semibold text-action-foreground">
                    Continue to {destination === "/dashboard" ? "dashboard" : "your page"}
                  </Link>
                )}
                {authStatusSettled && !authStatus.configured && (
                  <p
                    data-testid="auth-config-hint"
                    className="text-xs text-muted-foreground rounded-lg border border-border bg-surface p-3"
                  >
                    {authStatus.developmentHint ??
                      "OAuth is not configured. Set AUTH_SECRET plus GitHub and/or Google client credentials to enable sign-in."}
                  </p>
                )}
              </CardContent>
            </Card>

            {/* Merge summary */}
            {mergeSummary && (
              <Card data-testid="merge-summary">
                <CardHeader>
                  <CardTitle className="text-lg">Cloud merge complete</CardTitle>
                  <CardDescription>
                    Your guest progress was kept and merged with your account.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid sm:grid-cols-2 gap-4 text-sm">
                  <div className="space-y-1">
                    <h4 className="font-semibold text-foreground">Synced from this device</h4>
                    <p>Lessons: {mergeSummary.localUploaded.lessonProgress}</p>
                    <p>Resources: {mergeSummary.localUploaded.resourceProgress}</p>
                    <p>Notes: {mergeSummary.localUploaded.notes}</p>
                    <p>Bookmarks: {mergeSummary.localUploaded.bookmarks}</p>
                    <p>Study sessions: {mergeSummary.localUploaded.studySessions}</p>
                    <p>Quiz attempts: {mergeSummary.localUploaded.quizAttempts}</p>
                  </div>
                  <div className="space-y-1">
                    <h4 className="font-semibold text-foreground">Cloud records preserved</h4>
                    <p>Lessons: {mergeSummary.cloudPreserved.lessonProgress}</p>
                    <p>Notes: {mergeSummary.cloudPreserved.notes}</p>
                    <p>Bookmarks: {mergeSummary.cloudPreserved.bookmarks}</p>
                    <p>Study sessions: {mergeSummary.cloudPreserved.studySessions}</p>
                    <p>Quiz attempts: {mergeSummary.cloudPreserved.quizAttempts}</p>
                    {mergeSummary.conflicts > 0 && (
                      <p className="text-status-warning">
                        Conflicts preserved: {mergeSummary.conflicts}
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Developer / API Keys — authenticated users only */}
            {profileAuthenticated && <ApiKeysSection />}

          </TabsContent>
          <TabsContent value="appearance" className="space-y-5">
            {/* Appearance */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Appearance &amp; Theme</CardTitle>
                <CardDescription>Customize how AI Engineer OS renders on this device.</CardDescription>
              </CardHeader>
              <CardContent>
                {mounted ? (
                  <div className="grid grid-cols-3 gap-3 max-w-md">
                    {[
                      { id: "dark", label: "Dark Theme", Icon: Moon },
                      { id: "light", label: "Light Theme", Icon: Sun },
                      { id: "system", label: "System Sync", Icon: Laptop },
                    ].map(({ id, label, Icon }) => (
                      <button
                        key={id}
                        aria-pressed={theme === id}
                        onClick={() => setTheme(id as "dark" | "light" | "system")}
                        className={`flex flex-col items-center gap-2 p-4 rounded-xl border transition-all ${theme === id
                          ? "border-accent-cyan bg-accent-cyan/10 text-accent-cyan ring-1 ring-accent-cyan"
                          : "border-border bg-surface text-muted-foreground hover:text-foreground"
                          }`}
                      >
                        <Icon className="w-5 h-5" />
                        <span className="text-xs font-semibold">{label}</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="h-20" />
                )}
              </CardContent>
            </Card>

          </TabsContent>
          <TabsContent value="sync" className="space-y-5">
            {/* Sync */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-lg">Sync</CardTitle>
                    <CardDescription>
                      {profileAuthenticated
                        ? "Your learning data is synchronized with your account."
                        : "Your progress is stored on this device."}
                    </CardDescription>
                  </div>
                  <Badge variant={currentSyncMeta.variant} className="gap-1.5" data-testid="sync-status-badge">
                    <span className={`h-2 w-2 rounded-full ${currentSyncMeta.dot}`} aria-hidden="true" />
                    {status === "synced" ? (
                      <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    ) : (
                      <Cloud className="w-3 h-3" aria-hidden="true" />
                    )}
                    {currentSyncMeta.label}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-3 text-sm">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div className="rounded-[var(--radius-data)] border border-border border-t-2 border-t-depth/50 bg-surface p-3">
                    <span className="text-xs text-muted-foreground">Device</span>
                    <p className="font-mono text-xs text-foreground pt-1 tabular-nums">
                      {deviceId ? shortenDeviceId(deviceId) : "—"}
                    </p>
                  </div>
                  <div className="rounded-[var(--radius-data)] border border-border border-t-2 border-t-depth/50 bg-surface p-3">
                    <span className="text-xs text-muted-foreground">Last successful sync</span>
                    <p className="text-xs text-foreground pt-1 tabular-nums" data-testid="last-sync">
                      {formatTime(lastSuccessfulSync)}
                    </p>
                  </div>
                  <div className="rounded-[var(--radius-data)] border border-border border-t-2 border-t-depth/50 bg-surface p-3">
                    <span className="text-xs text-muted-foreground">Pending mutations</span>
                    <p className="font-mono text-xs text-foreground pt-1 tabular-nums" data-testid="pending-mutations">
                      {pendingCount}
                    </p>
                  </div>
                  <div className="rounded-[var(--radius-data)] border border-border border-t-2 border-t-depth/50 bg-surface p-3">
                    <span className="text-xs text-muted-foreground">Conflicts</span>
                    <p className="font-mono text-xs text-foreground pt-1 tabular-nums" data-testid="conflict-count">
                      {conflictCount}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    data-testid="sync-now"
                    onClick={() => void syncNow()}
                  >
                    <RefreshCw className="w-4 h-4" /> Sync now
                  </Button>
                  {status === "sync_error" && <Button variant="outline" size="sm" data-testid="retry-failed-sync" onClick={() => void retryFailed()}>Retry exhausted network failures</Button>}
                </div>

                {!profileAuthenticated && (
                  <p className="text-xs text-muted-foreground">
                    Offline changes are queued on this device and will upload after you sign in.
                  </p>
                )}

                {lastError && (
                  <p className="text-xs text-status-error flex items-center gap-1.5" data-testid="sync-error-message">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    {lastError} Retryable network failures are retried automatically. For an expired session, sign in again. Export your data before attempting recovery.
                  </p>
                )}

                {conflicts.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-border">
                    <h4 className="text-sm font-semibold text-foreground">Unresolved conflicts</h4>
                    {conflicts.map((conflict) => {
                      const remote = conflict.remoteData as { content?: string } | null;
                      const local = conflict.localData as { content?: string } | null;
                      return (
                        <div
                          key={conflict.id}
                          className="rounded-lg border border-status-warning/40 bg-status-warning/5 p-3 space-y-2"
                          data-testid="conflict-item"
                        >
                          <p className="text-xs text-muted-foreground">
                            {conflict.entityType} · {conflict.entityId.slice(0, 8)}
                          </p>
                          <div className="grid sm:grid-cols-2 gap-2 text-xs">
                            <p className="text-foreground">
                              <span className="font-semibold">Local: </span>
                              {(local?.content ?? "—").slice(0, 120)}
                            </p>
                            <p className="text-foreground">
                              <span className="font-semibold">Cloud: </span>
                              {(remote?.content ?? "—").slice(0, 120)}
                            </p>
                          </div>
                          <div className="flex flex-wrap gap-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void resolveConflict(conflict.id, "keep_local")}
                            >
                              Keep local
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => void resolveConflict(conflict.id, "keep_remote")}
                            >
                              Keep cloud
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() =>
                                void resolveConflict(conflict.id, "manual_merge", {
                                  ...(conflict.localData as Record<string, unknown>),
                                  content: `${local?.content ?? ""}\n\n---\n\n${remote?.content ?? ""}`,
                                })
                              }
                            >
                              Merge both
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

          </TabsContent>
          <TabsContent value="data" className="space-y-5">
            {/* Data */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-lg">Data</CardTitle>
                    <CardDescription>Export, import, and reset your local learning data.</CardDescription>
                  </div>
                  <Badge variant="secondary" className="gap-1">
                    <HardDrive className="w-3 h-3" /> {formatBytes(storageBytes)}
                  </Badge>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="p-4 rounded-lg bg-surface border border-border space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <Download className="w-5 h-5 text-accent-cyan" />
                      <div>
                        <h4 className="text-sm font-medium">Export Progress</h4>
                        <p className="text-xs text-muted-foreground">
                          Versioned JSON backup of all local learning data
                        </p>
                      </div>
                    </div>
                    <Button
                      onClick={() => void handleExport()}
                      disabled={busy}
                      variant="default"
                      className="gap-2"
                      data-testid="export-progress"
                    >
                      Export
                    </Button>
                  </div>

                  <div className="flex items-center justify-between pt-3 border-t border-border/50">
                    <div className="flex items-center gap-3">
                      <Upload className="w-5 h-5 text-accent-violet" />
                      <div>
                        <h4 className="text-sm font-medium">Import Backup</h4>
                        <p className="text-xs text-muted-foreground">
                          Validate a JSON export, then merge or replace local data
                        </p>
                      </div>
                    </div>
                    <div>
                      <input
                        ref={fileInputRef}
                        type="file"
                        aria-label="Import learning data JSON file"
                        accept="application/json,.json"
                        className="sr-only"
                        data-testid="import-file-input"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (file) void handleImportFile(file);
                        }}
                      />
                      <Button
                        onClick={() => fileInputRef.current?.click()}
                        disabled={busy}
                        variant="outline"
                        className="gap-2"
                        data-testid="import-choose-file"
                      >
                        Choose File
                      </Button>
                    </div>
                  </div>

                  {importPreviewState && (
                    <div className="p-3 rounded-lg bg-muted/50 border border-border mt-3 space-y-2">
                      <h4 className="text-sm font-medium">Import Preview</h4>
                      {!importPreviewState.valid ? (
                        <div className="text-xs text-status-error">
                          {importPreviewState.errors.join("; ")}
                        </div>
                      ) : (
                        <>
                          <p className="text-xs text-muted-foreground">
                            Schema v{importPreviewState.schemaVersion} · Exported{" "}
                            {formatTime(importPreviewState.exportedAt)}
                          </p>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                            <div>Lessons: {importPreviewState.counts.lessonProgress}</div>
                            <div>Resources: {importPreviewState.counts.resourceProgress}</div>
                            <div>Notes: {importPreviewState.counts.notes}</div>
                            <div>Bookmarks: {importPreviewState.counts.bookmarks}</div>
                            <div>Study sessions: {importPreviewState.counts.studySessions}</div>
                            <div>Quiz attempts: {importPreviewState.counts.quizAttempts}</div>
                            <div>Projects: {importPreviewState.counts.projectProgress}</div>
                            <div>Roadmap: {importPreviewState.counts.roadmapState}</div>
                          </div>
                          <div className="flex flex-wrap gap-2 pt-1">
                            <Button
                              onClick={() => setImportMode("merge")}
                              variant={importMode === "merge" ? "default" : "outline"}
                              size="sm"
                            >
                              Merge
                            </Button>
                            <Button
                              onClick={() => setImportMode("replace")}
                              variant={importMode === "replace" ? "default" : "outline"}
                              size="sm"
                            >
                              Replace local data
                            </Button>
                            <Button
                              onClick={() => void handleImportApply()}
                              variant="secondary"
                              size="sm"
                              data-testid="import-apply"
                            >
                              Apply Import
                            </Button>
                            <Button
                              onClick={() => {
                                setImportPreviewState(null);
                                setImportFile(null);
                              }}
                              variant="ghost"
                              size="sm"
                            >
                              Cancel
                            </Button>
                          </div>
                        </>
                      )}
                    </div>
                  )}

                </div>

                <p className="text-xs text-muted-foreground">
                  Local storage: <span className="font-mono">{formatBytes(storageBytes)}</span> used by this browser origin.
                </p>

                <div className="mt-8 rounded-[var(--radius-content)] border border-status-error/40 bg-status-error/5 p-4 flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <Database className="w-5 h-5 text-status-error shrink-0" />
                    <div>
                      <h4 className="text-sm font-semibold text-status-error">Danger zone: Reset local data</h4>
                      <p className="text-xs text-muted-foreground">
                        Delete local learning progress on this device. A pre-reset backup snapshot is retained.
                      </p>
                    </div>
                  </div>
                  <Button
                    onClick={() => void handleReset()}
                    variant="destructive"
                    size="sm"
                    className="gap-2"
                    data-testid="reset-local-data"
                  >
                    Reset All
                  </Button>
                </div>

                {exportNotice && (
                  <div className="p-3 rounded-lg bg-status-success/15 border border-status-success/30 text-status-success text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4" /> Export downloaded successfully.
                  </div>
                )}
                {importNotice && (
                  <div className="p-3 rounded-lg bg-status-success/15 border border-status-success/30 text-status-success text-xs flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4" /> {importNotice}
                  </div>
                )}
              </CardContent>
            </Card>

          </TabsContent>
          <TabsContent value="privacy" className="space-y-5">
            {/* Privacy */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Privacy</CardTitle>
                <CardDescription>Understand how your learning data is handled.</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="p-3 rounded-lg bg-surface border border-border">
                  <h4 className="text-sm font-semibold text-foreground">Data Privacy</h4>
                  <p className="text-xs text-muted-foreground">
                    Your learning data is synchronized to PostgreSQL so it survives device changes.
                    OAuth tokens are never stored in IndexedDB. Your data is private to your account.
                  </p>
                </div>
                <div className="p-3 rounded-lg bg-surface border border-border">
                  <h4 className="text-sm font-semibold text-foreground">Device Identity</h4>
                  <p className="text-xs text-muted-foreground font-mono break-all">
                    Device ID: {deviceId ?? "Not available"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    A random UUID is generated on first use for sync provenance and deduplication.
                    No hardware, browser, IP, or screen fingerprinting is used.
                  </p>
                </div>
                <AnalyticsOptOut />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </PageLayout>
  );
}
