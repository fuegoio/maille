import { useNavigate } from "@tanstack/react-router";
import { Settings } from "lucide-react";

import { DropdownMenuItem } from "./ui/dropdown-menu";

export function SettingsLink() {
  const navigate = useNavigate();

  return (
    <DropdownMenuItem
      className="gap-2 px-3"
      onSelect={() => void navigate({ to: "/settings" })}
    >
      <Settings />
      Settings
    </DropdownMenuItem>
  );
}
