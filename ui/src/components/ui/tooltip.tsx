import type { ReactElement } from "react";
import { Tooltip as TooltipPrimitive, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip";

type TooltipProps = {
  children: ReactElement;
  content: string;
  disabled?: boolean;
};

export function Tooltip({ children, content, disabled }: TooltipProps) {
  return (
    <TooltipPrimitive type="description" disabled={disabled || !content}>
      <TooltipTrigger render={children} />
      <TooltipContent
        sideOffset={5}
        className="z-50 max-w-[min(20rem,calc(100vw-2rem))] rounded-md bg-foreground px-2.5 py-1.5 text-xs whitespace-normal text-background shadow-md wrap-anywhere"
      >
        {content}
      </TooltipContent>
    </TooltipPrimitive>
  );
}
