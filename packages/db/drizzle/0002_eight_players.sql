ALTER TABLE "games" DROP CONSTRAINT "valid_players";--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "valid_players" CHECK ("games"."player_count" between 2 and 8);