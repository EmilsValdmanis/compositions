import * as React from "react";

import { cn } from "cn";

const tableVariants = {
  default: "",
  ranking: [
    "table-fixed tabular-nums [&_td:last-child]:text-base/[inherit] [&_th]:leading-tight [&_th]:whitespace-normal [&_th]:text-muted-foreground [&_tr>:last-child]:pr-6.5",
    "@max-stats:[&_tr>:is(th,td)]:px-[0.3rem] @max-stats:[&_tr>:is(th,td)]:py-2 @max-stats:[&_tr>:last-child]:pr-[0.8rem]",
  ],
  scores: [
    "table-fixed tabular-nums [&_th]:font-heavy [&_th]:text-muted-foreground [&_td]:font-heavy [&_number-flow-react]:[--number-flow-mask-width:0.12em]",
    "@max-lg:[&_:is(th,td)]:px-[0.3rem] @max-lg:[&_:is(th,td)]:py-2 @max-lg:[&_:is(th,td)]:text-compact @max-lg:[&_th]:h-9 @max-lg:[&_tr>:first-child]:pl-[0.2rem]",
    "@max-lg:[&_td_button]:gap-[0.3rem] @max-lg:[&_td_button]:px-1 @max-lg:[&_td_button]:text-compact",
    "@max-[22rem]:[&_th]:text-fine @max-[22rem]:[&_:is(th,td)]:px-0.5 [&_tr>:last-child]:pr-[max(0.5rem,2%)]",
    "[@media(height<43rem)]:[&_th]:h-8 [@media(39rem<=height<43rem)]:[&_td]:py-1.25 compact-height:[&_td]:py-[0.2rem]",
  ],
  compact:
    "[&_:is(th,td)]:p-2.5 max-2xs:table-fixed max-2xs:[&_:is(th,td)]:px-[0.3rem] max-2xs:[&_:is(th,td)]:py-2",
};

function Table({
  className,
  containerClassName,
  containerRef,
  stackAt,
  variant = "default",
  ...props
}: React.ComponentProps<"table"> & {
  stackAt?: "56rem" | "59rem";
  variant?: keyof typeof tableVariants;
  containerClassName?: string;
  containerRef?: React.Ref<HTMLDivElement>;
}) {
  return (
    <div
      ref={containerRef}
      data-slot="table-container"
      className={cn(
        "relative w-full overflow-x-auto",
        variant === "scores" && "pt-0.5",
        stackAt === "56rem" && "@container/table",
        stackAt === "59rem" && "@container/wide-table",
        containerClassName,
      )}
    >
      <table
        data-slot="table"
        className={cn(
          "w-full caption-bottom text-sm aria-busy:opacity-60",
          tableVariants[variant],
          stackAt && [
            "tabular-nums stacked:block [&_:where(tr>:first-child)]:pl-6 [&_:where(tr>:last-child)]:pr-6",
            "stacked:[&_thead]:sr-only stacked:[&_tbody]:block stacked:[&_tr]:grid stacked:[&_tr]:items-center",
            "stacked:[&_tr]:gap-y-2.5 stacked:[&_tr]:border-t stacked:[&_tr]:border-b-0 stacked:[&_td]:p-0 stacked:[&_td]:whitespace-normal",
          ],
          stackAt === "56rem" &&
            "@max-4xl/table:[&_tr]:gap-x-1 @max-4xl/table:[&_tr]:p-3.5 @max-4xl/table:[&_td]:leading-label @max-stats/table:[&_tr]:px-2.5",
          stackAt === "59rem" &&
            "@max-[59rem]/wide-table:[&_tr]:gap-x-2 @max-[59rem]/wide-table:[&_tr]:p-4",
          className,
        )}
        {...props}
      />
    </div>
  );
}

function TableHeader({ className, ...props }: React.ComponentProps<"thead">) {
  return (
    <thead
      data-slot="table-header"
      className={cn("bg-card [&_tr]:border-b", className)}
      {...props}
    />
  );
}

function TableBody({ className, ...props }: React.ComponentProps<"tbody">) {
  return (
    <tbody
      data-slot="table-body"
      className={cn("[&_tr:last-child]:border-b-0", className)}
      {...props}
    />
  );
}

function TableFooter({
  className,
  highlighted,
  ...props
}: React.ComponentProps<"tfoot"> & { highlighted?: boolean }) {
  return (
    <tfoot
      data-slot="table-footer"
      className={cn(
        "border-t bg-muted font-semibold [&>tr]:last:border-b-0",
        highlighted && "border-t-2 border-primary bg-secondary inset-shadow-current",
        className,
      )}
      {...props}
    />
  );
}

function TableRow({ className, ...props }: React.ComponentProps<"tr">) {
  return (
    <tr
      data-slot="table-row"
      className={cn(
        "border-b transition-colors hover:bg-muted has-aria-expanded:bg-muted data-[state=selected]:bg-muted",
        "aria-[current=true]:bg-secondary aria-[current=true]:inset-shadow-current",
        className,
      )}
      {...props}
    />
  );
}

function TableHead({ className, ...props }: React.ComponentProps<"th">) {
  return (
    <th
      data-slot="table-head"
      className={cn(
        "h-12 px-3 text-left align-middle font-semibold whitespace-nowrap text-foreground [&:has([role=checkbox])]:pr-0",
        className,
      )}
      {...props}
    />
  );
}

const cellVariants = {
  default: "",
  title: "stacked:font-bold stacked:text-brand",
  muted: "stacked:text-muted-foreground",
  score: "text-right font-extrabold text-brand",
};

function TableCell({
  className,
  variant = "default",
  stackedLabel,
  children,
  ...props
}: React.ComponentProps<"td"> & {
  variant?: keyof typeof cellVariants;
  stackedLabel?: string;
}) {
  return (
    <td
      data-slot="table-cell"
      className={cn(
        "p-3 align-middle whitespace-nowrap [&:has([role=checkbox])]:pr-0",
        cellVariants[variant],
        stackedLabel && "text-right stacked:self-end stacked:text-center stacked:font-bold",
        className,
      )}
      {...props}
    >
      {stackedLabel ? (
        <span
          aria-hidden="true"
          className="mb-1 hidden text-fine font-semibold wrap-anywhere text-muted-foreground stacked:block"
        >
          {stackedLabel}
        </span>
      ) : null}
      {children}
    </td>
  );
}

function TableCaption({ className, ...props }: React.ComponentProps<"caption">) {
  return (
    <caption
      data-slot="table-caption"
      className={cn("mt-4 text-sm text-muted-foreground", className)}
      {...props}
    />
  );
}

export { Table, TableHeader, TableBody, TableFooter, TableHead, TableRow, TableCell, TableCaption };
