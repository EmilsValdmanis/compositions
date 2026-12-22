import { SQL } from "bun";
import { drizzle } from "drizzle-orm/bun-sql";
import * as schema from "./schema";

export function connect(url: string) {
  const client = new SQL(url, { connectionTimeout: 5, idleTimeout: 30, max: 12 });
  return drizzle(client, { schema, casing: "snake_case" });
}
export type Database = ReturnType<typeof connect>;
export type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];
