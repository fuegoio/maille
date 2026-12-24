import type { LucideIcon } from "lucide-react";

import { CATEGORY_COLOR_NAMES, CATEGORY_COLORS } from "@maille/core/activities";
import { Check, CircleDashed, Search } from "lucide-react";
import { useMemo, useRef, useState } from "react";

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
import { swatchCheckColor } from "@/lib/fund-colors";
import { cn } from "@/lib/utils";

interface IconPickerProps {
  value: string | null;
  onChange: (icon: string | null) => void;
  placeholder?: string;
  className?: string;
  /** Category icon tint; when onColorChange is set, a full-width row of
   *  color circles sits above the icon grid and tints it live. Null (the
   *  grey circle) keeps the mark monochrome. */
  color?: string | null;
  onColorChange?: (color: string | null) => void;
}

type IconEntry = {
  icon: LucideIcon;
  label: string;
  keywords?: string;
  group: string;
};

const ALL_ENTRIES = Object.entries(ENTITY_ICONS) as [
  EntityIconKey,
  IconEntry,
][];

/** The modal dialog scroll lock (react-remove-scroll) cancels native
 *  wheel/touch scrolling on portaled content and hides body overflow via
 *  an injected stylesheet; while locked we scroll manually. */
function isScrollLocked() {
  return getComputedStyle(document.body).overflow === "hidden";
}

/**
 * The monochrome icon set for categories, subcategories and projects:
 * a large curated vocabulary, grouped by theme, with search. The chosen
 * key is stored in the entity's `emoji` column (a plain string field).
 */
export function IconPicker({
  value,
  onChange,
  placeholder,
  className,
  color,
  onColorChange,
}: IconPickerProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const touchY = useRef<number | null>(null);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return ALL_ENTRIES;
    return ALL_ENTRIES.filter(
      ([key, { label, keywords }]) =>
        key.includes(query) ||
        label.toLowerCase().includes(query) ||
        // Keywords match by word prefix so "sport" does not hit
        // "transport" (tran-sport) and similar substring coincidences.
        (keywords?.split(" ").some((word) => word.startsWith(query)) ?? false),
    );
  }, [search]);

  const groups = useMemo(() => {
    const byGroup = new Map<string, [EntityIconKey, IconEntry][]>();
    for (const entry of ALL_ENTRIES) {
      const group = entry[1].group;
      const list = byGroup.get(group) ?? [];
      list.push(entry);
      byGroup.set(group, list);
    }
    return [...byGroup.entries()];
  }, []);

  const close = () => {
    setOpen(false);
    setSearch("");
  };

  const renderButton = ([key, { icon: Icon, label }]: [
    EntityIconKey,
    IconEntry,
  ]) => {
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
          selected && "bg-muted text-foreground ring-1 ring-foreground/20",
        )}
        onClick={() => {
          onChange(key);
          close();
        }}
      >
        <Icon
          className="size-4"
          strokeWidth={1.75}
          style={color ? { color } : undefined}
        />
      </Button>
    );
  };

  const searching = search.trim().length > 0;

  const body = (
    <>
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
      <div
        ref={scrollRef}
        className="max-h-72 overflow-y-auto"
        onWheel={(e) => {
          // Portaled content inside a modal dialog cannot scroll
          // natively (the dialog scroll lock cancels it); scroll manually.
          if (isScrollLocked() && scrollRef.current) {
            const delta = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
            scrollRef.current.scrollTop += delta;
          }
        }}
        onTouchStart={(e) => {
          touchY.current = e.touches[0]?.clientY ?? null;
        }}
        onTouchMove={(e) => {
          if (!isScrollLocked() || !scrollRef.current) return;
          const y = e.touches[0]?.clientY;
          if (y == null || touchY.current == null) return;
          scrollRef.current.scrollTop -= y - touchY.current;
          touchY.current = y;
        }}
      >
        {filtered.length === 0 ? (
          <div className="px-2 py-6 text-center text-sm text-muted-foreground">
            No icons found
          </div>
        ) : searching ? (
          <div className="grid grid-cols-8 gap-1">
            {filtered.map(renderButton)}
          </div>
        ) : (
          groups.map(([group, groupEntries]) => (
            <div key={group} className="mb-2 last:mb-0">
              <div className="sticky top-0 z-10 bg-popover px-1 py-1 text-xs font-medium text-muted-foreground">
                {group}
              </div>
              <div className="grid grid-cols-8 gap-1">
                {groupEntries.map(renderButton)}
              </div>
            </div>
          ))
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
    </>
  );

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
            <EntityIcon value={value} className="size-4" color={color} />
          ) : (
            <CircleDashed
              className="size-4 text-muted-foreground/60"
              strokeWidth={1.75}
              style={color ? { color } : undefined}
            />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className={cn("w-72 p-2", onColorChange && "gap-0 p-0")}>
        {onColorChange && (
          <div className="flex items-center justify-between border-b px-3 py-2.5">
            <button
              type="button"
              title="Grey"
              aria-label="Grey"
              aria-pressed={!color}
              onClick={() => onColorChange(null)}
              className={cn(
                "flex size-6 items-center justify-center rounded-full bg-muted-foreground transition-transform hover:scale-110",
                !color &&
                  "ring-2 ring-foreground/30 ring-offset-1 ring-offset-popover",
              )}
            >
              {!color && (
                <Check className="size-3.5 text-popover" strokeWidth={2.5} />
              )}
            </button>
            {CATEGORY_COLORS.map((swatch) => {
              const selected = color === swatch;
              return (
                <button
                  key={swatch}
                  type="button"
                  title={CATEGORY_COLOR_NAMES[swatch]}
                  aria-label={`${CATEGORY_COLOR_NAMES[swatch]}${selected ? ", selected" : ""}`}
                  aria-pressed={selected}
                  onClick={() => onColorChange(swatch)}
                  className={cn(
                    "flex size-6 items-center justify-center rounded-full transition-transform hover:scale-110",
                    selected &&
                      "ring-2 ring-foreground/30 ring-offset-1 ring-offset-popover",
                  )}
                  style={{ backgroundColor: swatch }}
                >
                  {selected && (
                    <Check
                      className="size-3.5"
                      strokeWidth={2.5}
                      style={{ color: swatchCheckColor(swatch) }}
                    />
                  )}
                </button>
              );
            })}
          </div>
        )}
        {onColorChange ? <div className="p-2">{body}</div> : body}
      </PopoverContent>
    </Popover>
  );
}
