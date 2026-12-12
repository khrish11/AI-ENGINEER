import { NextRequest, NextResponse } from "next/server";
import { db } from "@/db";
import { canonicalLessons, canonicalPhases } from "@/db/schema";
import { and, asc, eq, sql } from "drizzle-orm";
import { withApiKeyAuth, extractApiKey } from "@/lib/auth/middleware";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const apiKey = extractApiKey(request);
  if (apiKey) {
    const auth = withApiKeyAuth(request);
    if (!(await auth).authorized) return (await auth).response;
  }

  try {
    const { searchParams } = new URL(request.url);
    const phase = searchParams.get("phase");
    const query = searchParams.get("query");
    const limit = Number.parseInt(searchParams.get("limit") || "10", 10);
    const phaseNumber = phase ? Number.parseInt(phase, 10) : undefined;
    if (!Number.isFinite(limit) || limit < 1 || (phase && !Number.isFinite(phaseNumber))) {
      return NextResponse.json({ success: false, error: "Invalid phase or limit" }, { status: 400 });
    }

    // Search needs canonical summaries only. Loading every lesson revision would
    // turn each keystroke into hundreds of unrelated database requests.
    const rows = await db.select({
      phaseSlug: canonicalPhases.defaultSlug,
      phaseNumber: canonicalPhases.phaseNumber,
      slug: canonicalLessons.currentSlug,
      title: canonicalLessons.defaultTitle,
      tagline: canonicalLessons.tagline,
      estimatedMinutes: canonicalLessons.estimatedMinutes,
    }).from(canonicalLessons)
      .innerJoin(canonicalPhases, eq(canonicalLessons.canonicalPhaseId, canonicalPhases.id))
      .where(and(
        phaseNumber !== undefined ? eq(canonicalPhases.phaseNumber, phaseNumber) : undefined,
        query ? sql`strpos(lower(concat(${canonicalLessons.defaultTitle}, ' ', coalesce(${canonicalLessons.tagline}, ''), ' ', ${canonicalLessons.currentSlug})), ${query.toLowerCase()}) > 0` : undefined,
      ))
      .orderBy(asc(canonicalPhases.phaseNumber), asc(canonicalLessons.currentSlug))
      .limit(limit);
    const results = rows.map(row => ({ ...row, slug: row.slug.split("/").at(-1)! }));

    return NextResponse.json({ success: true, data: results, total: results.length });
  } catch (error) {
    return NextResponse.json(
      { success: false, error: "Failed to search lessons", details: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 }
    );
  }
}
