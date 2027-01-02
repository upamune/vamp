import type { ComponentProps } from "react";
import { Radio, RadioGroup as Group, RadioIndicator } from "@ui-sdk/react/radio";
import { cn } from "@/lib/utils";

function RadioGroup<T extends string = string>(props: ComponentProps<typeof Group<T>>) {
  return <Group<T> data-slot="radio-group" {...props} />;
}

function RadioGroupItem({ className, children, ...props }: ComponentProps<typeof Radio>) {
  return (
    <Radio
      data-slot="radio-group-item"
      className={(state) =>
        cn(
          "inline-flex shrink-0 items-center justify-center border shadow-xs outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 data-disabled:cursor-not-allowed",
          children == null
            ? "size-4 rounded-full border-muted-foreground/75 text-primary data-checked:border-primary data-disabled:data-checked:opacity-50"
            : "rounded-md border-border px-1 py-2 text-sm hover:bg-accent/50 data-checked:border-primary data-checked:bg-primary/10 data-checked:font-medium data-disabled:opacity-50",
          typeof className === "function" ? className(state) : className,
        )
      }
      {...props}
    >
      {children ?? <RadioIndicator className="size-2 rounded-full bg-current" />}
    </Radio>
  );
}

export { RadioGroup, RadioGroupItem };
