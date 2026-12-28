import type { schema } from "@compositions/db";

export type Report = typeof schema.reports.$inferInsert;

export type RoomChange = {
  checkpoint?: boolean;
  report?: Report;
  invite?: { recipientId: string; id: string };
};
