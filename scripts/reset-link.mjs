// Makes a password reset link for the live site, for when someone is locked out and nobody else can help.
// It needs access to the Cloudflare account (`pnpm wrangler login`).
//   pnpm reset-link you@agency.com https://keep.example.workers.dev
//   pnpm reset-link demo@keep.test http://localhost:8787 --local
import { execFileSync } from "node:child_process"
import { createHash, randomBytes } from "node:crypto"

const [email, origin, where = "--remote"] = process.argv.slice(2)
// The address goes into SQL, so it has to look like nothing but an address.
if (!/^[\w.+-]+@[\w.-]+$/.test(email ?? "") || !/^https?:\/\//.test(origin ?? "") || !["--remote", "--local"].includes(where)) {
  console.error("Usage: pnpm reset-link <email> <site address> [--local]")
  process.exit(1)
}
const token = randomBytes(24).toString("hex")
const id = createHash("sha256").update(token).digest("hex")
const sql = `insert into password_resets (id, user_id, expires_at) select '${id}', id, ${Date.now() + 3_600_000} from users where email = '${email.toLowerCase()}' returning user_id`
const out = execFileSync("pnpm", ["exec", "wrangler", "d1", "execute", "DB", where, "--json", "--command", sql], { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] })
if (!JSON.parse(out.slice(out.indexOf("[")))[0].results.length) {
  console.error(`No account uses ${email}.`)
  process.exit(1)
}
console.log(`Works once, for the next hour:\n${new URL(`/reset?token=${token}`, origin)}`)
