CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" uuid NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"scope" text,
	"password" text,
	"access_token_expires_at" timestamp with time zone,
	"refresh_token_expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "player_statistics" (
	"user_id" uuid NOT NULL,
	"game_mode" text NOT NULL,
	"totals" jsonb NOT NULL,
	"rating" integer DEFAULT 1000 NOT NULL,
	CONSTRAINT "player_statistics_user_id_game_mode_pk" PRIMARY KEY("user_id","game_mode"),
	CONSTRAINT "valid_rating" CHECK ("player_statistics"."rating">=0)
);
--> statement-breakpoint
CREATE TABLE "friendships" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sender_id" uuid NOT NULL,
	"recipient_id" uuid NOT NULL,
	"accepted" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "different_friends" CHECK ("friendships"."sender_id" <> "friendships"."recipient_id")
);
--> statement-breakpoint
CREATE TABLE "games" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_code" text NOT NULL,
	"status" text NOT NULL,
	"game_mode" text NOT NULL,
	"rounds_played" integer NOT NULL,
	"player_count" integer NOT NULL,
	"started_at" timestamp with time zone NOT NULL,
	"completed_at" timestamp with time zone,
	"playtime_seconds" integer NOT NULL,
	CONSTRAINT "valid_players" CHECK ("games"."player_count" between 2 and 4),
	CONSTRAINT "valid_game_mode" CHECK ("games"."game_mode" in ('quick','full')),
	CONSTRAINT "valid_game_progress" CHECK (("games"."status"='in_progress') = ("games"."completed_at" is null))
);
--> statement-breakpoint
CREATE TABLE "game_invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"sender_id" uuid NOT NULL,
	"recipient_id" uuid NOT NULL,
	"room_code" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "different_invite_users" CHECK ("game_invites"."sender_id" <> "game_invites"."recipient_id"),
	CONSTRAINT "valid_expiry" CHECK ("game_invites"."expires_at" > "game_invites"."created_at")
);
--> statement-breakpoint
CREATE TABLE "game_rating_changes" (
	"game_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"rating_before" integer NOT NULL,
	"rating_after" integer NOT NULL,
	"rules_version" text NOT NULL,
	CONSTRAINT "game_rating_changes_game_id_user_id_pk" PRIMARY KEY("game_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "game_bug_reports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"room_code" text NOT NULL,
	"reporter_player_id" text NOT NULL,
	"reporter_user_id" uuid,
	"description" text NOT NULL,
	"game_state" jsonb NOT NULL,
	"round" integer NOT NULL,
	"turn" integer NOT NULL,
	"requested_abort" boolean NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	CONSTRAINT "valid_description" CHECK (btrim("game_bug_reports"."description") <> '' and char_length("game_bug_reports"."description") <= 500)
);
--> statement-breakpoint
CREATE TABLE "game_results" (
	"game_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"placement" integer,
	"forfeited" boolean NOT NULL,
	"total_points" integer NOT NULL,
	"statistics" jsonb NOT NULL,
	CONSTRAINT "game_results_game_id_user_id_pk" PRIMARY KEY("game_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "rooms" (
	"code" text PRIMARY KEY NOT NULL,
	"state" jsonb NOT NULL,
	"revision" integer DEFAULT 1 NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"user_id" uuid NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "sessions_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"is_admin" boolean DEFAULT false NOT NULL,
	"onboarding_version" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email"),
	CONSTRAINT "onboarding_nonnegative" CHECK ("users"."onboarding_version" >= 0)
);
--> statement-breakpoint
CREATE TABLE "verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"identifier" text NOT NULL,
	"value" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_statistics" ADD CONSTRAINT "player_statistics_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "friendships" ADD CONSTRAINT "friendships_recipient_id_users_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_invites" ADD CONSTRAINT "game_invites_sender_id_users_id_fk" FOREIGN KEY ("sender_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_invites" ADD CONSTRAINT "game_invites_recipient_id_users_id_fk" FOREIGN KEY ("recipient_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_rating_changes" ADD CONSTRAINT "game_rating_changes_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_rating_changes" ADD CONSTRAINT "game_rating_changes_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_bug_reports" ADD CONSTRAINT "game_bug_reports_reporter_user_id_users_id_fk" FOREIGN KEY ("reporter_user_id") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_results" ADD CONSTRAINT "game_results_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_results" ADD CONSTRAINT "game_results_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "accounts_provider_id_account_id_index" ON "accounts" USING btree ("provider_id","account_id");--> statement-breakpoint
CREATE INDEX "accounts_user_id_index" ON "accounts" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "friend_pair" ON "friendships" USING btree (least("sender_id","recipient_id"),greatest("sender_id","recipient_id"));--> statement-breakpoint
CREATE INDEX "friendships_sender_id_index" ON "friendships" USING btree ("sender_id");--> statement-breakpoint
CREATE INDEX "friendships_recipient_id_index" ON "friendships" USING btree ("recipient_id");--> statement-breakpoint
CREATE INDEX "games_started_at_index" ON "games" USING btree ("started_at");--> statement-breakpoint
CREATE INDEX "games_completed_at_index" ON "games" USING btree ("completed_at" DESC NULLS LAST);--> statement-breakpoint
CREATE UNIQUE INDEX "game_invites_sender_id_recipient_id_room_code_index" ON "game_invites" USING btree ("sender_id","recipient_id","room_code");--> statement-breakpoint
CREATE INDEX "game_invites_recipient_id_expires_at_index" ON "game_invites" USING btree ("recipient_id","expires_at");--> statement-breakpoint
CREATE INDEX "game_invites_expires_at_index" ON "game_invites" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "open_reports" ON "game_bug_reports" USING btree ("created_at" DESC NULLS LAST) WHERE "game_bug_reports"."completed_at" is null;--> statement-breakpoint
CREATE INDEX "game_bug_reports_created_at_index" ON "game_bug_reports" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "game_bug_reports_completed_at_index" ON "game_bug_reports" USING btree ("completed_at");--> statement-breakpoint
CREATE INDEX "game_results_user_id_game_id_index" ON "game_results" USING btree ("user_id","game_id");--> statement-breakpoint
CREATE INDEX "sessions_user_id_index" ON "sessions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "sessions_expires_at_index" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "verifications_identifier_index" ON "verifications" USING btree ("identifier");--> statement-breakpoint
CREATE INDEX "verifications_expires_at_index" ON "verifications" USING btree ("expires_at");