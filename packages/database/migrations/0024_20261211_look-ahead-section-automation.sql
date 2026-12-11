ALTER TABLE "activities" ADD COLUMN "look_ahead_section_is_manual" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "activities" ADD COLUMN "is_long_term_outlook" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "categories" ADD COLUMN "look_ahead_section" varchar(50);