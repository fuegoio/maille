import { useHotkey } from "@tanstack/react-hotkeys";
import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/button";

import type { TransactionViewFilter } from "./transaction-view";

import { TransactionsCommandPalette } from "./transactions-command-palette";

interface TransactionsSelectionProps {
  /** The side the selecting view shows the transactions from. */
  filter: TransactionViewFilter;
  selectedTransactions: string[];
  onClearSelection: () => void;
}

export function TransactionsSelection({
  filter,
  selectedTransactions,
  onClearSelection,
}: TransactionsSelectionProps) {
  const [paletteOpened, setPaletteOpened] = useState(false);
  const show = selectedTransactions.length > 0;

  useHotkey("Mod+K", (event) => {
    if (!selectedTransactions.length) return null;
    event.preventDefault();
    setPaletteOpened(true);
  });

  if (!show) return null;
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          transition={{
            duration: 0.12,
            type: "keyframes",
            ease: "easeOut",
          }}
          className="fixed right-0 bottom-5 left-0 z-40 flex justify-center"
        >
          <div className="flex items-center gap-2 rounded bg-muted p-2 shadow-xl ring-1 ring-foreground/10">
            <Button
              variant="outline"
              size="sm"
              className="flex items-center gap-1"
              onClick={onClearSelection}
            >
              <span>{selectedTransactions.length} selected</span>
              <X className="h-4 w-4" />
            </Button>
            <div className="h-5 w-px bg-border" />

            <Button
              variant="default"
              size="sm"
              onClick={() => setPaletteOpened(true)}
            >
              Actions
              <div className="rounded bg-muted/20 px-1.5 py-0.5 text-xs tracking-widest">
                ⌘K
              </div>
            </Button>
          </div>

          <TransactionsCommandPalette
            filter={filter}
            selectedTransactions={selectedTransactions}
            open={paletteOpened}
            onOpenChange={setPaletteOpened}
            onClearSelection={onClearSelection}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
}
