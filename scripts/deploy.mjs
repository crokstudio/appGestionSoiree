import { spawnSync } from "node:child_process";

function run(command, args) {
  const result = spawnSync(command, args, { stdio: "inherit", shell: process.platform === "win32" });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (!process.env.CLOUDFLARE_D1_DATABASE_ID) {
  console.error("CLOUDFLARE_D1_DATABASE_ID doit être défini dans les variables de build Cloudflare.");
  process.exit(1);
}

run("npm", ["run", "build"]);
run("npx", ["wrangler", "d1", "migrations", "apply", "DB", "--remote", "--config", "dist/server/wrangler.json"]);
run("npx", ["wrangler", "deploy", "--config", "dist/server/wrangler.json"]);
