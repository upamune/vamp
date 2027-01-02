import * as React from "react";
import { Check, ChevronDown } from "lucide-react";
import {
  Combobox,
  ComboboxTrigger,
  ComboboxContent,
  ComboboxInput,
  ComboboxList,
  ComboboxItem,
  ComboboxItemIndicator,
} from "@ui-sdk/react/combobox";
import { Tooltip } from "./ui/tooltip";
import type { RouteModel } from "../api";

export interface ModelPickerProps {
  models: RouteModel[];
  label: string;
  value: string;
  onValueChange: (model: string) => void;
  disabled?: boolean;
}

const MAX_VISIBLE = 60;

export function ModelPicker({ models, label, value, onValueChange, disabled }: ModelPickerProps) {
  const [query, setQuery] = React.useState<string>("");
  const [button, setButton] = React.useState<HTMLButtonElement | null>(null);

  const normalizedQuery = query.trim().toLowerCase();

  const filtered = React.useMemo(() => {
    if (!normalizedQuery) return models;
    return models.filter((m) => m.model.toLowerCase().includes(normalizedQuery));
  }, [models, normalizedQuery]);

  const visible = filtered.slice(0, MAX_VISIBLE);
  const hasMore = filtered.length > MAX_VISIBLE;
  const noResults = filtered.length === 0;

  return (
    <Combobox
      value={value || null}
      onValueChange={(next: string | null) => {
        if (next) onValueChange(next);
      }}
      query={query}
      onQueryChange={setQuery}
      onOpenChange={(open: boolean) => {
        if (open) setQuery("");
      }}
      filter={false}
    >
      <Tooltip content={value || label} disabled={disabled}>
        <ComboboxTrigger
          ref={setButton}
          aria-label={label}
          type="button"
          disabled={disabled}
          className="flex h-9 w-full min-w-0 items-center justify-between rounded-md border border-input bg-transparent px-3 gap-2 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className="truncate text-left">{value || "Select model"}</span>
          <ChevronDown aria-hidden className="h-4 w-4 shrink-0 opacity-50" />
        </ComboboxTrigger>
      </Tooltip>
      <ComboboxContent
        anchor={button}
        sideOffset={5}
        className="z-50 flex flex-col overflow-hidden rounded-md border bg-popover text-popover-foreground shadow-md w-[var(--anchor-width)] max-h-[min(22rem,var(--available-height))]"
      >
        <ComboboxInput
          autoFocus
          aria-label="Search models"
          type="text"
          placeholder="Search models"
          className="flex h-10 w-full shrink-0 rounded-none! border-0! border-b! border-border! bg-transparent px-3 py-1 text-sm outline-none! shadow-none! placeholder:text-muted-foreground"
        />
        <ComboboxList className="min-h-0 flex-1 overflow-y-auto p-1">
          {noResults ? (
            <div className="px-2 py-6 text-center text-sm text-muted-foreground">
              No models found.
            </div>
          ) : (
            <>
              {visible.map((m) => (
                <ComboboxItem
                  key={m.model}
                  value={m.model}
                  label={m.model}
                  className="relative flex w-full cursor-pointer select-none items-center gap-2 rounded-sm py-1.5 pl-2 pr-8 text-sm outline-none data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50"
                >
                  <span className="wrap-anywhere min-w-0 break-words">{m.model}</span>
                  <ComboboxItemIndicator className="absolute right-2 flex h-3.5 w-3.5 items-center justify-center">
                    <Check aria-hidden className="h-4 w-4" />
                  </ComboboxItemIndicator>
                </ComboboxItem>
              ))}
              {hasMore ? (
                <div className="px-2 py-2 text-center text-xs text-muted-foreground">
                  Showing {MAX_VISIBLE} of {filtered.length}. Refine your search to see more.
                </div>
              ) : null}
            </>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  );
}
