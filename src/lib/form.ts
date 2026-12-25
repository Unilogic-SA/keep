import { type FormEvent, useCallback, useRef, useState } from "react"
import type * as z from "zod"
import { ApiError, messageOf } from "./api"

/** Validates with the same schema the Worker uses, and puts the Worker's own complaints on the right fields. */
export function useForm<S extends z.ZodType, V extends Partial<z.input<S>> & object>(schema: S, initial: V, onSubmit: (data: z.output<S>) => Promise<unknown>) {
  const [values, setValues] = useState<V>(initial)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const pristine = useRef(initial)

  const set = useCallback((patch: Partial<V>) => {
    setValues((v) => ({ ...v, ...patch }))
    setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !(k in patch))))
    setError(null)
  }, [])

  /** For a rule the schema can't know about. */
  const fail = (fields: Record<string, string>) => setErrors(fields)

  const submit = async (event?: FormEvent<HTMLFormElement>) => {
    event?.preventDefault()
    // Portalled dialogs still bubble through React, so a nested form would submit its parent too.
    event?.stopPropagation()
    if (busy) return
    const form = event?.currentTarget
    const reject = (fields: Record<string, string>, message: string | null) => {
      setErrors(fields)
      setError(message)
      requestAnimationFrame(() => form?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus())
    }
    const parsed = schema.safeParse(values)
    if (!parsed.success) {
      const fields: Record<string, string> = {}
      for (const issue of parsed.error.issues) fields[issue.path.join(".")] ??= issue.message
      return reject(fields, null)
    }
    setBusy(true)
    setError(null)
    try {
      await onSubmit(parsed.data)
      pristine.current = values
    } catch (e) {
      const fields = e instanceof ApiError ? e.fields : {}
      reject(fields, Object.keys(fields).some((k) => k in values) ? null : messageOf(e))
    } finally {
      setBusy(false)
    }
  }

  const dirty = JSON.stringify(values) !== JSON.stringify(pristine.current)
  /** Props for a text input. */
  const text = <K extends keyof V>(key: K) => ({
    name: String(key), value: (values[key] as string | null | undefined) ?? "",
    onChange: (e: { target: { value: string } }) => set({ [key]: e.target.value } as unknown as Partial<V>),
  })
  return { values, set, errors, error, busy, submit, fail, dirty, text }
}
