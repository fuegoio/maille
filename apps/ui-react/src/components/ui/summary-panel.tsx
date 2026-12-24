import { ChevronLeft } from "lucide-react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

interface SummaryPanelProps {
  open: boolean;
  /** Opens the closed rail; a panel that is always open never calls it. */
  onOpen?: () => void;
  onClose: () => void;
  children: React.ReactNode;
  title?: string;
  actions?: React.ReactNode;
  width?: "md" | "lg";
}

/**
 * A page's summary panel, mounted either way: closed it is the narrow
 * rail reading "Summary" down its edge — the same component, expanded
 * by a width transition when opened, contracted when closed.
 *
 * The panel is detached from the main container: it portals to the
 * document body and fixes to the right edge of the window, outside the
 * inset card, floating on the canvas with its own rounded hairline
 * border, lifted popover surface and shadow. The main card makes room
 * for it through the :has() rules in index.css, keyed on the hidden
 * marker this component renders in place (the portaled panel is no
 * longer a descendant of the card). The inset carries container-type,
 * which would otherwise trap a fixed descendant.
 *
 * Below the 61rem viewport threshold — the inset's 45rem container
 * threshold plus the expanded sidebar — the panel overlays the content
 * full-width; pages hide their content column at the same width.
 */
export function SummaryPanel({
  open,
  onOpen,
  onClose,
  children,
  title = "Summary",
  actions,
  width = "md",
}: SummaryPanelProps) {
  return (
    <>
      <span
        data-slot="summary-panel-marker"
        data-state={open ? "open" : "closed"}
        data-width={width}
        hidden
      />
      {createPortal(
        <aside
          data-slot="summary-panel"
          aria-label={title}
          className={cn(
            "fixed top-3 right-3 bottom-3 z-40 flex min-h-0 flex-col overflow-hidden rounded-xl border bg-popover shadow-md ring-1 ring-foreground/10 transition-[width] duration-150 ease-out motion-reduce:transition-none",
            open
              ? width === "md"
                ? "w-[calc(100%-1.5rem)] min-[61rem]:w-[26rem]"
                : "w-[calc(100%-1.5rem)] min-[61rem]:w-[32rem]"
              : "w-9",
          )}
        >
          {open ? (
            <>
              <div className="flex h-12 shrink-0 items-center gap-2 border-b px-3">
                <Button
                  variant="ghost"
                  size="icon-sm"
                  onClick={onClose}
                  aria-label={`Close ${title.toLowerCase()}`}
                >
                  <ChevronLeft className="size-4" />
                </Button>
                <div className="font-serif text-xl leading-none font-normal tracking-[-0.01em]">
                  {title}
                </div>
                {actions && (
                  <div className="ml-auto flex items-center">{actions}</div>
                )}
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto">{children}</div>
            </>
          ) : (
            <button
              type="button"
              onClick={onOpen}
              aria-label="Show summary"
              className="flex min-h-0 flex-1 flex-col items-center pt-4 text-muted-foreground transition-colors outline-none hover:bg-muted hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring/50 focus-visible:ring-inset"
            >
              <span className="rotate-180 text-xs font-medium tracking-wide [writing-mode:vertical-rl]">
                {title}
              </span>
            </button>
          )}
        </aside>,
        document.body,
      )}
    </>
  );
}
