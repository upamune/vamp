import { Button } from "./ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";

export function Pagination({
  page,
  pages,
  onPage,
}: {
  page: number;
  pages: number;
  onPage: (index: number) => void;
}) {
  if (pages <= 1) {
    return null;
  }

  const hasPrevious = page > 0;
  const hasNext = page < pages - 1;

  return (
    <nav
      aria-label="Pagination"
      className="flex max-w-sm flex-wrap items-center justify-between gap-2"
    >
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onPage(page - 1)}
        disabled={!hasPrevious}
        aria-label="Go to previous page"
      >
        <ChevronLeft aria-hidden="true" />
        Previous
      </Button>

      <span className="text-sm text-muted-foreground" aria-live="polite">
        Page {page + 1} of {pages}
      </span>

      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => onPage(page + 1)}
        disabled={!hasNext}
        aria-label="Go to next page"
      >
        Next
        <ChevronRight aria-hidden="true" />
      </Button>
    </nav>
  );
}
