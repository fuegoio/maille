import { AccountType } from "@maille/core/accounts";
import { builder } from "../builder";
import { AccountSchema, DeleteAccountResponseSchema } from "./schemas";
import { db } from "@/database";
import { accounts, accountsSharing, user as userTable, contacts, funds } from "@/tables";
import { idPattern } from "@/api/idPrefix";
import { addEvent } from "../events";
import { z } from "zod";
import { and, eq, like } from "drizzle-orm";
import { GraphQLError } from "graphql";
import { randomUUID } from "crypto";

const assertFundBelongsToUser = async (fundId: string, userId: string) => {
  const fund = (
    await db
      .select()
      .from(funds)
      .where(and(like(funds.id, idPattern(fundId)), eq(funds.user, userId)))
  )[0];
  if (!fund) {
    throw new GraphQLError("Fund not found");
  }
  return fund.id;
};

// Funds classify balance-sheet money only: expense and revenue accounts hold
// no fund positions, so a default fund there would never be used.
const assertDefaultFundAllowed = (type: AccountType) => {
  if (type === AccountType.EXPENSE || type === AccountType.REVENUE) {
    throw new GraphQLError("A default fund can only be set on balance accounts");
  }
};

export const registerAccountsMutations = () => {
  builder.mutationField("createAccount", (t) =>
    t.field({
      type: AccountSchema,
      args: {
        id: t.arg({
          type: "String",
        }),
        name: t.arg.string(),
        type: t.arg.string(),
        startingBalance: t.arg({
          type: "Float",
          required: false,
        }),
        startingCashBalance: t.arg({
          type: "Float",
          required: false,
        }),
        movements: t.arg({
          type: "Boolean",
          required: false,
        }),
        defaultFund: t.arg({
          type: "String",
          required: false,
        }),
      },
      resolve: async (root, args, ctx) => {
        const AccountTypeEnum = z.enum(AccountType);
        const accountType = AccountTypeEnum.parse(args.type);

        const defaultFund = args.defaultFund
          ? await assertFundBelongsToUser(args.defaultFund, ctx.user.id)
          : null;
        if (defaultFund) {
          assertDefaultFundAllowed(accountType);
        }

        const account = (
          await db
            .insert(accounts)
            .values({
              id: args.id,
              name: args.name,
              startingBalance: args.startingBalance || undefined,
              startingCashBalance: args.movements
                ? args.startingCashBalance || undefined
                : undefined,
              movements: args.movements || false,
              type: accountType,
              user: ctx.user.id,
              defaultFund,
            })
            .returning()
        )[0];
        if (!account) {
          throw new GraphQLError("Failed to create account");
        }

        await addEvent({
          type: "createAccount",
          payload: {
            ...account,
          },
          createdAt: new Date(),
          clientId: ctx.session.id,
          user: ctx.user.id,
        });

        return account;
      },
    }),
  );

  builder.mutationField("updateAccount", (t) =>
    t.field({
      type: AccountSchema,
      args: {
        id: t.arg({
          type: "String",
        }),
        name: t.arg({
          type: "String",
          required: false,
        }),
        startingBalance: t.arg({
          type: "Float",
          required: false,
        }),
        startingCashBalance: t.arg({
          type: "Float",
          required: false,
        }),
        movements: t.arg({
          type: "Boolean",
          required: false,
        }),
        defaultFund: t.arg({
          type: "String",
          required: false,
        }),
      },
      resolve: async (root, args, ctx) => {
        const account = (
          await db
            .select()
            .from(accounts)
            .where(and(like(accounts.id, idPattern(args.id)), eq(accounts.user, ctx.user.id)))
        )[0];
        if (!account) {
          throw new GraphQLError("Account not found");
        }

        const accountUpdates: Partial<typeof account> = {};
        if (args.name) {
          accountUpdates.name = args.name;
        }
        if (args.startingBalance !== undefined) {
          accountUpdates.startingBalance = args.startingBalance ?? undefined;
        }
        if (args.startingCashBalance !== undefined) {
          accountUpdates.startingCashBalance = args.startingCashBalance ?? undefined;
        }
        if (args.movements !== undefined) {
          accountUpdates.movements = args.movements ?? undefined;
        }
        if (args.defaultFund !== undefined) {
          // Null clears the pinned fund: new money on the account stays
          // untracked until a default fund is chosen again.
          if (args.defaultFund) {
            assertDefaultFundAllowed(account.type);
          }
          accountUpdates.defaultFund = args.defaultFund
            ? await assertFundBelongsToUser(args.defaultFund, ctx.user.id)
            : null;
        }

        const updatedAccounts = await db
          .update(accounts)
          .set(accountUpdates)
          .where(eq(accounts.id, account.id))
          .returning();
        const updatedAccount = updatedAccounts[0];

        if (!updatedAccount) {
          throw new GraphQLError("Failed to update account");
        }

        await addEvent({
          type: "updateAccount",
          payload: {
            id: account.id,
            ...accountUpdates,
          },
          createdAt: new Date(),
          clientId: ctx.session.id,
          user: ctx.user.id,
        });

        return updatedAccount;
      },
    }),
  );

  builder.mutationField("deleteAccount", (t) =>
    t.field({
      type: DeleteAccountResponseSchema,
      args: {
        id: t.arg({
          type: "String",
        }),
      },
      resolve: async (root, args, ctx) => {
        const account = (
          await db
            .select()
            .from(accounts)
            .where(and(like(accounts.id, idPattern(args.id)), eq(accounts.user, ctx.user.id)))
        )[0];
        if (!account) {
          throw new GraphQLError("Account not found");
        }

        await db.delete(accounts).where(eq(accounts.id, account.id));

        await addEvent({
          type: "deleteAccount",
          payload: {
            id: account.id,
          },
          createdAt: new Date(),
          clientId: ctx.session.id,
          user: ctx.user.id,
        });

        return {
          id: account.id,
          success: true,
        };
      },
    }),
  );

  builder.mutationField("shareAccount", (t) =>
    t.field({
      type: AccountSchema,
      args: {
        id: t.arg({
          type: "String",
        }),
        userId: t.arg({
          type: "String",
        }),
      },
      resolve: async (root, args, ctx) => {
        // 1. Verify the account exists and belongs to the current user
        const originalAccount = (
          await db
            .select()
            .from(accounts)
            .where(and(like(accounts.id, idPattern(args.id)), eq(accounts.user, ctx.user.id)))
        )[0];
        if (!originalAccount) {
          throw new GraphQLError("Account not found or doesn't belong to you");
        }

        // 2. Verify the contact exists and belongs to the current user
        const contact = (
          await db
            .select()
            .from(contacts)
            .where(and(eq(contacts.contact, args.userId), eq(contacts.user, ctx.user.id)))
        )[0];
        if (!contact) {
          throw new GraphQLError("Contact not found or doesn't belong to you");
        }

        // 3. Verify the contact user exists
        const contactUser = (
          await db.select().from(userTable).where(eq(userTable.id, contact.contact))
        )[0];
        if (!contactUser) {
          throw new GraphQLError("Contact user not found");
        }

        // 4. Create a new account (duplicate) for the contact user
        const sharedAccountId = randomUUID();
        const sharedAccount = (
          await db
            .insert(accounts)
            .values({
              id: sharedAccountId,
              name: originalAccount.name,
              startingBalance: originalAccount.startingBalance,
              startingCashBalance: originalAccount.startingCashBalance,
              movements: originalAccount.movements,
              type: originalAccount.type,
              user: contactUser.id, // This account belongs to the contact user
              default: false,
            })
            .returning()
        )[0];

        if (!sharedAccount) {
          throw new GraphQLError("Failed to create shared account");
        }

        // 5. Create sharing records
        const sharingId = randomUUID();

        // Primary sharing record (original user)
        await db.insert(accountsSharing).values({
          id: randomUUID(),
          sharingId: sharingId,
          role: "primary",
          account: originalAccount.id,
          user: ctx.user.id,
          proportion: 0.5,
        });

        // Secondary sharing record (contact user)
        await db.insert(accountsSharing).values({
          id: randomUUID(),
          sharingId: sharingId,
          role: "secondary",
          account: sharedAccount.id,
          user: contactUser.id,
          proportion: 0.5,
        });

        // 6. Add events
        await addEvent({
          type: "updateAccount",
          payload: {
            id: originalAccount.id,
            sharing: [
              {
                role: "primary",
                sharedWith: contactUser.id,
                proportion: 0.5,
              },
            ],
          },
          createdAt: new Date(),
          clientId: ctx.session.id,
          user: ctx.user.id,
        });

        await addEvent({
          type: "createAccount",
          payload: {
            ...sharedAccount,
            sharing: [
              {
                role: "secondary",
                sharedWith: ctx.user.id,
                proportion: 0.5,
              },
            ],
          },
          createdAt: new Date(),
          clientId: ctx.session.id,
          user: contactUser.id,
        });

        return originalAccount;
      },
    }),
  );
};
