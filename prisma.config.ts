import "dotenv/config";
import { defineConfig, env } from "prisma/config";

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Prisma CLI migrations use the direct/session connection.
    // Do not point this at Supabase transaction pooling (port 6543).
    url: env("DIRECT_URL"),
  },
});