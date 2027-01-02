import { Fragment } from "react";
import { Ellipsis, type LucideIcon } from "lucide-react";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@ui-sdk/react/menu";

export function ActionMenu({
  label,
  disabled = false,
  items,
  onAction,
}: {
  label: string;
  disabled?: boolean;
  items: ReadonlyArray<{
    value: string;
    label: string;
    icon: LucideIcon;
    disabled?: boolean;
    destructive?: boolean;
  }>;
  onAction: (a: string) => void;
}) {
  return (
    <Menu onAction={onAction}>
      <MenuTrigger
        type="button"
        aria-label={label}
        disabled={disabled}
        className="inline-flex size-9 shrink-0 items-center justify-center rounded-md text-foreground/70 outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 data-[state=open]:bg-accent data-[state=open]:text-accent-foreground"
      >
        <Ellipsis className="size-4" aria-hidden="true" />
      </MenuTrigger>
      <MenuContent
        align="end"
        sideOffset={5}
        className="z-50 min-w-48 max-w-[calc(100vw-1rem)] overflow-y-auto rounded-md border border-border bg-popover p-1 text-popover-foreground shadow-md outline-none data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95"
        style={{ maxHeight: "var(--available-height)" }}
      >
        {items.map((item) => {
          const Icon = item.icon;
          const isDestructive = item.destructive === true;

          return (
            <Fragment key={item.value}>
              {isDestructive ? <MenuSeparator className="-mx-1 my-1 h-px bg-border" /> : null}
              <MenuItem
                value={item.value}
                disabled={item.disabled}
                className={[
                  "flex cursor-pointer select-none items-center gap-2 rounded-sm px-2 py-2 text-sm outline-none pointer-coarse:min-h-11 data-disabled:opacity-45",
                  "transition-colors",
                  "data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground",
                  "hover:bg-accent hover:text-accent-foreground",
                  "focus-visible:bg-accent focus-visible:text-accent-foreground",
                  "data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
                  isDestructive
                    ? "text-destructive data-[highlighted]:bg-destructive/10 data-[highlighted]:text-destructive hover:bg-destructive/10 hover:text-destructive focus-visible:bg-destructive/10 focus-visible:text-destructive"
                    : "",
                ]
                  .filter(Boolean)
                  .join(" ")}
              >
                <Icon className="size-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </MenuItem>
            </Fragment>
          );
        })}
      </MenuContent>
    </Menu>
  );
}
