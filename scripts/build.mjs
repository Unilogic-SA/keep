// Runs from Wrangler's `build.command`. `wrangler dev` serves the client through
// Vite instead, so only a deploy needs the production bundle.
import { execSync } from "node:child_process"
import { existsSync, mkdirSync } from "node:fs"

if (process.env.WRANGLER_COMMAND === "dev") {
  if (!existsSync("dist")) mkdirSync("dist")
} else {
  execSync("pnpm run build", { stdio: "inherit" })
}
