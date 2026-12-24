import { eq } from "drizzle-orm";

import { builder } from "@/api/builder";
import { db } from "@/database";
import { budgets } from "@/tables";

import { BudgetSchema } from "./schemas";

export const registerBudgetsQueries = () => {
  builder.queryField("budgets", (t) =>
    t.field({
      type: [BudgetSchema],
      resolve: async (root, args, ctx) =>
        db.select().from(budgets).where(eq(budgets.user, ctx.user.id)),
    }),
  );
};
