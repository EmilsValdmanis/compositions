import type { ReactNode } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";

export function AdminPage({ children }: { children: ReactNode }) {
  return (
    <section className="@container/page mx-auto grid w-full max-w-7xl flex-none grid-cols-1 gap-5 pb-2.5">
      {children}
    </section>
  );
}

export function ChartGrid({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-1 gap-3.5 @[59rem]:grid-cols-2">{children}</div>;
}

export function AnalyticsChartCard({
  title,
  description,
  children,
}: {
  title: ReactNode;
  description: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card
      size="sm"
      variant="outline"
      className="min-w-0 @max-[30rem]:[--card-spacing:--spacing(3)]"
    >
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="mt-auto min-w-0">{children}</CardContent>
    </Card>
  );
}
