import {
  Cancel01Icon,
  CheckmarkCircle02Icon,
  InformationCircleIcon,
  MultiplicationSignCircleIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { createToaster, Toast, ToastClose, ToastRegion, ToastTitle } from "@ui-sdk/react/toast";
import { cn } from "cn";
import { Button } from "#/components/ui/button";
import { useIsMobile } from "#/hooks/use-mobile";
import { m } from "#/paraglide/messages.js";

export const toast = createToaster({ duration: 4_000 });

export function Toaster() {
  const mobile = useIsMobile();

  return (
    <ToastRegion
      toaster={toast}
      aria-label={m.notifications()}
      side={mobile ? "top" : "bottom"}
      align={mobile ? "center" : "end"}
      className={cn(
        "pointer-events-none fixed z-50 m-0 max-w-sm overflow-visible border-0 bg-transparent p-0 outline-none",
        mobile
          ? "inset-x-3 top-[calc(env(safe-area-inset-top)+0.75rem)] bottom-auto mx-auto w-auto translate-none [--direction:1]"
          : "top-auto right-4 bottom-4 left-auto w-full [--direction:-1]",
      )}
    >
      {({ type }) => (
        <Toast
          className={cn(
            mobile ? "top-0 origin-top after:bottom-full" : "bottom-0 origin-bottom after:top-full",
            "group/toast pointer-events-auto absolute right-0 z-[calc(1000-var(--toast-index))] w-full rounded-2xl border bg-popover text-popover-foreground shadow-lg will-change-transform outline-none select-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
            "[--gap:0.75rem] [--height:var(--toast-front-height,var(--toast-height))] [--offset-y:calc((var(--toast-offset,0px)+var(--toast-index)*var(--gap))*var(--direction)+var(--toast-swipe-y,0px))] [--peek:0.75rem] [--scale:calc(max(0,1-(var(--toast-index)*0.1)))] [--shrink:calc(1-var(--scale))]",
            "h-(--height) [transform:translateX(var(--toast-swipe-x,0px))_translateY(calc(var(--toast-swipe-y,0px)+var(--direction)*(var(--toast-index)*var(--peek)+var(--shrink)*var(--height))))_scale(var(--scale))] [transition:transform_500ms_cubic-bezier(0.22,1,0.36,1),opacity_500ms,height_150ms] data-swiping:transition-none",
            "after:absolute after:left-0 after:h-[calc(var(--gap)+1px)] after:w-full after:content-['']",
            "data-expanded:h-(--toast-height) data-expanded:[transform:translateX(var(--toast-swipe-x,0px))_translateY(var(--offset-y))]",
            "data-starting-style:[transform:translateY(calc(-150%*var(--direction)))]",
            "[&[data-ending-style]:not([data-swipe-direction])]:[transform:translateY(calc(-150%*var(--direction)))]",
            "data-ending-style:data-[swipe-direction=down]:[transform:translateY(calc(var(--toast-swipe-y,0px)+150%))]",
            "data-ending-style:data-[swipe-direction=left]:[transform:translateX(calc(var(--toast-swipe-x,0px)-150%))_translateY(var(--offset-y))]",
            "data-ending-style:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-x,0px)+150%))_translateY(var(--offset-y))]",
            "data-ending-style:data-[swipe-direction=up]:[transform:translateY(calc(var(--toast-swipe-y,0px)-150%))]",
            "data-expanded:data-ending-style:data-[swipe-direction=down]:[transform:translateY(calc(var(--toast-swipe-y,0px)+150%))]",
            "data-expanded:data-ending-style:data-[swipe-direction=left]:[transform:translateX(calc(var(--toast-swipe-x,0px)-150%))_translateY(var(--offset-y))]",
            "data-expanded:data-ending-style:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-x,0px)+150%))_translateY(var(--offset-y))]",
            "data-expanded:data-ending-style:data-[swipe-direction=up]:[transform:translateY(calc(var(--toast-swipe-y,0px)-150%))]",
          )}
        >
          <div
            data-slot="toast-content"
            className="flex h-full items-center gap-3 overflow-hidden p-4 transition-opacity duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] group-not-data-front/toast:opacity-0 group-data-expanded/toast:opacity-100"
          >
            <HugeiconsIcon
              icon={
                type === "error"
                  ? MultiplicationSignCircleIcon
                  : type === "success"
                    ? CheckmarkCircle02Icon
                    : InformationCircleIcon
              }
              className={cn("size-4 shrink-0", type === "error" && "text-destructive")}
              strokeWidth={2}
              aria-hidden="true"
            />
            <ToastTitle className="min-w-0 flex-1 text-sm font-medium wrap-anywhere" />
            <ToastClose
              aria-label={m.close()}
              render={<Button variant="ghost" size="icon-sm" />}
              className="relative shrink-0 text-muted-foreground after:absolute after:-inset-2 after:content-[''] hover:text-foreground"
            >
              <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} aria-hidden="true" />
            </ToastClose>
          </div>
        </Toast>
      )}
    </ToastRegion>
  );
}
