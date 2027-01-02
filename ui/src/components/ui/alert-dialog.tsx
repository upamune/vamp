import {
  AlertDialog,
  AlertDialogBackdrop,
  AlertDialogClose,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from "@ui-sdk/react/alert-dialog";
import { Button } from "./button";
import { dialogBackdropClass, dialogContentClass } from "./dialog";

export function ConfirmDialog({
  title,
  description,
  confirmLabel,
  destructive = false,
  onClose,
  onConfirm,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  destructive?: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog
      defaultOpen
      onOpenChange={(open, details) => {
        if (open) return;
        onClose();
        if (details.returnValue === "confirm") onConfirm();
      }}
    >
      <AlertDialogBackdrop className={dialogBackdropClass} />
      <AlertDialogContent className={dialogContentClass}>
        <AlertDialogTitle className="font-semibold">{title}</AlertDialogTitle>
        <AlertDialogDescription className="mt-2 text-sm text-muted-foreground">
          {description}
        </AlertDialogDescription>
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <AlertDialogClose render={<Button variant="outline" />}>Cancel</AlertDialogClose>
          <AlertDialogClose
            value="confirm"
            render={<Button variant={destructive ? "destructive" : "default"} />}
          >
            {confirmLabel}
          </AlertDialogClose>
        </div>
      </AlertDialogContent>
    </AlertDialog>
  );
}
