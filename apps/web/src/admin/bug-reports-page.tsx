import Alert02Icon from "@hugeicons/core-free-icons/Alert02Icon";
import Bug01Icon from "@hugeicons/core-free-icons/Bug01Icon";
import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
import RefreshIcon from "@hugeicons/core-free-icons/RefreshIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "#/components/ui/toast";
import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "#/components/ui/card";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "#/components/ui/empty";
import { ItemGroup } from "#/components/ui/item";
import { Pagination } from "#/components/ui/pagination";
import { ScrollArea } from "#/components/ui/scroll-area";
import { Separator } from "#/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "#/components/ui/sheet";
import { Skeleton } from "#/components/ui/skeleton";
import { Spinner } from "#/components/ui/spinner";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "#/components/ui/table";
import { Caption, H2, H3, P } from "#/components/typography";
import type { AdminBugReportDetail, AdminBugReportPage } from "@compositions/protocol/http";
import {
  adminBugReportDetailKey,
  adminBugReportsKey,
  adminBugReportDetailOptions,
  adminBugReportPageOptions,
  completeAdminBugReport,
} from "#/lib/admin-bug-reports";
import { m } from "#/paraglide/messages.js";
import { AdminAnalyticsDashboard } from "./analytics-dashboard";
import { formatDateTime } from "#/lib/format-date-time";
import { AdminPage } from "./admin-layout";
import { DetailItem } from "./detail-item";
import { GameStateViewer } from "./game-state-viewer";

function ReportMetadata({ report }: { report: AdminBugReportDetail }) {
  return (
    <ItemGroup variant="details" className="grid grid-cols-2">
      <DetailItem className="max-sm:col-span-full" label={m.admin_report_id()} value={report.id} />
      <DetailItem className="max-sm:col-span-full" label={m.admin_room()} value={report.roomCode} />
      <DetailItem
        className="max-sm:col-span-full"
        label={m.admin_reporter_player()}
        value={report.reporterPlayerId}
      />
      <DetailItem
        className="max-sm:col-span-full"
        label={m.admin_reporter_user()}
        value={report.reporterUserId ?? m.admin_anonymous_player()}
      />
      <DetailItem label={m.round()} value={report.round} />
      <DetailItem label={m.turn()} value={report.turn} />
      <DetailItem
        className="max-sm:col-span-full"
        label={m.admin_reported_at()}
        value={formatDateTime(report.createdAt)}
      />
      <DetailItem
        className="max-sm:col-span-full"
        label={m.admin_abort_requested()}
        value={report.requestedAbort ? m.yes() : m.no()}
      />
    </ItemGroup>
  );
}

function ReportDetailSkeleton() {
  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      <Skeleton className="h-24 w-full" />
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-72 w-full" />
    </div>
  );
}

function ReportDetailSheet({
  reportId,
  onOpenChange,
  onCompleted,
}: {
  reportId: string | null;
  onOpenChange: (open: boolean) => void;
  onCompleted: () => void;
}) {
  const queryClient = useQueryClient();
  const { data, isError, isPending, refetch } = useQuery(adminBugReportDetailOptions(reportId));
  const completeReport = useMutation({
    mutationFn: (id: string) => completeAdminBugReport({ data: id }),
    onSuccess: async (_, completedReportId) => {
      queryClient.removeQueries({ queryKey: adminBugReportDetailKey(completedReportId) });
      await queryClient.invalidateQueries({ queryKey: adminBugReportsKey });
      toast.success(m.admin_report_completed());
      onCompleted();
    },
    onError: () => {
      toast.error(m.admin_report_complete_error());
    },
  });

  return (
    <Sheet open={reportId !== null} onOpenChange={onOpenChange}>
      <SheetContent className="w-full! max-w-[58rem]! min-w-0 overflow-hidden">
        <SheetHeader variant="muted" className="shrink-0">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between [@media(height<30rem)]:gap-1">
            <div className="flex min-w-0 flex-col gap-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={data?.requestedAbort ? "destructive" : "secondary"}>
                  {data?.requestedAbort ? m.admin_abort_requested() : m.admin_report_only()}
                </Badge>
                {data ? <Badge variant="outline">{data.roomCode}</Badge> : null}
              </div>
              <SheetTitle>{m.admin_bug_report_detail()}</SheetTitle>
              <SheetDescription>
                {data ? formatDateTime(data.createdAt) : m.admin_loading_report()}
              </SheetDescription>
            </div>
            <Button
              size="sm"
              disabled={!data || completeReport.isPending}
              onClick={() => {
                if (data) completeReport.mutate(data.id);
              }}
            >
              {completeReport.isPending ? (
                <Spinner data-icon="inline-start" />
              ) : (
                <HugeiconsIcon icon={CheckmarkCircle02Icon} data-icon="inline-start" />
              )}
              {m.admin_mark_resolved()}
            </Button>
          </div>
        </SheetHeader>

        <ScrollArea className="min-h-0 min-w-0 flex-1 overscroll-contain">
          {isPending ? (
            <ReportDetailSkeleton />
          ) : isError || !data ? (
            <div className="p-4 sm:p-6">
              <Alert variant="destructive">
                <HugeiconsIcon icon={Alert02Icon} aria-hidden="true" />
                <AlertTitle>{m.admin_report_load_error()}</AlertTitle>
                <AlertDescription className="flex flex-col items-start">
                  <span>{m.admin_report_load_error_description()}</span>
                  <Button
                    variant="outline"
                    size="sm"
                    className="mt-3"
                    onClick={() => void refetch()}
                  >
                    <HugeiconsIcon icon={RefreshIcon} data-icon="inline-start" />
                    {m.try_again()}
                  </Button>
                </AlertDescription>
              </Alert>
            </div>
          ) : (
            <div className="flex w-full max-w-full min-w-0 flex-col gap-6 overflow-x-hidden p-4 sm:p-6">
              <section className="flex min-w-0 flex-col gap-3">
                <Caption className="tracking-widest uppercase">{m.admin_report()}</Caption>
                <P size="lg" className="rounded-2xl bg-secondary p-4 text-pretty wrap-anywhere">
                  {data.description}
                </P>
              </section>
              <ReportMetadata report={data} />
              <Separator />
              <section className="flex min-w-0 flex-col gap-3">
                <div>
                  <H3>{m.admin_game_state()}</H3>
                  <P size="sm" className="text-muted-foreground">
                    {m.admin_game_state_description()}
                  </P>
                </div>
                <GameStateViewer report={data} />
              </section>
            </div>
          )}
        </ScrollArea>
      </SheetContent>
    </Sheet>
  );
}

function ReportsTable({
  reports,
  isFetching,
  onSelect,
}: {
  reports: AdminBugReportPage;
  isFetching: boolean;
  onSelect: (reportId: string) => void;
}) {
  return (
    <Table
      aria-label={m.admin_bug_reports()}
      stackAt="59rem"
      aria-busy={isFetching}
      containerClassName="max-w-full overscroll-x-contain"
    >
      <TableHeader>
        <TableRow>
          <TableHead>{m.admin_reported_at()}</TableHead>
          <TableHead>{m.admin_room()}</TableHead>
          <TableHead>{m.admin_description()}</TableHead>
          <TableHead>{m.admin_position()}</TableHead>
          <TableHead>{m.admin_kind()}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {reports.reports.map((report) => (
          <TableRow
            key={report.id}
            className="cursor-pointer stacked:grid-cols-[1fr_auto]"
            onClick={() => onSelect(report.id)}
          >
            <TableCell>
              <time dateTime={report.createdAt}>{formatDateTime(report.createdAt)}</time>
            </TableCell>
            <TableCell className="stacked:justify-self-end">
              <Button type="button" variant="secondary" size="sm" aria-haspopup="dialog">
                {report.roomCode}
              </Button>
            </TableCell>
            <TableCell className="max-w-md stacked:col-span-full">
              <span className="line-clamp-2 text-wrap wrap-anywhere">{report.description}</span>
            </TableCell>
            <TableCell variant="muted">
              {m.admin_round_turn_short({ round: report.round, turn: report.turn })}
            </TableCell>
            <TableCell className="stacked:justify-self-end">
              <Badge variant={report.requestedAbort ? "destructive" : "secondary"}>
                {report.requestedAbort ? m.admin_abort() : m.admin_report_only()}
              </Badge>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function AdminBugReportsPage({ initialPage }: { initialPage: AdminBugReportPage }) {
  const [page, setPage] = useState(1);
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const { data, isError, isFetching, isPending, refetch } = useQuery({
    ...adminBugReportPageOptions(page),
    initialData: page === 1 ? initialPage : undefined,
    placeholderData: keepPreviousData,
  });
  const reports = data ?? initialPage;

  return (
    <AdminPage>
      <AdminAnalyticsDashboard />
      <Card className="min-h-96 min-w-0">
        <CardHeader>
          <CardTitle>
            <H2 className="flex items-center gap-2">
              <HugeiconsIcon icon={Bug01Icon} aria-hidden="true" />
              {m.admin_incident_archive()}
            </H2>
          </CardTitle>
          <CardDescription>{m.admin_incident_archive_description()}</CardDescription>
        </CardHeader>

        {isError ? (
          <CardContent>
            <Alert variant="destructive">
              <HugeiconsIcon icon={Alert02Icon} aria-hidden="true" />
              <AlertTitle>{m.admin_reports_load_error()}</AlertTitle>
              <AlertDescription className="flex flex-col items-start">
                <span>{m.admin_reports_load_error_description()}</span>
                <Button variant="outline" size="sm" className="mt-3" onClick={() => void refetch()}>
                  <HugeiconsIcon icon={RefreshIcon} data-icon="inline-start" />
                  {m.try_again()}
                </Button>
              </AlertDescription>
            </Alert>
          </CardContent>
        ) : isPending ? (
          <CardContent className="grid min-h-64 place-items-center">
            <Spinner />
          </CardContent>
        ) : reports.reports.length === 0 ? (
          <Empty className="min-h-64">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <HugeiconsIcon icon={Bug01Icon} aria-hidden="true" />
              </EmptyMedia>
              <EmptyTitle>{m.admin_no_bug_reports()}</EmptyTitle>
              <EmptyDescription>{m.admin_no_bug_reports_description()}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ReportsTable reports={reports} isFetching={isFetching} onSelect={setSelectedReportId} />
        )}

        {!isPending && reports.totalPages > 1 ? (
          <CardFooter className="flex-col justify-between sm:flex-row">
            <Caption className="tabular-nums">
              {m.page_of({ page: reports.page, total: reports.totalPages })}
            </Caption>
            <Pagination
              page={page}
              pageCount={reports.totalPages}
              onPageChange={setPage}
              disabled={isFetching}
            />
          </CardFooter>
        ) : null}
      </Card>

      <ReportDetailSheet
        reportId={selectedReportId}
        onOpenChange={(open) => {
          if (!open) setSelectedReportId(null);
        }}
        onCompleted={() => {
          setSelectedReportId(null);
          if (reports.reports.length === 1 && page > 1) {
            setPage((current) => current - 1);
          }
        }}
      />
    </AdminPage>
  );
}
