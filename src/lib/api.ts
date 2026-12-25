export class ApiError extends Error {
  readonly status: number
  readonly fields: Record<string, string>
  constructor(status: number, message: string, fields: Record<string, string> = {}) {
    super(message)
    this.status = status
    this.fields = fields
  }
}

type Method = "GET" | "POST" | "PATCH" | "PUT" | "DELETE"

export async function api<T = unknown>(method: Method, path: string, body?: unknown, signal?: AbortSignal): Promise<T> {
  const form = body instanceof FormData
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method, signal, body: body === undefined ? undefined : form ? body : JSON.stringify(body),
      headers: body === undefined || form ? undefined : { "Content-Type": "application/json" },
    })
  } catch (error) {
    if (signal?.aborted) throw error
    throw new ApiError(0, navigator.onLine ? "Keep can't be reached. Try again in a moment." : "You're offline. Check your connection and try again.")
  }
  return read<T>(response)
}

export async function read<T>(response: Response): Promise<T> {
  const data = (await response.json().catch(() => null)) as { error?: string; fields?: Record<string, string> } | null
  if (!response.ok) throw new ApiError(response.status, data?.error ?? "Something went wrong. Try again.", data?.fields)
  return data as T
}

export const messageOf = (error: unknown) => (error instanceof ApiError ? error.message : "Something went wrong. Try again.")
