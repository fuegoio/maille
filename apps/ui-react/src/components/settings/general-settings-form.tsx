import { zodResolver } from "@hookform/resolvers/zod";
import { format } from "date-fns";
import { LoaderCircle } from "lucide-react";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import z from "zod";

import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { authClient } from "@/lib/auth";
import { useAuth } from "@/stores/auth";

const formSchema = z.object({
  currency: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{3}$/, "Use a three-letter currency code"),
  startingDate: z.date(),
});

export function GeneralSettingsForm() {
  const user = useAuth((state) => state.user);
  const updateUser = useAuth((state) => state.updateUser);
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      currency: user?.currency || "EUR",
      startingDate: user?.startingDate || new Date(),
    },
  });

  const onSubmit = async (data: z.infer<typeof formSchema>) => {
    setLoading(true);
    setSaved(false);
    setSubmitError(null);

    try {
      const normalizedData = {
        ...data,
        currency: data.currency.toUpperCase(),
      };
      const response = await authClient.updateUser(normalizedData);
      if (!response.data?.status) {
        setSubmitError("Settings could not be saved. Please try again.");
        return;
      }

      updateUser(normalizedData);
      setSaved(true);
    } catch {
      setSubmitError("Settings could not be saved. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="max-w-md space-y-4">
      <FieldGroup className="gap-4">
        <Controller
          name="currency"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="currency">Currency</FieldLabel>
              <Input
                {...field}
                id="currency"
                aria-invalid={fieldState.invalid}
                autoCapitalize="characters"
                autoComplete="off"
                maxLength={3}
                spellCheck={false}
                className="h-9 font-mono uppercase"
                placeholder="EUR"
                onChange={(event) => {
                  setSaved(false);
                  field.onChange(event.target.value.toUpperCase());
                }}
              />
              <FieldDescription>
                Three-letter ISO code used for every amount.
              </FieldDescription>
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />

        <Controller
          name="startingDate"
          control={form.control}
          render={({ field, fieldState }) => (
            <Field data-invalid={fieldState.invalid}>
              <FieldLabel htmlFor="startingDate">Starting date</FieldLabel>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    id="startingDate"
                    className="justify-start font-normal"
                    onClick={() => setSaved(false)}
                  >
                    {field.value ? (
                      format(field.value, "PPP")
                    ) : (
                      <span>Pick a date</span>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-auto p-0" align="start">
                  <Calendar
                    mode="single"
                    selected={field.value}
                    onSelect={(date) => {
                      setSaved(false);
                      field.onChange(date);
                    }}
                    defaultMonth={field.value}
                  />
                </PopoverContent>
              </Popover>
              <FieldDescription>
                Transactions before this date are excluded from balances.
              </FieldDescription>
              {fieldState.invalid && <FieldError errors={[fieldState.error]} />}
            </Field>
          )}
        />
      </FieldGroup>

      {submitError && <FieldError>{submitError}</FieldError>}
      {saved && (
        <p className="text-sm text-muted-foreground">Settings saved.</p>
      )}

      <Button type="submit" disabled={loading}>
        {loading && <LoaderCircle className="size-4 animate-spin" />}
        {loading ? "Saving" : "Save changes"}
      </Button>
    </form>
  );
}
