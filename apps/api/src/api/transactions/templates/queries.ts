import { asc, eq } from "drizzle-orm";

import { builder } from "@/api/builder";
import { db } from "@/database";
import { transactionTemplates } from "@/tables";

import { TransactionTemplateSchema } from "./schemas";

export const registerTransactionTemplatesQueries = () => {
  builder.queryField("transactionTemplates", (t) =>
    t.field({
      type: [TransactionTemplateSchema],
      resolve: async (root, args, ctx) =>
        db
          .select()
          .from(transactionTemplates)
          .where(eq(transactionTemplates.user, ctx.user.id))
          .orderBy(asc(transactionTemplates.createdAt)),
    }),
  );
};
