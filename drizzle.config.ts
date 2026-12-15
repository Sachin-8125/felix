import "dotenv/config";
import { defineConfig } from "drizzle-kit";

const databaseUrl = new URL(process.env.DATABASE_URL!);
databaseUrl.searchParams.set("uselibpqcompat", "true");
databaseUrl.searchParams.set("sslmode", "require");

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema.ts",
  dbCredentials: {
    url: databaseUrl.toString(),
  },
});
