import { CourseEntrance } from "@/components/entrance/course-entrance";
import { SettingsWorkspace } from "./settings-workspace";

export default async function SettingsPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { callbackUrl, resume, tab } = await searchParams;
  if (callbackUrl === "/") return <CourseEntrance />;

  const path = callbackUrl ?? resume;
  const destination = typeof path === "string" &&
    /^\/(dashboard|curriculum|roadmap|resources|projects|practice|saved|analytics|onboarding)(\/[\w-]+)*$/.test(path)
    ? path : undefined;
  return <SettingsWorkspace destination={destination} initialTab={tab === "sync" ? "sync" : "account"} />;
}
