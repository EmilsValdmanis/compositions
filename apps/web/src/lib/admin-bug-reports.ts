import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import { requestBackend } from "./backend-request";

import { adminBugReportPageSchema, adminBugReportDetailSchema } from "@compositions/protocol/http";

export const ADMIN_BUG_REPORT_PAGE_SIZE = 20;

export const getAdminBugReports = createServerFn({ method: "GET" })
  .validator(
    z.object({
      page: z.number().int().positive(),
      pageSize: z.number().int().min(1).max(100).default(ADMIN_BUG_REPORT_PAGE_SIZE),
    }),
  )
  .handler(async ({ data }) => {
    setResponseHeader("cache-control", "private, no-store");
    const search = new URLSearchParams({
      page: String(data.page),
      pageSize: String(data.pageSize),
    });
    const response = await requestBackend(`/api/admin/bug-reports?${search}`, {
      forwardSession: true,
    });
    if (!response.ok) throw new Error(`failed to load admin bug reports: ${response.status}`);
    return adminBugReportPageSchema.parse(await response.json());
  });

export const getAdminBugReport = createServerFn({ method: "GET" })
  .validator(z.uuid())
  .handler(async ({ data: reportId }) => {
    setResponseHeader("cache-control", "private, no-store");
    const response = await requestBackend(
      `/api/admin/bug-reports/${encodeURIComponent(reportId)}`,
      { forwardSession: true },
    );
    if (!response.ok) throw new Error(`failed to load admin bug report: ${response.status}`);
    return adminBugReportDetailSchema.parse(await response.json());
  });

export const completeAdminBugReport = createServerFn({ method: "POST" })
  .validator(z.uuid())
  .handler(async ({ data: reportId }) => {
    const response = await requestBackend(
      `/api/admin/bug-reports/${encodeURIComponent(reportId)}/complete`,
      { method: "POST", forwardSession: true },
    );
    if (!response.ok) throw new Error(`failed to complete admin bug report: ${response.status}`);
    return reportId;
  });

export const adminBugReportsKey = ["admin", "bug-reports"] as const;

export function adminBugReportDetailKey(reportId: string | null) {
  return ["admin", "bug-report", reportId];
}

export function adminBugReportPageOptions(page: number) {
  return queryOptions({
    queryKey: [...adminBugReportsKey, page],
    queryFn: () => getAdminBugReports({ data: { page, pageSize: ADMIN_BUG_REPORT_PAGE_SIZE } }),
    staleTime: 15_000,
  });
}

export function adminBugReportDetailOptions(reportId: string | null) {
  return queryOptions({
    queryKey: adminBugReportDetailKey(reportId),
    queryFn: () => getAdminBugReport({ data: reportId! }),
    enabled: reportId !== null,
    staleTime: 60_000,
  });
}
