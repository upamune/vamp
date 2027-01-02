import { useId, useState } from "react";
import { Button } from "./button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./dialog";
import { Input } from "./input";

export function PauseDialog({
  name,
  onClose,
  onPause,
}: {
  name: string;
  onClose: () => void;
  onPause: (seconds?: number) => void;
}) {
  const [duration, setDuration] = useState("");
  const errorId = useId();
  const raw = duration.trim();
  const seconds = raw === "" ? undefined : Number(raw);
  const invalid =
    seconds !== undefined && (!/^\d+$/.test(raw) || !Number.isSafeInteger(seconds) || seconds < 1);

  return (
    <Dialog
      defaultOpen
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="w-80" initialFocus="input">
        <form
          className="stack"
          onSubmit={(event) => {
            event.preventDefault();
            if (!invalid) onPause(seconds);
          }}
        >
          <DialogTitle className="font-semibold">Pause {name}</DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            Leave blank to pause indefinitely.
          </DialogDescription>
          <label className="grid gap-1 text-sm">
            Duration (seconds)
            <Input
              inputMode="numeric"
              value={duration}
              onChange={(event) => setDuration(event.target.value)}
              aria-invalid={invalid}
              aria-describedby={invalid ? errorId : undefined}
            />
          </label>
          {invalid && (
            <p id={errorId} role="alert" className="text-sm text-destructive">
              Enter a positive whole number of seconds.
            </p>
          )}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={invalid}>
              Pause
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
