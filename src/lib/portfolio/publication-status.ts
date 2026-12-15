import { eq } from "drizzle-orm";
import { db as pg } from "@/db";
import { portfolioProfiles } from "@/db/schema";

/** Slim pre-stream existence check used by the proxy. Kept separate from the
 * full publication loader so the routing layer does not import portfolio
 * serialization, analytics, or project-catalog dependencies merely to decide
 * whether a public profile exists. */
export async function publishedProfileExists(username: string): Promise<boolean> {
  const rows = await pg
    .select({ published: portfolioProfiles.published })
    .from(portfolioProfiles)
    .where(eq(portfolioProfiles.username, username.toLowerCase()))
    .limit(1);
  return rows[0]?.published === true;
}
