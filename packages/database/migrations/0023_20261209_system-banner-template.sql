CREATE TABLE "system_banner_templates" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(80) NOT NULL,
	"body_rich_text" text NOT NULL,
	"appearance_preset" varchar(32) DEFAULT 'brand' NOT NULL,
	"icon" varchar(32) DEFAULT 'info' NOT NULL,
	"custom_background_color" varchar(20),
	"primary_action_label" varchar(32),
	"primary_action_href" text,
	"primary_action_link_kind" varchar(16),
	"secondary_action_label" varchar(32),
	"secondary_action_href" text,
	"secondary_action_link_kind" varchar(16),
	"is_dismissible" boolean DEFAULT true NOT NULL,
	"created_date_time" timestamp with time zone DEFAULT now() NOT NULL,
	"created_by" integer NOT NULL,
	"last_updated_date_time" timestamp with time zone DEFAULT now() NOT NULL,
	"last_updated_by" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "banner_settings" ALTER COLUMN "background_color" SET DEFAULT '#003366';--> statement-breakpoint
ALTER TABLE "banner_settings" ALTER COLUMN "text_color" SET DEFAULT '#FFFFFF';--> statement-breakpoint
ALTER TABLE "banner_settings" ADD COLUMN "body_rich_text" text NOT NULL;--> statement-breakpoint
ALTER TABLE "banner_settings" ADD COLUMN "appearance_preset" varchar(32) DEFAULT 'brand' NOT NULL;--> statement-breakpoint
ALTER TABLE "banner_settings" ADD COLUMN "icon" varchar(32) DEFAULT 'info' NOT NULL;--> statement-breakpoint
ALTER TABLE "banner_settings" ADD COLUMN "custom_background_color" varchar(20);--> statement-breakpoint
ALTER TABLE "banner_settings" ADD COLUMN "primary_action_label" varchar(32);--> statement-breakpoint
ALTER TABLE "banner_settings" ADD COLUMN "primary_action_href" text;--> statement-breakpoint
ALTER TABLE "banner_settings" ADD COLUMN "primary_action_link_kind" varchar(16);--> statement-breakpoint
ALTER TABLE "banner_settings" ADD COLUMN "secondary_action_label" varchar(32);--> statement-breakpoint
ALTER TABLE "banner_settings" ADD COLUMN "secondary_action_href" text;--> statement-breakpoint
ALTER TABLE "banner_settings" ADD COLUMN "secondary_action_link_kind" varchar(16);--> statement-breakpoint
ALTER TABLE "banner_settings" ADD COLUMN "schedule_kind" varchar(16) DEFAULT 'none' NOT NULL;--> statement-breakpoint
ALTER TABLE "banner_settings" ADD COLUMN "schedule_start_date" date;--> statement-breakpoint
ALTER TABLE "banner_settings" ADD COLUMN "schedule_end_date" date;--> statement-breakpoint
ALTER TABLE "banner_settings" ADD COLUMN "daily_start_time_of_day" varchar(5);--> statement-breakpoint
ALTER TABLE "banner_settings" ADD COLUMN "daily_end_time_of_day" varchar(5);--> statement-breakpoint
ALTER TABLE "system_banner_templates" ADD CONSTRAINT "system_banner_templates_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "system_banner_templates" ADD CONSTRAINT "system_banner_templates_last_updated_by_users_id_fk" FOREIGN KEY ("last_updated_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "system_banner_templates_name_normalized_unique" ON "system_banner_templates" USING btree (lower(trim("name")));--> statement-breakpoint
ALTER TABLE "banner_settings" DROP COLUMN "content";--> statement-breakpoint
ALTER TABLE "banner_settings" DROP COLUMN "variant";--> statement-breakpoint
ALTER TABLE "banner_settings" DROP COLUMN "dismiss_scope";--> statement-breakpoint
ALTER TABLE "banner_settings" DROP COLUMN "start_date_time";--> statement-breakpoint
ALTER TABLE "banner_settings" DROP COLUMN "end_date_time";