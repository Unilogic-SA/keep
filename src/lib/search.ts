/** Search params are written by people and old bookmarks, so keep only the expected keys, as strings. */
export const strings = <K extends string>(...keys: K[]) => (search: Record<string, unknown>): Partial<Record<K, string>> =>
  Object.fromEntries(keys.flatMap((k) => (search[k] === undefined || search[k] === null || search[k] === "" || typeof search[k] === "object" ? [] : [[k, String(search[k])]]))) as Partial<Record<K, string>>
