import * as React from "react";
import { ChevronDown, Check } from "lucide-react";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
} from "@ui-sdk/react/select";
import { cn } from "@/lib/utils";

type OptionInput = string | { value: string; label: string };

export interface SelectFieldProps {
  options: readonly OptionInput[];
  label: string;
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  name?: string;
  id?: string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
}

function normalizeOption(option: OptionInput): { value: string; label: string } {
  if (typeof option === "string") {
    return { value: option, label: option };
  }
  return option;
}

export function SelectField({
  options,
  label,
  value,
  defaultValue,
  onValueChange,
  name,
  id,
  required,
  disabled,
  placeholder,
  className,
}: SelectFieldProps) {
  const normalized = React.useMemo(() => options.map(normalizeOption), [options]);

  return (
    <Select
      value={value}
      defaultValue={defaultValue}
      items={normalized}
      placeholder={placeholder}
      onValueChange={(next) => {
        if (typeof next === "string") onValueChange?.(next);
      }}
      name={name}
      required={required}
      disabled={disabled}
    >
      <SelectTrigger
        id={id}
        type="button"
        aria-label={label}
        className={cn(
          "group flex h-9 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground shadow-xs transition-colors",
          "hover:bg-accent/40",
          "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
          "disabled:cursor-not-allowed disabled:opacity-50",
          "data-[placeholder]:text-muted-foreground",
          className,
        )}
      >
        <SelectValue className="min-w-0 flex-1 truncate text-left" />
        <ChevronDown
          aria-hidden="true"
          className="ml-auto size-4 shrink-0 px-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180"
          strokeWidth={2}
        />
      </SelectTrigger>
      <SelectContent
        align="start"
        sideOffset={5}
        className={cn(
          "z-50 max-h-[min(19rem,var(--available-height))] w-[var(--anchor-width)] min-w-[8rem] overflow-y-auto overflow-x-hidden",
          "rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-md",
          "data-[state=open]:animate-in data-[state=closed]:animate-out",
          "data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
          "data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95",
          "data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2",
        )}
      >
        {normalized.map((option) => (
          <SelectItem
            key={option.value}
            value={option.value}
            className={cn(
              "relative flex w-full cursor-pointer items-center gap-2 rounded-sm py-1.5 pr-8 pl-2 text-sm outline-hidden select-none",
              "focus:bg-accent focus:text-accent-foreground",
              "data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground",
              "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
            )}
          >
            <span className="wrap-anywhere">{option.label}</span>
            <SelectItemIndicator className="absolute right-2 flex size-4 items-center justify-center">
              <Check aria-hidden="true" className="size-4" />
            </SelectItemIndicator>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
