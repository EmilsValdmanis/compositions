import { queryOptions } from "@tanstack/react-query";
import { createServerFn } from "@tanstack/react-start";
import { setResponseHeader } from "@tanstack/react-start/server";
import { requestBackend } from "./backend-request";

import {
  adminAnalyticsSchema,
  adminAnalyticsRangeSchema,
  type AdminAnalyticsRange,
} from "@compositions/protocol/http";

export const getAdminAnalytics = createServerFn({ method: "GET" })
  .validator(adminAnalyticsRangeSchema)
  .handler(async ({ data }) => {
    setResponseHeader("cache-control", "private, no-store");
    const search = new URLSearchParams(data);
    const response = await requestBackend(`/api/admin/analytics?${search}`, {
      forwardSession: true,
    });
    if (!response.ok) throw new Error(`failed to load admin analytics: ${response.status}`);
    return adminAnalyticsSchema.parse(await response.json());
  });

export function adminAnalyticsOptions(dateRange: AdminAnalyticsRange) {
  return queryOptions({
    queryKey: ["admin", "analytics", dateRange.from, dateRange.to],
    queryFn: () => getAdminAnalytics({ data: dateRange }),
    staleTime: 60_000,
  });
}
