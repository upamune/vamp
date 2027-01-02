import type { ComponentProps } from "react";
import {
  Dialog,
  DialogBackdrop,
  DialogContent as Content,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import { cn } from "@/lib/utils";

export const dialogBackdropClass = "fixed inset-0 z-50 bg-black/40";
export const dialogContentClass =
  "fixed inset-0 z-50 m-auto h-fit max-h-[calc(100dvh-2rem)] w-md max-w-[calc(100%-2rem)] overflow-y-auto rounded-xl border bg-card p-5 text-foreground shadow-xl wrap-anywhere";

function DialogContent<Payload = unknown>({
  className,
  ...props
}: ComponentProps<typeof Content<Payload>>) {
  return (
    <>
      <DialogBackdrop className={dialogBackdropClass} />
      <Content<Payload>
        className={(state) =>
          cn(dialogContentClass, typeof className === "function" ? className(state) : className)
        }
        {...props}
      />
    </>
  );
}

export { Dialog, DialogContent, DialogDescription, DialogTitle };
