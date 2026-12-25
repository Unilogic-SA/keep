// Makes sure the client is built before a deploy, wherever the deploy comes from:
//   `wrangler deploy` on your own machine runs this as Wrangler's build command.
//   Cloudflare's Workers Builds ignores that setting, so there it runs after `pnpm install`.
// `wrangler dev` serves the client through Vite and only needs the folder to exist.
import { execSync } from "node:child_process"
import { existsSync, mkdirSync } from "node:fs"

const afterInstall = process.env.npm_lifecycle_event === "postinstall"
const onCloudflare = Boolean(process.env.WORKERS_CI)

if (process.env.WRANGLER_COMMAND === "dev") {
  if (!existsSync("dist")) mkdirSync("dist")
} else if (afterInstall ? onCloudflare : !(onCloudflare && existsSync("dist/index.html"))) {
  execSync("pnpm run build", { stdio: "inherit" })
}
