import type { LucideIcon } from "lucide-react";

import { CircleDashed, Search } from "lucide-react";
import { useMemo, useState } from "react";

import { EntityIcon } from "@/components/shared/entity-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  ENTITY_ICONS,
  entityIconLabel,
  type EntityIconKey,
} from "@/lib/entity-icons";
import { cn } from "@/lib/utils";

interface IconPickerProps {
  value: string | null;
  onChange: (icon: string | null) => void;
  placeholder?: string;
  className?: string;
}

/**
 * The monochrome icon set for categories, subcategories and projects:
 * a large curated vocabulary with search. The chosen key is stored in
 * the entity's `emoji` column (a plain string field).
 */
export function IconPicker({
  value,
  onChange,
  placeholder,
  className,
}: IconPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    const entries = Object.entries(ENTITY_ICONS) as [
      EntityIconKey,
      { icon: LucideIcon; label: string; keywords?: string },
    ][];
    if (!query) return entries;
    return entries.filter(
      ([key, { label, keywords }]) =>
        key.includes(query) ||
        label.toLowerCase().includes(query) ||
        // Keywords match by word prefix so "sport" does not hit
        // "transport" (tran-sport) and similar substring coincidences.
        (keywords?.split(" ").some((word) => word.startsWith(query)) ?? false),
    );
  }, [search]);

  const close = () => {
    setOpen(false);
    setSearch("");
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setSearch("");
      }}
    >
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn("h-8 w-8 rounded-full", className)}
          aria-label="Pick an icon"
          title={value ? entityIconLabel(value) : placeholder}
        >
          {value ? (
            <EntityIcon value={value} className="size-4" />
          ) : (
            <CircleDashed
              className="size-4 text-muted-foreground/60"
              strokeWidth={1.75}
            />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-72 p-2">
        <div className="relative mb-2">
          <Search className="absolute top-2 left-2 size-4 text-muted-foreground" />
          <Input
            type="text"
            placeholder="Search icons..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 pl-8 text-sm"
            autoFocus
          />
        </div>
        <div className="max-h-72 overflow-y-auto">
          {filtered.length === 0 ? (
            <div className="px-2 py-6 text-center text-sm text-muted-foreground">
              No icons found
            </div>
          ) : (
            <div className="grid grid-cols-8 gap-1">
              {filtered.map(([key, { icon: Icon, label }]) => {
                const selected = value === key;
                return (
                  <Button
                    key={key}
                    variant="ghost"
                    size="icon"
                    title={label}
                    aria-label={label}
                    className={cn(
                      "h-8 w-8 text-muted-foreground hover:bg-muted hover:text-foreground",
                      selected &&
                        "bg-muted text-foreground ring-1 ring-foreground/20",
                    )}
                    onClick={() => {
                      onChange(key);
                      close();
                    }}
                  >
                    <Icon className="size-4" strokeWidth={1.75} />
                  </Button>
                );
              })}
            </div>
          )}
        </div>
        <div className="mt-2 flex items-center justify-between border-t pt-2">
          <span className="text-xs text-muted-foreground">
            {filtered.length} icons
          </span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onChange(null);
              close();
            }}
            className="text-muted-foreground hover:text-foreground"
          >
            Clear
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
