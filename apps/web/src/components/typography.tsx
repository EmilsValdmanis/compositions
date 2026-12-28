import { cva, type VariantProps } from "class-variance-authority";
import { type ComponentProps, type ReactNode } from "react";
import { cn } from "#/lib/utils";

type HeadingProps<T extends "h1" | "h2" | "h3" | "h4" | "h5" | "h6"> = Omit<
  ComponentProps<T>,
  "children"
> & {
  children: ReactNode;
};

function H1({
  className,
  size = "default",
  ...props
}: HeadingProps<"h1"> & { size?: "default" | "sm" | "fluid" }) {
  return (
    <h1
      className={cn(
        "font-heading font-extrabold tracking-tight text-balance",
        size === "default" && "text-3xl/9 md:text-4xl/10",
        size === "sm" && "text-2xl/heading",
        size === "fluid" && "text-(length:--text-page-title)/heading",
        className,
      )}
      {...props}
    />
  );
}

function H2({
  className,
  size = "default",
  ...props
}: HeadingProps<"h2"> & { size?: "default" | "fluid" | "code" }) {
  return (
    <h2
      className={cn(
        "font-heading font-extrabold tracking-tight text-balance",
        size === "default" && "text-xl/7 md:text-2xl/8",
        size === "fluid" && "text-(length:--text-stat)/heading",
        size === "code" &&
          "text-(length:--text-room-code)/7 tracking-(--tracking-code) md:leading-8",
        className,
      )}
      {...props}
    />
  );
}

function H3({ className, ...props }: HeadingProps<"h3">) {
  return (
    <h3
      className={cn(
        "font-heading text-lg/6 font-extrabold tracking-tight text-balance md:text-xl/7",
        className,
      )}
      {...props}
    />
  );
}

function H4({ className, ...props }: HeadingProps<"h4">) {
  return (
    <h4
      className={cn(
        "font-heading text-base/6 font-extrabold tracking-tight text-balance md:text-lg/6",
        className,
      )}
      {...props}
    />
  );
}

function H5({ className, ...props }: HeadingProps<"h5">) {
  return (
    <h5
      className={cn("font-heading text-sm/5 font-semibold text-balance md:text-base/6", className)}
      {...props}
    />
  );
}

function H6({ className, ...props }: HeadingProps<"h6">) {
  return (
    <h6
      className={cn("font-heading text-xs/4 font-semibold text-balance md:text-sm/5", className)}
      {...props}
    />
  );
}

const paragraphVariants = cva("font-medium tracking-normal", {
  variants: {
    size: {
      xs: "text-2xs/4 md:text-xs/5",
      sm: "text-xs/5 md:text-sm/5",
      default: "text-sm/6",
      lg: "text-sm/6 md:text-base/7",
    },
  },
  defaultVariants: {
    size: "default",
  },
});

type PProps = ComponentProps<"p"> & VariantProps<typeof paragraphVariants>;

function P({ className, size, ...props }: PProps) {
  return <p className={cn(paragraphVariants({ size }), className)} {...props} />;
}

function Caption({ className, ...props }: ComponentProps<"p">) {
  return (
    <p
      className={cn(
        "text-2xs/4 font-medium tracking-normal text-muted-foreground md:text-xs/5",
        className,
      )}
      {...props}
    />
  );
}

export { Caption, H1, H2, H3, H4, H5, H6, P };
