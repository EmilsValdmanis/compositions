import { and, count, desc, eq, isNull, sql } from "drizzle-orm";
import {
  adminAnalyticsSchema,
  adminBugReportDetailSchema,
  adminBugReportPageSchema,
  type AdminAnalyticsRange,
} from "@compositions/protocol/http";
import type { Database } from "./client";
import { pageInfo, type Page } from "./players";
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
      .offset((page.page - 1) * page.pageSize),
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

// Convert *local dates* to UTC boundaries in Postgres. Equal calendar
// windows can contain different numbers of hours at DST transitions.
export async function analytics(db: Database, { from, to }: AdminAnalyticsRange) {
  const local = (date: string) => sql`${date}::date::timestamp at time zone 'Europe/Riga'`;
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
  const shift = (n: number) =>
    new Date(Date.parse(from) + n * 86_400_000).toISOString().slice(0, 10);
  const end = shift(days);

  async function totals(start: string, until: string) {
    const lower = local(start),
      upper = local(until);
    const [row] = await db.execute(sql`
      with selected as (
        select id, status, playtime_seconds from games where started_at >= ${lower} and started_at < ${upper}
      ), resolved as (
        select extract(epoch from (completed_at - created_at)) as seconds from game_bug_reports
        where completed_at >= ${lower} and completed_at < ${upper}
      )
      select count(*)::int as games,
        (select count(distinct r.user_id)::int from game_results r join selected s on s.id=r.game_id) as "activePlayers",
        coalesce(sum(playtime_seconds),0)::double precision as "activePlaytimeSeconds",
        coalesce(count(*) filter(where status='completed')::double precision /
          nullif(count(*) filter(where status<>'in_progress'),0),0) as "healthyFinishRate",
        (select count(*)::int from game_bug_reports where created_at >= ${lower} and created_at < ${upper}) as "bugReports",
        (select count(*)::int from resolved) as "bugsResolved",
        coalesce((select percentile_cont(0.5) within group (order by seconds) from resolved),0) as "medianBugResolutionSeconds"
      from selected
    `);
    return row;
  }

  const lower = local(from),
    upper = local(end);
  const [current, previous, points] = await Promise.all([
    totals(from, end),
    totals(shift(-days), from),
    db.execute(sql`
      with calendar as (
        select ${from}::date + i as day from generate_series(0,${days - 1}::int) as i
      ), selected as (
        select id,status,(started_at at time zone 'Europe/Riga')::date as day
        from games where started_at >= ${lower} and started_at < ${upper}
      ), people as (
        select distinct day,r.user_id from selected s join game_results r on r.game_id=s.id
      ), first_day as (
        -- First day in this window. A single earlier game is enough
        -- to exclude a player from the newcomer count.
        select user_id, min(day) as day from people group by user_id
      ), newcomers as (
        select f.day, count(*)::int as total from first_day f where not exists (
          select 1 from game_results r join games g on g.id=r.game_id
          where r.user_id=f.user_id and g.started_at < ${lower}
        ) group by f.day
      ), players as (
        select day,count(*)::int as active from people group by day
      ), reported as (
        select (created_at at time zone 'Europe/Riga')::date as day,count(*)::int as total
        from game_bug_reports where created_at >= ${lower} and created_at < ${upper} group by day
      ), resolved as (
        select (completed_at at time zone 'Europe/Riga')::date as day,count(*)::int as total
        from game_bug_reports where completed_at >= ${lower} and completed_at < ${upper} group by day
      )
      select c.day::text as date,count(s.id)::int as games,
        coalesce(p.active,0) as "activePlayers",coalesce(n.total,0) as "newPlayers",
        coalesce(p.active,0)-coalesce(n.total,0) as "returningPlayers",
        count(*) filter(where s.status='completed')::int as completed,
        count(*) filter(where s.status='forfeit')::int as forfeit,
        count(*) filter(where s.status='mutual_end')::int as "mutualEnd",
        count(*) filter(where s.status='technical_abort')::int as "technicalAbort",
        count(*) filter(where s.status='abandoned')::int as abandoned,
        count(*) filter(where s.status='in_progress')::int as "inProgress",
        coalesce(b.total,0) as "bugReports", coalesce(r.total,0) as "bugsResolved"
      from calendar c left join selected s using (day) left join players p using (day)
      left join newcomers n using (day)
      left join reported b using (day)
      left join resolved r using (day)
      group by c.day,p.active,n.total,b.total,r.total order by c.day
    `),
  ]);
  return adminAnalyticsSchema.parse({ from, to, current, previous, points });
}
