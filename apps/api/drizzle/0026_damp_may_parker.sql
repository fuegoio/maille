CREATE TABLE "budget_adjustments" (
	"id" text PRIMARY KEY NOT NULL,
	"user" text NOT NULL,
	"budget" text NOT NULL,
	"date" timestamp NOT NULL,
	"delta" real NOT NULL,
	"note" text
);
--> statement-breakpoint
CREATE TABLE "budget_levels" (
	"id" text PRIMARY KEY NOT NULL,
	"user" text NOT NULL,
	"budget" text NOT NULL,
	"amount" real NOT NULL,
	"effective_from" timestamp NOT NULL,
	CONSTRAINT "budget_levels_budget_effective_from_key" UNIQUE("budget","effective_from")
);
--> statement-breakpoint
CREATE TABLE "budget_overrides" (
	"id" text PRIMARY KEY NOT NULL,
	"user" text NOT NULL,
	"budget" text NOT NULL,
	"period_start" timestamp NOT NULL,
	"amount" real NOT NULL,
	CONSTRAINT "budget_overrides_budget_period_start_key" UNIQUE("budget","period_start")
);
--> statement-breakpoint
CREATE TABLE "budgets" (
	"id" text PRIMARY KEY NOT NULL,
	"user" text NOT NULL,
	"name" text,
	"type" text NOT NULL,
	"category" text,
	"period" text NOT NULL,
	"carryover_window" integer,
	"start_date" timestamp NOT NULL,
	"end_date" timestamp,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "funds" ALTER COLUMN "color" SET DEFAULT '#8691e1';--> statement-breakpoint
ALTER TABLE "budget_adjustments" ADD CONSTRAINT "budget_adjustments_user_user_id_fk" FOREIGN KEY ("user") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_adjustments" ADD CONSTRAINT "budget_adjustments_budget_budgets_id_fk" FOREIGN KEY ("budget") REFERENCES "public"."budgets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_levels" ADD CONSTRAINT "budget_levels_user_user_id_fk" FOREIGN KEY ("user") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_levels" ADD CONSTRAINT "budget_levels_budget_budgets_id_fk" FOREIGN KEY ("budget") REFERENCES "public"."budgets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_overrides" ADD CONSTRAINT "budget_overrides_user_user_id_fk" FOREIGN KEY ("user") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budget_overrides" ADD CONSTRAINT "budget_overrides_budget_budgets_id_fk" FOREIGN KEY ("budget") REFERENCES "public"."budgets"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_user_user_id_fk" FOREIGN KEY ("user") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_category_activity_categories_id_fk" FOREIGN KEY ("category") REFERENCES "public"."activity_categories"("id") ON DELETE cascade ON UPDATE no action;