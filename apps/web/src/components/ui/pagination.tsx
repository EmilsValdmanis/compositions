import ArrowLeft01Icon from "@hugeicons/core-free-icons/ArrowLeft01Icon";
import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Pagination as PaginationRoot,
  PaginationPrevious,
  PaginationNext,
} from "@ui-sdk/react/pagination";
import { buttonVariants } from "#/components/ui/button";
import { m } from "#/paraglide/messages.js";

type PaginationProps = {
  page: number;
  pageCount: number;
  disabled: boolean;
  onPageChange: (page: number) => void;
};

const stepClasses = buttonVariants({
  variant: "secondary",
  className: "aria-disabled:pointer-events-none aria-disabled:opacity-50",
});

export function Pagination({ page, pageCount, disabled, onPageChange }: PaginationProps) {
  return (
    <PaginationRoot
      page={page}
      pageCount={pageCount}
      disabled={disabled}
      onPageChange={onPageChange}
      aria-label={m.page_of({ page, total: pageCount })}
      className="flex items-center gap-2"
    >
      <PaginationPrevious
        aria-label={m.previous()}
        tabIndex={disabled || page <= 1 ? -1 : undefined}
        className={stepClasses}
      >
        <HugeiconsIcon icon={ArrowLeft01Icon} strokeWidth={2} data-icon="inline-start" />
        <span className="hidden sm:block">{m.previous()}</span>
      </PaginationPrevious>
      <PaginationNext
        aria-label={m.next()}
        tabIndex={disabled || page >= pageCount ? -1 : undefined}
        className={stepClasses}
      >
        <span className="hidden sm:block">{m.next()}</span>
        <HugeiconsIcon icon={ArrowRight01Icon} strokeWidth={2} data-icon="inline-end" />
      </PaginationNext>
    </PaginationRoot>
  );
}
