import type { Transaction } from "@maille/core/activities";
import type { TransactionTemplate } from "@maille/core/transactions";

import {
  Trash2,
  LayersPlus,
  CornerRightDown,
  ListPlus,
  Plus,
} from "lucide-react";
import * as React from "react";

import { useTemplateMutations } from "@/components/transactions/templates/mutations";
import { SaveTemplateDialog } from "@/components/transactions/templates/save-template-dialog";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useTemplates } from "@/stores/transactions/templates";

interface TransactionDropdownProps {
  transactions: Omit<Transaction, "id">[];
  baseAmount: number;
  onAddTransaction: () => void;
  onApplyTemplate: (template: TransactionTemplate, baseAmount: number) => void;
}

export function TransactionDropdown({
  transactions,
  baseAmount,
  onAddTransaction,
  onApplyTemplate,
}: TransactionDropdownProps) {
  const templates = useTemplates((state) => state.templates);
  const { deleteTemplate } = useTemplateMutations();
  const [showSaveDialog, setShowSaveDialog] = React.useState(false);

  const handleSaveTemplate = () => {
    setShowSaveDialog(true);
  };

  const handleApplyTemplate = (template: TransactionTemplate) => {
    onApplyTemplate(template, baseAmount);
  };

  const handleDeleteTemplate = (templateId: string) => {
    const template = templates.find((item) => item.id === templateId);
    if (template) deleteTemplate(template);
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon">
            <ListPlus />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-[200px]">
          <DropdownMenuItem onClick={onAddTransaction}>
            <Plus />
            Add transaction
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuGroup>
            <DropdownMenuLabel>Templates</DropdownMenuLabel>
            {templates.map((template) => (
              <DropdownMenuSub key={template.id}>
                <DropdownMenuSubTrigger>{template.name}</DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuItem
                    disabled={baseAmount <= 0}
                    onClick={() => handleApplyTemplate(template)}
                  >
                    <CornerRightDown />
                    <span>Apply template</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => handleDeleteTemplate(template.id)}
                    variant="destructive"
                  >
                    <Trash2 />
                    <span>Delete template</span>
                  </DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            ))}
            {templates.length === 0 && (
              <div className="px-2 py-1 text-xs text-muted-foreground">
                No template saved yet.
              </div>
            )}
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={baseAmount <= 0}
            onClick={handleSaveTemplate}
          >
            <LayersPlus className="h-4 w-4" />
            <span>Save as template</span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <SaveTemplateDialog
        open={showSaveDialog}
        baseAmount={baseAmount}
        onOpenChange={setShowSaveDialog}
        transactions={transactions}
      />
    </>
  );
}
