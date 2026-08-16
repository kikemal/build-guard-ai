import { execSync } from "node:child_process";

/**
 * Runs Prisma migrations then starts the API server (Docker entrypoint).
 */
function main(): void {
  console.info("[docker] running prisma migrate deploy");
  execSync("npx prisma migrate deploy", { stdio: "inherit" });
  console.info("[docker] starting API server");
  execSync("node dist/api/server.js", { stdio: "inherit" });
}

try {
  main();
} catch (err) {
  console.error(err);
  process.exit(1);
}
