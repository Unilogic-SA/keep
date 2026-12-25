// One command for local development: the Worker on :8787, the client on :5173.
import { spawn } from "node:child_process"
import { mkdirSync } from "node:fs"

mkdirSync("dist", { recursive: true })
const run = (args) => spawn("pnpm", ["exec", ...args], { stdio: "inherit" })
const children = [run(["wrangler", "dev", "--port", "8787", "--test-scheduled"]), run(["vite"])]
const stop = () => children.forEach((c) => c.kill("SIGTERM"))
process.on("SIGINT", stop)
process.on("SIGTERM", stop)
children.forEach((c) => c.on("exit", stop))
