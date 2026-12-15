import * as React from "react";
import { ResourceCard } from "@/components/resources/resource-card";
import type { ResourceView } from "@/lib/resources/service";
import { isRequiredLessonResource } from "@/lib/resources/lesson-requirements";
import { cn } from "@/lib/utils";

export interface ResourceListProps {
  resources: ResourceView[];
  emptyTitle?: string;
  emptyMessage?: string;
  emptyIcon?: React.ComponentType<{ className?: string }>;
  className?: string;
  columns?: 2 | 3;
  /** When set, progress actions are scoped to this lesson. */
  lessonId?: string;
}

export function ResourceList({
  resources,
  emptyTitle = "No resources found",
  emptyMessage = "Try adjusting your search or filters.",
  emptyIcon: EmptyIcon,
  className,
  columns = 3,
  lessonId,
}: ResourceListProps) {
  if (resources.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-surface/40 p-10 text-center">
        {EmptyIcon && (
          <EmptyIcon className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
        )}
        <h3 className="text-base font-semibold mb-1">{emptyTitle}</h3>
        <p className="text-sm text-muted-foreground max-w-md mx-auto">
          {emptyMessage}
        </p>
      </div>
    );
  }

  if (lessonId) {
    const role = (resource: ResourceView) => resource.lessons.find(link => link.lessonId === lessonId);
    const ordered = [...resources].sort((a, b) => (role(a)?.orderIndex ?? 0) - (role(b)?.orderIndex ?? 0));
    const required = ordered.filter(resource => isRequiredLessonResource(resource, lessonId));
    const enrichment = ordered.filter(resource => !required.includes(resource));
    return <div className={cn("space-y-6", className)}>
      <p className="text-sm leading-relaxed text-muted-foreground">Read the lesson first, then work through its primary and prerequisite resources in the listed order. Optional enrichment does not need to be exhausted. Confirm your work with “Resources complete” in Your progress; opening a link does not complete it.</p>
      {[["Required study", required], ["Optional enrichment", enrichment]].map(([title, entries]) => {
        const items = entries as ResourceView[];
        return items.length > 0 && <section key={String(title)} aria-label={String(title)}>
          <h3 className="mb-3 text-base font-semibold">{String(title)}</h3>
          <div className={cn("grid gap-4", columns === 2 ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3")}>
            {items.map(resource => <ResourceCard key={resource.id} resource={resource} lessonId={lessonId} />)}
          </div>
        </section>;
      })}
    </div>;
  }

  return (
    <div
      className={cn(
        "grid gap-4",
        columns === 2 ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3",
        className
      )}
    >
      {resources.map((resource) => (
        <ResourceCard key={resource.id} resource={resource} lessonId={lessonId} />
      ))}
    </div>
  );
}
