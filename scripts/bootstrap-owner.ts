import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import { hashAdminPassword } from "../src/lib/auth/passwords";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is missing.");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
const rl = createInterface({ input: stdin, output: stdout });

async function main() {
  if (await prisma.adminUser.findFirst({ where: { role: "OWNER" } })) {
    throw new Error("An Owner already exists; bootstrap stopped.");
  }

  const email = (await rl.question("Owner email: ")).trim().toLowerCase();
  const password = await rl.question("Owner password (12+ characters): ");

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error("Invalid email.");
  }

  await prisma.adminUser.create({
    data: {
      email,
      passwordHash: await hashAdminPassword(password),
      role: "OWNER",
      isActive: true,
      twoFactorEnabled: false,
    },
  });

  console.log("Owner created. Complete and test TOTP enrollment before enabling Owner login.");
}

main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : "Bootstrap failed.");
    process.exitCode = 1;
  })
  .finally(async () => {
    rl.close();
    await prisma.$disconnect();
  });