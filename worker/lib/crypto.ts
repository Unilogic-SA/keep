import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto"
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

const N = 16384
const R = 16
const P = 1
const KEY_BYTES = 64

const derive = (password: string, salt: Buffer, length: number, options: ScryptOptions) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password.normalize("NFKC"), salt, length, options, (err, key) => (err ? reject(err) : resolve(key))),
  )

/** The cost is stored with the hash, so it can be raised later without breaking old passwords. */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16)
  const key = await derive(password, salt, KEY_BYTES, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 })
  return ["scrypt", N, R, P, salt.toString("base64url"), key.toString("base64url")].join("$")
}

export async function verifyPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, n, r, p, salt, key] = stored.split("$")
  if (scheme !== "scrypt" || !salt || !key) return false
  const expected = Buffer.from(key, "base64url")
  const actual = await derive(password, Buffer.from(salt, "base64url"), expected.length, {
    N: Number(n), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024,
  })
  return timingSafeEqual(actual, expected)
}

/** Spends the same time as a real check, so sign-in timing doesn't reveal which emails exist. */
export async function burnPasswordCheck(password: string): Promise<void> {
  await derive(password, Buffer.alloc(16), KEY_BYTES, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 })
}
