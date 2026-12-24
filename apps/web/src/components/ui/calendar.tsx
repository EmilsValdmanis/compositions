"use client";

import * as React from "react";
import * as CalendarPrimitive from "@ui-sdk/react/calendar";
import { cn } from "cn";
import { m } from "#/paraglide/messages.js";

import { buttonVariants, type Button } from "#/components/ui/button";
import { HugeiconsIcon } from "@hugeicons/react";
import ArrowLeftIcon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import ArrowRightIcon from "@hugeicons/core-free-icons/ArrowRight01Icon";

// Short Latvian weekdays need distinct names for Monday and Friday.
const shortLatvianDays = ["Sv", "P", "O", "T", "C", "Pk", "S"];

function Calendar({
  className,
  months = 1,
  showOutsideDays = true,
  buttonVariant = "ghost",
  weekdayFormat = "two-letter",
  locale,
  children,
  ...props
}: React.ComponentProps<typeof CalendarPrimitive.Calendar> & {
  buttonVariant?: React.ComponentProps<typeof Button>["variant"];
}) {
  return (
    <CalendarPrimitive.Calendar
      months={months}
      showOutsideDays={showOutsideDays}
      weekdayFormat={weekdayFormat}
      locale={locale}
      className={cn(
        "group/calendar w-fit bg-background p-3 [--cell-radius:var(--radius-4xl)] [--cell-size:--spacing(8)] in-data-[slot=card-content]:bg-transparent in-data-[slot=popover-content]:bg-transparent",
        className,
      )}
      {...props}
    >
      {children ?? (
        <div className="relative flex flex-col gap-4 md:flex-row">
          <div className="absolute inset-x-0 top-0 flex w-full items-center justify-between gap-1">
            <CalendarPrimitive.CalendarPrevious
              aria-label={m.calendar_previous_month()}
              className={cn(
                buttonVariants({ variant: buttonVariant }),
                "z-10 size-(--cell-size) p-0 select-none data-disabled:opacity-50",
              )}
            >
              <HugeiconsIcon icon={ArrowLeftIcon} strokeWidth={2} className="size-4" />
            </CalendarPrimitive.CalendarPrevious>
            <CalendarPrimitive.CalendarNext
              aria-label={m.calendar_next_month()}
              className={cn(
                buttonVariants({ variant: buttonVariant }),
                "z-10 size-(--cell-size) p-0 select-none data-disabled:opacity-50",
              )}
            >
              <HugeiconsIcon icon={ArrowRightIcon} strokeWidth={2} className="size-4" />
            </CalendarPrimitive.CalendarNext>
          </div>
          {Array.from({ length: months }, (_, offset) => (
            <CalendarMonth
              key={offset}
              offset={offset}
              months={months}
              shortLatvian={weekdayFormat === "two-letter" && locale?.split("-")[0] === "lv"}
            />
          ))}
        </div>
      )}
    </CalendarPrimitive.Calendar>
  );
}

function CalendarMonth({
  offset,
  months,
  shortLatvian,
}: {
  offset: number;
  months: number;
  shortLatvian: boolean;
}) {
  return (
    <CalendarPrimitive.CalendarGrid offset={offset} className="w-full border-collapse">
      {(grid) => (
        <>
          <caption className="mb-4">
            <div className="flex h-(--cell-size) w-full items-center justify-center px-(--cell-size)">
              {offset === 0 ? (
                <CalendarPrimitive.CalendarHeading
                  className={cn("text-sm font-semibold select-none", months > 1 && "sr-only")}
                />
              ) : null}
              {months > 1 && (
                <span aria-hidden="true" className="text-sm font-semibold select-none">
                  {grid.label}
                </span>
              )}
            </div>
          </caption>
          <CalendarPrimitive.CalendarWeekdays className="[&>tr]:flex">
            {(index) => (
              <CalendarPrimitive.CalendarWeekday
                index={index}
                className="flex-1 rounded-(--cell-radius) text-xs font-semibold text-muted-foreground select-none"
              >
                {shortLatvian ? ({ weekday }) => shortLatvianDays[weekday] : undefined}
              </CalendarPrimitive.CalendarWeekday>
            )}
          </CalendarPrimitive.CalendarWeekdays>
          <CalendarPrimitive.CalendarWeeks className="[&>tr]:mt-2 [&>tr]:flex [&>tr]:w-full [&>tr>td]:flex-1">
            {(cell) => <CalendarDay value={cell.date} />}
          </CalendarPrimitive.CalendarWeeks>
        </>
      )}
    </CalendarPrimitive.CalendarGrid>
  );
}

function CalendarDay({
  className,
  children,
  ...props
}: React.ComponentProps<typeof CalendarPrimitive.CalendarDay>) {
  return (
    <CalendarPrimitive.CalendarDay
      className={cn(
        "group/day relative aspect-square h-full w-full rounded-(--cell-radius) p-0 text-center outline-none select-none",
        "[&:first-child[data-selected]>span]:rounded-l-(--cell-radius) [&:last-child[data-selected]>span]:rounded-r-(--cell-radius)",
        "data-today:rounded-(--cell-radius) data-today:bg-muted data-today:text-foreground data-today:data-[selected]:rounded-none",
        "data-range-start:isolate data-range-start:z-0 data-range-start:rounded-l-(--cell-radius) data-range-start:bg-muted data-range-start:after:absolute data-range-start:after:inset-y-0 data-range-start:after:right-0 data-range-start:after:w-4 data-range-start:after:bg-muted",
        "data-range-middle:rounded-none",
        "data-range-end:isolate data-range-end:z-0 data-range-end:rounded-r-(--cell-radius) data-range-end:bg-muted data-range-end:after:absolute data-range-end:after:inset-y-0 data-range-end:after:left-0 data-range-end:after:w-4 data-range-end:after:bg-muted",
        "data-outside:text-muted-foreground",
        "data-unavailable:line-through data-disabled:text-muted-foreground data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      {(state) => {
        const isRange = state.rangeStart || state.rangeEnd || state.inRange;
        const isMiddle = state.inRange && !state.rangeStart && !state.rangeEnd;

        return (
          <span
            data-selected-single={state.selected && !isRange}
            data-range-start={state.rangeStart}
            data-range-end={state.rangeEnd}
            data-range-middle={isMiddle}
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon" }),
              "relative isolate z-10 flex aspect-square size-auto w-full min-w-(--cell-size) flex-col gap-1 border-0 leading-none font-normal group-focus-visible/day:relative group-focus-visible/day:z-10 group-focus-visible/day:border-ring group-focus-visible/day:ring-[3px] group-focus-visible/day:ring-ring/50 data-[range-end=true]:rounded-(--cell-radius) data-[range-end=true]:rounded-r-(--cell-radius) data-[range-end=true]:bg-primary data-[range-end=true]:text-primary-foreground data-[range-middle=true]:rounded-none data-[range-middle=true]:bg-muted data-[range-middle=true]:text-foreground data-[range-start=true]:rounded-(--cell-radius) data-[range-start=true]:rounded-l-(--cell-radius) data-[range-start=true]:bg-primary data-[range-start=true]:text-primary-foreground data-[selected-single=true]:bg-primary data-[selected-single=true]:text-primary-foreground dark:hover:text-foreground [&>span]:text-xs [&>span]:opacity-70",
            )}
          >
            {typeof children === "function" ? children(state) : (children ?? state.label)}
          </span>
        );
      }}
    </CalendarPrimitive.CalendarDay>
  );
}

export { Calendar, CalendarDay };
