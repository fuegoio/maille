import { useState } from "react";

import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  getLegacyTransactionTemplates,
  legacyTemplateHasFundMoves,
  migrateLegacyTransactionTemplate,
  type LegacyTransactionTemplate,
} from "@/lib/legacy-transaction-templates";

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : String(error);

export function LegacyTransactionTemplatesSettings() {
  const [initial] = useState(() => {
    try {
      return { templates: getLegacyTransactionTemplates(), error: null };
    } catch (error) {
      return { templates: [], error: errorMessage(error) };
    }
  });
  const [templates, setTemplates] = useState(initial.templates);
  const [readError, setReadError] = useState(initial.error);
  const [baseAmounts, setBaseAmounts] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pendingId, setPendingId] = useState<string | null>(null);

  if (templates.length === 0 && !readError) return null;

  const migrate = async (template: LegacyTransactionTemplate) => {
    setPendingId(template.id);
    setErrors((current) => ({ ...current, [template.id]: "" }));
    try {
      const baseAmount = legacyTemplateHasFundMoves(template)
        ? Number(baseAmounts[template.id])
        : undefined;
      await migrateLegacyTransactionTemplate(template, baseAmount);
      setTemplates(getLegacyTransactionTemplates());
      setReadError(null);
    } catch (error) {
      setErrors((current) => ({
        ...current,
        [template.id]: errorMessage(error),
      }));
    } finally {
      setPendingId(null);
    }
  };

  return (
    <section className="space-y-4 rounded-lg border border-warning/40 p-4 sm:p-6">
      <div>
        <h2 className="font-serif text-xl">Legacy transaction templates</h2>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          These browser-saved templates have not been deleted. Fund-leg
          templates need the activity amount used when they were originally
          saved so their absolute fund amounts can be converted without changing
          their meaning.
        </p>
      </div>
      {readError && <p className="text-sm text-destructive">{readError}</p>}
      <div className="space-y-3">
        {templates.map((template) => {
          const needsBaseAmount = legacyTemplateHasFundMoves(template);
          return (
            <div key={template.id} className="space-y-3 rounded-md border p-3">
              <div>
                <p className="text-sm font-medium">
                  {template.name || "Unnamed template"}
                </p>
                <p className="text-xs text-muted-foreground">
                  {Array.isArray(template.transactions)
                    ? template.transactions.length
                    : 0}{" "}
                  transactions
                </p>
              </div>
              {needsBaseAmount && (
                <Field>
                  <FieldLabel htmlFor={`legacy-base-${template.id}`}>
                    Original base amount
                  </FieldLabel>
                  <Input
                    id={`legacy-base-${template.id}`}
                    type="number"
                    min="0"
                    step="any"
                    value={baseAmounts[template.id] ?? ""}
                    onChange={(event) =>
                      setBaseAmounts((current) => ({
                        ...current,
                        [template.id]: event.target.value,
                      }))
                    }
                  />
                </Field>
              )}
              {errors[template.id] && (
                <p className="text-sm text-destructive">
                  {errors[template.id]}
                </p>
              )}
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={pendingId !== null}
                onClick={() => void migrate(template)}
              >
                {pendingId === template.id
                  ? "Migrating…"
                  : needsBaseAmount
                    ? "Migrate template"
                    : "Retry migration"}
              </Button>
            </div>
          );
        })}
      </div>
    </section>
  );
}
