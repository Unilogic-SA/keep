import { timingSafeEqual } from "node:crypto"
import { CODE_ALPHABET, CODE_LENGTH } from "../../shared/domain.ts"

const ID_ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz"

/** Uniform random string. Rejection sampling, because a plain modulo favours early letters. */
function randomString(alphabet: string, length: number): string {
  const limit = 256 - (256 % alphabet.length)
  let out = ""
  while (out.length < length) {
    for (const byte of crypto.getRandomValues(new Uint8Array(length * 2))) {
      if (byte < limit && out.length < length) out += alphabet[byte % alphabet.length]
    }
  }
  return out
}

export const newId = () => randomString(ID_ALPHABET, 20)
/** 200+ bits. Used for sessions, invites, resets and request tracking links. */
export const newToken = () => randomString(ID_ALPHABET, 40)
export const newCode = () => randomString(CODE_ALPHABET, CODE_LENGTH)

export async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))
  return Buffer.from(digest).toString("hex")
}

const seal = (key: string, salt: string) => sha256(`${salt}:${key}`)

/**
 * `key` is what shared/password.ts made from the password: 256 bits that already cost 600,000
 * rounds per guess. A salted hash on top is enough to stop a leaked row being used to sign in.
 */
export async function hashPassword(key: string): Promise<string> {
  const salt = newToken()
  return `k1$${salt}$${await seal(key, salt)}`
}

export async function verifyPassword(key: string, stored: string): Promise<boolean> {
  const [scheme, salt, hash] = stored.split("$")
  if (scheme !== "k1" || !salt || !hash) return false
  return timingSafeEqual(Buffer.from(await seal(key, salt)), Buffer.from(hash))
}
