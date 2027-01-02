import type * as React from "react";
import { mergeProps, renderElement, type RenderProp } from "@ui-sdk/react/primitive";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const badgeVariants = cva(
  "group/badge inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden text-xs font-medium whitespace-nowrap tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring [a]:cursor-pointer [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "text-primary",
        secondary: "text-muted-foreground",
        destructive: "text-destructive",
        outline: "text-foreground",
        ghost: "text-foreground hover:text-muted-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  },
);

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: React.ComponentProps<"span"> & { render?: RenderProp } & VariantProps<typeof badgeVariants>) {
  return renderElement(
    "span",
    mergeProps(
      { "data-slot": "badge", "data-variant": variant },
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props,
    ),
    render,
  );
}

export { Badge, badgeVariants };
