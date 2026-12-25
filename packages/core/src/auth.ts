const enc = new TextEncoder()
const hex = (b: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(b as ArrayBuffer), x => x.toString(16).padStart(2, '0')).join('')
const unhex = (s: string) => new Uint8Array(s.match(/../g)?.map(h => parseInt(h, 16)) ?? [])

async function derive(password: string, salt: Uint8Array, rounds: number) {
  const key = await crypto.subtle.importKey('raw', enc.encode(password), 'PBKDF2', false, ['deriveBits'])
  return crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: salt as BufferSource, iterations: rounds }, key, 256)
}
export async function hashPassword(password: string, rounds = 600_000) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  return `pbkdf2$${rounds}$${hex(salt)}$${hex(await derive(password, salt, rounds))}`
}
export async function checkPassword(password: string, stored: string) {
  const [, rounds, salt, want] = stored.split('$')
  if (!want) return false
  const got = hex(await derive(password, unhex(salt), Number(rounds)))
  let diff = got.length ^ want.length
  for (let i = 0; i < want.length; i++) diff |= got.charCodeAt(i) ^ want.charCodeAt(i)
  return diff === 0
}
/** Sessions are stored hashed, so a leaked database does not hand out live logins. */
export const hashToken = async (token: string) => hex(await crypto.subtle.digest('SHA-256', enc.encode(token)))
