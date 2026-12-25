/**
 * Passwords are stretched in the browser, and the server only ever sees the result.
 * It stores a salted hash of that, so reading the database still leaves an attacker
 * 600,000 rounds of work for every guess at every account. Doing the slow part here
 * keeps sign-in inside the 10 ms of CPU a request gets on the Workers Free plan.
 *
 * The email is the salt because it's known before signing in. Changing how this
 * works would lock everybody out, so add a new version beside it instead.
 */
const ROUNDS = 600_000

export async function stretchPassword(email: string, password: string): Promise<string> {
  const text = new TextEncoder()
  const secret = await crypto.subtle.importKey("raw", text.encode(password.normalize("NFKC")), "PBKDF2", false, ["deriveBits"])
  const salt = text.encode(`keep:1:${email.trim().toLowerCase()}`)
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ROUNDS }, secret, 256)
  return Array.from(new Uint8Array(bits), (byte) => byte.toString(16).padStart(2, "0")).join("")
}
