import "dotenv/config";

import { prisma } from "@/lib/prisma.js";
import { runProjectDemo } from "@/demo/run-demo.js";

/**
 * CLI helper: runs the deterministic demo against the first (or PROJECT_ID) project.
 */
async function main(): Promise<void> {
  const envProject = process.env.PROJECT_ID;
  const projectId =
    envProject &&
    envProject.length > 0 &&
    !envProject.includes("cuid-here") &&
    envProject !== "project-cuid-here"
      ? envProject
      : (
          await prisma.project.findFirst({
            where: { deletedAt: null },
            orderBy: { createdAt: "asc" },
          })
        )?.id;

  if (!projectId) {
    throw new Error("No project found — run npm run db:seed first");
  }

  const result = await runProjectDemo(projectId, prisma);
  console.info(JSON.stringify(result, null, 2));
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
