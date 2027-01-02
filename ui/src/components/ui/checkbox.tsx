import type * as React from "react";
import { Check, Minus } from "lucide-react";
import {
  Checkbox as CheckboxPrimitive,
  CheckboxIndicator as CheckboxIndicatorPrimitive,
} from "@ui-sdk/react/checkbox";
import { cn } from "@/lib/utils";

function Checkbox({
  className,
  children,
  ...props
}: React.ComponentProps<typeof CheckboxPrimitive>) {
  return (
    <CheckboxPrimitive
      data-slot="checkbox"
      className={(state) =>
        cn(
          "group/checkbox inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] border border-muted-foreground/75 bg-transparent text-primary-foreground shadow-xs transition-[color,box-shadow,background-color] outline-none",
          "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50",
          "data-checked:border-primary data-checked:bg-primary",
          "data-disabled:cursor-not-allowed data-disabled:not-data-unchecked:opacity-50",
          "aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40",
          "data-indeterminate:border-primary data-indeterminate:bg-primary",
          typeof className === "function" ? className(state) : className,
        )
      }
      {...props}
    >
      {children ?? (
        <CheckboxIndicatorPrimitive
          data-slot="checkbox-indicator"
          className="flex items-center justify-center text-current"
        >
          <Check
            aria-hidden="true"
            className="size-3.5 group-data-indeterminate/checkbox:hidden"
            strokeWidth={3}
          />
          <Minus
            aria-hidden="true"
            className="hidden size-3.5 group-data-indeterminate/checkbox:block"
            strokeWidth={3}
          />
        </CheckboxIndicatorPrimitive>
      )}
    </CheckboxPrimitive>
  );
}

export { Checkbox };
