import { migrate } from "drizzle-orm/bun-sql/migrator";
import { connect, type Database } from "./client";

export async function migrateDatabase(db: Database) {
  await db.ready();
  return migrate(db, { migrationsFolder: `${import.meta.dir}/../drizzle` });
}

if (import.meta.main) {
  const url = Bun.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is required");
  const db = connect(url);
  try {
    await migrateDatabase(db);
  } finally {
    await db.$client.close();
  }
}
