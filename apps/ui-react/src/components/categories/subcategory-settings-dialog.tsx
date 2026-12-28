import type { ActivitySubCategory } from "@maille/core/activities";

import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import z from "zod";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Field,
  FieldContent,
  FieldError,
  FieldLabel,
} from "@/components/ui/field";
import { IconPicker } from "@/components/ui/icon-picker";
import { Input } from "@/components/ui/input";
import {
  updateActivitySubCategoryMutation,
  deleteActivitySubCategoryMutation,
} from "@/mutations/activities";
import { useActivities } from "@/stores/activities";
import { useSync } from "@/stores/sync";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "../ui/alert-dialog";

const updateSubcategorySchema = z.object({
  name: z.string().min(1, "Name is required"),
  emoji: z.string().nullable().optional(),
  color: z.string().nullable().optional(),
});

type UpdateSubcategoryFormValues = z.infer<typeof updateSubcategorySchema>;

export function SubcategorySettingsDialog({
  subcategory,
  children,
}: {
  subcategory: ActivitySubCategory;
  children?: React.ReactNode;
}) {
  const mutate = useSync((state) => state.mutate);
  const activities = useActivities((state) => state.activities);
  const navigate = useNavigate();

  const [open, setOpen] = useState(false);

  const {
    control,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<UpdateSubcategoryFormValues>({
    resolver: zodResolver(updateSubcategorySchema),
    defaultValues: {
      name: subcategory.name,
      emoji: subcategory.emoji || null,
      color: subcategory.color,
    },
  });

  const color = watch("color");

  const onSubmit = async (data: UpdateSubcategoryFormValues) => {
    mutate({
      name: "updateActivitySubCategory",
      mutation: updateActivitySubCategoryMutation,
      variables: {
        id: subcategory.id,
        name: data.name,
        emoji: data.emoji,
        color: data.color ?? null,
      },
      rollbackData: {
        ...subcategory,
        name: subcategory.name,
        emoji: subcategory.emoji,
        color: subcategory.color,
      },
      events: [
        {
          type: "updateActivitySubCategory",
          payload: {
            id: subcategory.id,
            name: data.name,
            emoji: data.emoji,
            color: data.color ?? null,
          },
        },
      ],
    });

    reset({
      name: data.name,
    });
    setOpen(false);
  };

  const onDelete = async () => {
    mutate({
      name: "deleteActivitySubCategory",
      mutation: deleteActivitySubCategoryMutation,
      variables: {
        id: subcategory.id,
      },
      rollbackData: {
        subcategory: subcategory,
        activities: activities
          .filter((activity) => activity.subcategory === subcategory.id)
          .map((activity) => activity.id),
      },
      events: [
        {
          type: "deleteActivitySubCategory",
          payload: subcategory,
        },
      ],
    });

    await navigate({
      to: "/categories/$id",
      params: { id: subcategory.category },
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {children && <DialogTrigger asChild>{children}</DialogTrigger>}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Subcategory settings</DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Field>
            <FieldLabel>Name</FieldLabel>
            <FieldContent>
              <Controller
                name="name"
                control={control}
                render={({ field }) => (
                  <Input
                    {...field}
                    placeholder="Subcategory name"
                    className={errors.name ? "border-destructive" : ""}
                    autoFocus
                  />
                )}
              />
              <FieldError errors={[errors.name]} />
            </FieldContent>
          </Field>

          <Field>
            <FieldLabel>Icon</FieldLabel>
            <FieldContent>
              <Controller
                name="emoji"
                control={control}
                render={({ field }) => (
                  <IconPicker
                    value={field.value || null}
                    onChange={field.onChange}
                    color={color ?? null}
                    onColorChange={(next) => setValue("color", next)}
                  />
                )}
              />
            </FieldContent>
          </Field>

          <DialogFooter>
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button type="button" variant="destructive">
                  Delete subcategory
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Delete subcategory</AlertDialogTitle>
                  <AlertDialogDescription>
                    Are you sure you want to delete this subcategory? This
                    action cannot be undone.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={onDelete} variant="destructive">
                    Delete
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
            <div className="flex-1" />
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
