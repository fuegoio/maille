import { CircleDashed } from "lucide-react";
import { useState } from "react";

import { EntityIcon } from "@/components/shared/entity-icon";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ENTITY_ICONS, type EntityIconKey } from "@/lib/entity-icons";
import { cn } from "@/lib/utils";

interface IconPickerProps {
  value: string | null;
  onChange: (icon: string | null) => void;
  placeholder?: string;
  className?: string;
}

/**
 * The curated monochrome icon set for categories, subcategories and
 * projects. Deliberately small: sixteen opinionated marks, no search,
 * no free-form emoji. The chosen key is stored in the entity's `emoji`
 * column (a plain string field).
 */
export function IconPicker({
  value,
  onChange,
  placeholder,
  className,
}: IconPickerProps) {
  const [open, setOpen] = useState(false);

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className={cn("h-8 w-8 rounded-full", className)}
          title={placeholder}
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
      <PopoverContent className="w-64 p-2">
        <div className="grid grid-cols-8 gap-1">
          {(Object.keys(ENTITY_ICONS) as EntityIconKey[]).map((key) => {
            const { icon: Icon, label } = ENTITY_ICONS[key];
            const selected = value === key;
            return (
              <Button
                key={key}
                variant="ghost"
                size="icon"
                title={label}
                className={cn(
                  "h-8 w-8 text-muted-foreground hover:bg-muted hover:text-foreground",
                  selected &&
                    "bg-muted text-foreground ring-1 ring-foreground/20",
                )}
                onClick={() => {
                  onChange(key);
                  setOpen(false);
                }}
              >
                <Icon className="size-4" strokeWidth={1.75} />
              </Button>
            );
          })}
        </div>
        <div className="mt-2 flex justify-end border-t pt-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              onChange(null);
              setOpen(false);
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
