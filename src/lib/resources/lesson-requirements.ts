import type { ResourceView } from "./service";

/** Resources in these lesson roles are part of required study; all other
 * lesson-linked resources are optional enrichment. Keep this predicate shared
 * between resource grouping and lesson completion availability. */
export function isRequiredLessonResource(resource: ResourceView, lessonId: string): boolean {
  const role = resource.lessons.find((link) => link.lessonId === lessonId)?.role;
  return role === "primary" || role === "prerequisite";
}
