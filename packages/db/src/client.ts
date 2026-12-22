import { SQL } from "bun";
import { drizzle } from "drizzle-orm/bun-sql";
import { createReadiness } from "./readiness";
import * as schema from "./schema";

export function connect(url: string) {
  const options = { connectionTimeout: 5, idleTimeout: 30 };
  const client = new SQL(url, { ...options, max: 12 });
  const ready = createReadiness(client, () => new SQL(url, { ...options, max: 1 }));
  return Object.assign(drizzle(client, { schema, casing: "snake_case" }), { ready });
}
export type Database = ReturnType<typeof connect>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
