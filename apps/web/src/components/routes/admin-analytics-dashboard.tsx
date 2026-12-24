import Alert02Icon from "@hugeicons/core-free-icons/Alert02Icon";
import ArrowLeftIcon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import ArrowRightIcon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import Calendar03Icon from "@hugeicons/core-free-icons/Calendar03Icon";
import RefreshIcon from "@hugeicons/core-free-icons/RefreshIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { useQuery } from "@tanstack/react-query";
import { lazy, Suspense, useReducer, useState } from "react";
import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert";
import { Button } from "#/components/ui/button";
import { Calendar } from "#/components/ui/calendar";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import { Popover, PopoverContent, PopoverTrigger } from "#/components/ui/popover";
import { Separator } from "#/components/ui/separator";
import { Skeleton } from "#/components/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "#/components/ui/toggle-group";
import { H1, H2 } from "#/components/typography";
import { type AdminAnalyticsRange, type AdminAnalyticsTotals } from "@compositions/protocol/http";
import { formatFullDate } from "#/lib/admin-analytics-format";
import { formatPlaytime } from "#/lib/format-playtime";
import { adminAnalyticsOptions } from "#/lib/admin-analytics";
import {
  analyticsPeriodRange,
  currentAnalyticsDate,
  shiftAnalyticsPeriod,
  type AnalyticsPeriod,
} from "#/lib/admin-analytics-date";
import { m } from "#/paraglide/messages.js";
import { getLocale, type Locale } from "#/paraglide/runtime.js";

// Reports and totals can render independently of the timeline.
const AnalyticsCharts = lazy(() => import("./admin-analytics-charts"));

const NUMBER_FORMATTERS: Record<Locale, Intl.NumberFormat> = {
  en: new Intl.NumberFormat("en"),
  lv: new Intl.NumberFormat("lv"),
};

const PERCENT_FORMATTERS: Record<Locale, Intl.NumberFormat> = {
  en: new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 }),
  lv: new Intl.NumberFormat("lv", { style: "percent", maximumFractionDigits: 1 }),
};

export function defaultDateRange(): AdminAnalyticsRange {
  return analyticsPeriodRange("month", currentAnalyticsDate());
}

function formatDateRange(value: AdminAnalyticsRange) {
  return `${formatFullDate(value.from)} – ${formatFullDate(value.to)}`;
}

export function DateRangePicker({
  value,
  onChange,
}: {
  value: AdminAnalyticsRange;
  onChange: (value: AdminAnalyticsRange) => void;
}) {
  const [open, setOpen] = useState(false);
  const [period, setPeriod] = useState<AnalyticsPeriod>("month");
  const [month, setMonth] = useState(value.from.slice(0, 7));
  const [calendarKey, resetCalendar] = useReducer((key: number) => key + 1, 0);
  const today = currentAnalyticsDate();

  function applyRange(nextRange: AdminAnalyticsRange, nextPeriod: AnalyticsPeriod) {
    setPeriod(nextPeriod);
    setMonth(nextRange.from.slice(0, 7));
    onChange(nextRange);
  }

  function applyPreset(nextPeriod: Exclude<AnalyticsPeriod, "custom">) {
    // A preset replaces any unfinished selection held by the calendar.
    resetCalendar();
    applyRange(analyticsPeriodRange(nextPeriod, today), nextPeriod);
  }

  function movePeriod(amount: -1 | 1) {
    applyRange(shiftAnalyticsPeriod(value, period, amount), period);
  }

  return (
    <div className="range-controls">
      <Button
        variant="outline"
        size="icon"
        aria-label={m.admin_analytics_previous_period()}
        title={m.admin_analytics_previous_period()}
        onClick={() => movePeriod(-1)}
      >
        <HugeiconsIcon icon={ArrowLeftIcon} />
      </Button>
      <Popover
        open={open}
        onOpenChange={(nextOpen) => {
          setOpen(nextOpen);
          if (nextOpen) setMonth(value.from.slice(0, 7));
        }}
      >
        <PopoverTrigger
          render={
            <Button
              variant="outline"
              className="min-w-0 flex-1 justify-start sm:min-w-64 sm:flex-none"
            />
          }
        >
          <HugeiconsIcon icon={Calendar03Icon} data-icon="inline-start" />
          <span className="text-center leading-tight text-balance whitespace-normal">
            {formatDateRange(value)}
          </span>
        </PopoverTrigger>
        <PopoverContent
          data-range-selector=""
          align="end"
          className="max-h-(--available-height) w-auto max-w-(--available-width) overflow-auto overscroll-contain"
          initialFocus='[data-slot="calendar-day"][tabindex="0"]'
        >
          <div>
            <ToggleGroup
              deselectable={false}
              value={period === "custom" ? [] : [period]}
              onValueChange={(nextValue) => {
                const nextPeriod = nextValue[0];
                if (nextPeriod === "week" || nextPeriod === "month" || nextPeriod === "year") {
                  applyPreset(nextPeriod);
                }
              }}
              variant="outline"
              size="sm"
              spacing={0}
              className="grid w-full grid-cols-3"
              aria-label={m.admin_analytics_date_presets()}
            >
              <ToggleGroupItem value="week">{m.admin_analytics_this_week()}</ToggleGroupItem>
              <ToggleGroupItem value="month">{m.admin_analytics_this_month()}</ToggleGroupItem>
              <ToggleGroupItem value="year">{m.admin_analytics_this_year()}</ToggleGroupItem>
            </ToggleGroup>
          </div>
          <Separator />
          <Calendar
            key={calendarKey}
            mode="range"
            today={today}
            value={[value.from, value.to]}
            maxDays={366}
            onAnchorChange={(anchor) => {
              if (anchor) setPeriod("custom");
            }}
            onValueChange={(range) => {
              if (Array.isArray(range) && range[0] && range[1]) {
                applyRange({ from: range[0], to: range[1] }, "custom");
              }
            }}
            locale={getLocale()}
            month={month}
            onMonthChange={setMonth}
            className="mx-auto"
          />
        </PopoverContent>
      </Popover>
      <Button
        variant="outline"
        size="icon"
        aria-label={m.admin_analytics_next_period()}
        title={m.admin_analytics_next_period()}
        onClick={() => movePeriod(1)}
      >
        <HugeiconsIcon icon={ArrowRightIcon} />
      </Button>
    </div>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <Card size="sm">
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle>
          <H2 className="tabular-nums">{value}</H2>
        </CardTitle>
      </CardHeader>
    </Card>
  );
}

function SummaryGrid({ current }: { current: AdminAnalyticsTotals }) {
  const numberFormatter = NUMBER_FORMATTERS[getLocale()];
  return (
    <div className="admin-totals">
      <SummaryCard label={m.games_played()} value={numberFormatter.format(current.games)} />
      <SummaryCard
        label={m.admin_analytics_active_players()}
        value={numberFormatter.format(current.activePlayers)}
      />
      <SummaryCard
        label={m.total_playtime()}
        value={formatPlaytime(current.activePlaytimeSeconds, "round")}
      />
      <SummaryCard
        label={m.admin_analytics_healthy_finish_rate()}
        value={PERCENT_FORMATTERS[getLocale()].format(current.healthyFinishRate)}
      />
    </div>
  );
}

function ChartSkeleton() {
  return (
    <div className="admin-charts">
      {Array.from({ length: 4 }, (_, index) => (
        <Card key={index} size="sm">
          <CardHeader>
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-4 w-56 max-w-full" />
          </CardHeader>
          <CardContent>
            <Skeleton className="h-64 w-full" />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}

function AnalyticsSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <div className="admin-totals">
        {Array.from({ length: 4 }, (_, index) => (
          <Card key={index} size="sm">
            <CardHeader>
              <Skeleton className="h-4 w-24" />
              <Skeleton className="h-8 w-32" />
            </CardHeader>
          </Card>
        ))}
      </div>
      <ChartSkeleton />
    </div>
  );
}

export function AdminAnalyticsDashboard({
  getOptions = adminAnalyticsOptions,
}: {
  getOptions?: typeof adminAnalyticsOptions;
}) {
  const [dateRange, setDateRange] = useState(defaultDateRange);
  const { data, isError, isPending, refetch } = useQuery(getOptions(dateRange));

  return (
    <Card data-analytics="" className="min-w-0">
      <CardHeader className="flex flex-col flex-wrap sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1.5">
          <CardTitle>
            <H1>{m.admin_analytics_title()}</H1>
          </CardTitle>
          <CardDescription>{m.admin_analytics_description()}</CardDescription>
        </div>
        <DateRangePicker value={dateRange} onChange={setDateRange} />
      </CardHeader>
      <CardContent>
        {isError ? (
          <Alert variant="destructive">
            <HugeiconsIcon icon={Alert02Icon} aria-hidden="true" />
            <AlertTitle>{m.admin_analytics_error()}</AlertTitle>
            <AlertDescription className="flex flex-col items-start">
              <span>{m.admin_analytics_error_description()}</span>
              <Button variant="outline" size="sm" className="mt-3" onClick={() => void refetch()}>
                <HugeiconsIcon icon={RefreshIcon} data-icon="inline-start" />
                {m.try_again()}
              </Button>
            </AlertDescription>
          </Alert>
        ) : isPending || !data ? (
          <AnalyticsSkeleton />
        ) : (
          <div className="flex min-w-0 flex-col gap-4">
            <SummaryGrid current={data.current} />
            <Suspense fallback={<ChartSkeleton />}>
              <AnalyticsCharts analytics={data} />
            </Suspense>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
