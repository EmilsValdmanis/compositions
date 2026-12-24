import type { ReactNode } from "react";
import type { AdminAnalytics } from "@compositions/protocol/http";
import { Chart } from "#/components/ui/chart";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import { chartDateLabels } from "#/lib/admin-analytics-format";
import { formatPlaytime } from "#/lib/format-playtime";
import { m } from "#/paraglide/messages.js";

function AnalyticsChartCard({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <Card size="sm" className="min-w-0">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="min-w-0">{children}</CardContent>
    </Card>
  );
}

export default function AnalyticsCharts({ analytics }: { analytics: AdminAnalytics }) {
  type Field = Exclude<keyof AdminAnalytics["points"][number], "date">;
  type ChartConfig = Partial<Record<Field, { label: string; color: string }>>;
  const labels = analytics.points.map(({ date }) => chartDateLabels(date));
  const series = (config: ChartConfig) =>
    (Object.keys(config) as Field[]).map((key) => ({
      ...config[key]!,
      values: analytics.points.map((point) => point[key]),
    }));
  const usageConfig = {
    games: { label: m.games_label(), color: "var(--chart-1)" },
    activePlayers: { label: m.admin_analytics_active_players(), color: "var(--chart-3)" },
  } satisfies ChartConfig;
  const playersConfig = {
    newPlayers: { label: m.admin_analytics_new_players(), color: "var(--chart-2)" },
    returningPlayers: { label: m.admin_analytics_returning_players(), color: "var(--chart-4)" },
  } satisfies ChartConfig;

  const outcomeConfig = {
    completed: { label: m.admin_analytics_completed(), color: "var(--chart-1)" },
    forfeit: { label: m.forfeit(), color: "var(--chart-2)" },
    mutualEnd: { label: m.admin_analytics_mutual_end(), color: "var(--chart-3)" },
    technicalAbort: { label: m.admin_analytics_technical_abort(), color: "var(--chart-4)" },
    abandoned: { label: m.admin_analytics_abandoned(), color: "var(--chart-5)" },
    inProgress: { label: m.admin_analytics_in_progress(), color: "var(--muted-foreground)" },
  } satisfies ChartConfig;

  const bugConfig = {
    bugReports: { label: m.admin_analytics_reports_created(), color: "var(--chart-2)" },
    bugsResolved: { label: m.admin_analytics_reports_resolved(), color: "var(--chart-4)" },
  } satisfies ChartConfig;
  const medianResolution =
    analytics.current.bugsResolved > 0
      ? formatPlaytime(analytics.current.medianBugResolutionSeconds, "round")
      : "—";
  return (
    <div className="admin-charts">
      <AnalyticsChartCard
        title={m.admin_analytics_usage_trend()}
        description={m.admin_analytics_usage_trend_description()}
      >
        <Chart
          title={m.admin_analytics_usage_trend()}
          mode="line"
          labels={labels}
          series={series(usageConfig)}
        />
      </AnalyticsChartCard>

      <AnalyticsChartCard
        title={m.admin_analytics_player_mix()}
        description={m.admin_analytics_player_mix_description()}
      >
        <Chart
          title={m.admin_analytics_player_mix()}
          mode="stack"
          labels={labels}
          series={series(playersConfig)}
        />
      </AnalyticsChartCard>

      <AnalyticsChartCard
        title={m.admin_analytics_game_outcomes()}
        description={m.admin_analytics_game_outcomes_description()}
      >
        <Chart
          title={m.admin_analytics_game_outcomes()}
          mode="stack"
          labels={labels}
          series={series(outcomeConfig)}
        />
      </AnalyticsChartCard>

      <AnalyticsChartCard
        title={m.admin_analytics_bug_activity()}
        description={m.admin_analytics_bug_activity_description({ median: medianResolution })}
      >
        <Chart
          title={m.admin_analytics_bug_activity()}
          mode="area"
          labels={labels}
          series={series(bugConfig)}
        />
      </AnalyticsChartCard>
    </div>
  );
}
