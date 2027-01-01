import { PrismaClient } from "../src/generated/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { hashPassword } from "../src/auth";
import { randomUUID } from "node:crypto";
async function seed() {
  if (!process.env.DATABASE_URL || process.env.NODE_ENV === "production")
    throw Error("Provide a development database.");
  const db = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  try {
    const email = "demo@example.test";
    const passwordHash = await hashPassword(
      process.env.SEED_PASSWORD || randomUUID(),
    );
    await db.user.upsert({
      where: { email },
      update: {},
      create: {
        email,
        passwordHash,
        skills: { create: { name: "React", normalizedName: "react" } },
        applications: {
          create: {
            company: "Example Studio",
            jobTitle: "Developer",
            jobDescription: "Build with React and TypeScript.",
          },
        },
      },
    });
  } finally {
    await db.$disconnect();
  }
}
seed().catch(() => {
  console.error("Seed failed.");
  process.exitCode = 1;
});
