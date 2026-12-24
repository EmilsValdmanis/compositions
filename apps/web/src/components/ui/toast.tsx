import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
import MultiplicationSignCircleIcon from "@hugeicons/core-free-icons/MultiplicationSignCircleIcon";
import { HugeiconsIcon } from "@hugeicons/react";
import { createToaster, Toast, ToastClose, ToastRegion, ToastTitle } from "@ui-sdk/react/toast";
import { cn } from "cn";
import { Button } from "#/components/ui/button";
import { m } from "#/paraglide/messages.js";

export const toast = createToaster({ duration: 4_000 });

export function Toaster() {
  return (
    <ToastRegion
      toaster={toast}
      aria-label={m.notifications()}
      side="top"
      align="center"
      className="pointer-events-none fixed inset-x-[max(0.75rem,env(safe-area-inset-left),env(safe-area-inset-right))] top-[calc(env(safe-area-inset-top)+0.75rem)] bottom-auto z-50 mx-auto my-0 w-auto max-w-xs translate-none overflow-visible border-0 bg-transparent p-0 outline-none"
    >
      {({ type }) => (
        <Toast
          className={cn(
            "group/toast pointer-events-auto absolute inset-x-0 top-0 mx-auto origin-top z-[calc(1000-var(--toast-index))] w-fit max-w-full rounded-[3rem] bg-card text-brand shadow-tide will-change-transform outline-none select-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
            "[--gap:0.5rem] [--height:var(--toast-height)] [--offset-y:calc(var(--toast-offset,0px)+var(--toast-index)*var(--gap)+var(--toast-swipe-y,0px))] [--peek:0.5rem] [--scale:calc(max(0,1-(var(--toast-index)*0.1)))] [--shrink:calc(1-var(--scale))]",
            "h-(--height) [transform:translateX(var(--toast-swipe-x,0px))_translateY(calc(var(--toast-swipe-y,0px)+var(--toast-index)*var(--peek)+var(--shrink)*var(--height)))_scale(var(--scale))] [transition:transform_500ms_cubic-bezier(0.22,1,0.36,1),opacity_150ms,height_150ms] data-swiping:transition-none",
            "after:absolute after:bottom-full after:left-0 after:h-[calc(var(--gap)+1px)] after:w-full after:content-['']",
            // The SDK clears the front height when the last toast starts to leave.
            "not-data-front:not-data-expanded:not-data-ending-style:[--height:var(--toast-front-height,var(--toast-height))]",
            "data-expanded:[transform:translateX(var(--toast-swipe-x,0px))_translateY(var(--offset-y))]",
            "data-starting-style:[transform:translateY(-150%)]",
            "data-ending-style:pointer-events-none data-ending-style:opacity-0",
            // When several close together, keep the back cards still while fading.
            "first:data-ending-style:not-data-swipe-direction:z-[1001] first:data-ending-style:not-data-swipe-direction:[transform:translateY(-150%)]",
            "not-first:data-ending-style:not-data-swipe-direction:[transition:opacity_150ms,transform_0s_150ms,height_0s_150ms]",
            "data-ending-style:data-[swipe-direction=down]:[transform:translateY(calc(var(--toast-swipe-y,0px)+150%))]",
            "data-ending-style:data-[swipe-direction=left]:[transform:translateX(calc(var(--toast-swipe-x,0px)-150%))_translateY(var(--offset-y))]",
            "data-ending-style:data-[swipe-direction=right]:[transform:translateX(calc(var(--toast-swipe-x,0px)+150%))_translateY(var(--offset-y))]",
            "data-ending-style:data-[swipe-direction=up]:[transform:translateY(calc(var(--toast-swipe-y,0px)-150%))]",
          )}
        >
          <div
            data-slot="toast-content"
            className="flex h-full items-center gap-2 overflow-hidden py-1.5 pr-1.5 pl-3 transition-opacity duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] group-not-data-front/toast:opacity-0 group-data-ending-style/toast:delay-150 group-data-expanded/toast:opacity-100"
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
            <ToastTitle className="min-w-0 flex-1 text-sm leading-tight font-bold wrap-anywhere [text-box:trim-both_cap_alphabetic]" />
            <ToastClose
              aria-label={m.close()}
              render={<Button variant="ghost" size="icon-sm" />}
              className="relative shrink-0 text-muted-foreground after:absolute after:-inset-1.5 after:content-[''] hover:text-foreground"
            >
              <HugeiconsIcon icon={Cancel01Icon} strokeWidth={2} aria-hidden="true" />
            </ToastClose>
          </div>
        </Toast>
      )}
    </ToastRegion>
  );
}
