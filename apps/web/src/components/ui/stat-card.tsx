import { cn } from "cn";
import { Skeleton } from "./skeleton";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "./card";
import { Caption, H2 } from "#/components/typography";

type SummaryCardProps = { loading: true } | { loading?: false; label: string; value: string };

export function SummaryCard(props: SummaryCardProps) {
  return (
    <Card
      size="sm"
      variant="secondary"
      className="justify-center @max-3xl:justify-start @max-3xl:[--card-spacing:--spacing(3)]"
    >
      <CardHeader className="@max-3xl:h-full @max-3xl:content-between">
        <CardDescription className="font-strong @max-3xl/page:text-compact/tight">
          {props.loading ? <Skeleton className="h-4 w-24" /> : props.label}
        </CardDescription>
        <CardTitle>
          {props.loading ? (
            <Skeleton className="h-8 w-32" />
          ) : (
            <H2 className="tabular-nums @max-3xl/page:text-lg/tight">{props.value}</H2>
          )}
        </CardTitle>
      </CardHeader>
    </Card>
  );
}

type StatCardProps = { label: string; value: string; note: string; featured?: boolean };

export function StatCard({ label, value, note, featured }: StatCardProps) {
  return (
    <Card
      className={cn(
        "gap-1.5 rounded-panel-md [--card-spacing:0.95rem] @max-stats:[--card-spacing:0.8rem]",
        featured &&
          "@max-stats:col-span-full @max-stats:grid @max-stats:grid-cols-[1fr_auto] @max-stats:items-center @max-stats:gap-0",
      )}
    >
      <CardHeader>
        <CardTitle variant="label" className="leading-label">
          {label}
        </CardTitle>
      </CardHeader>
      <CardContent
        className={cn(
          "mt-auto",
          featured &&
            "@max-stats:col-start-2 @max-stats:row-span-2 @max-stats:row-start-1 @max-stats:mt-0",
        )}
      >
        <H2
          size="fluid"
          className={cn("text-brand tabular-nums", featured && "@max-stats:text-3xl/heading")}
        >
          {value}
        </H2>
      </CardContent>
      <CardFooter>
        <Caption className="text-pretty">{note}</Caption>
      </CardFooter>
    </Card>
  );
}
