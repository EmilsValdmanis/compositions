import { and, count, desc, eq, isNull, sql } from "drizzle-orm";
import { adminBugReportDetailSchema, adminBugReportPageSchema } from "@compositions/protocol/http";
import type { Database } from "./client";
import { pageInfo, type Page, pageOffset } from "./pagination";
import { reports } from "./schema";

export async function bugReports(db: Database, page: Page) {
  const [rows, [total]] = await Promise.all([
    db
      .select({
        id: reports.id,
        roomCode: reports.roomCode,
        reporterPlayerId: reports.reporterPlayerId,
        description: reports.description,
        round: reports.round,
        turn: reports.turn,
        requestedAbort: reports.requestedAbort,
        createdAt: reports.createdAt,
      })
      .from(reports)
      .where(isNull(reports.completedAt))
      .orderBy(desc(reports.createdAt), desc(reports.id))
      .limit(page.pageSize)
      .offset(pageOffset(page)),
    db.select({ items: count() }).from(reports).where(isNull(reports.completedAt)),
  ]);
  return adminBugReportPageSchema.parse({
    ...pageInfo(page, total!.items),
    reports: rows.map((r) => ({ ...r, createdAt: r.createdAt.toISOString() })),
  });
}
const openReport = (id: string) => and(eq(reports.id, id), isNull(reports.completedAt));
export async function bugReport(db: Database, id: string) {
  const [r] = await db.select().from(reports).where(openReport(id));
  return r
    ? adminBugReportDetailSchema.parse({
        ...r,
        reporterUserId: r.reporterUserId ?? undefined,
        createdAt: r.createdAt.toISOString(),
      })
    : null;
}
export async function completeReport(db: Database, id: string) {
  const [r] = await db
    .update(reports)
    .set({ completedAt: sql`now()` })
    .where(openReport(id))
    .returning({ id: reports.id });
  return !!r;
}
