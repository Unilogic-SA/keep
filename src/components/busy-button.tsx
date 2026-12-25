import type { ComponentProps } from "react"
import { Button } from "@/components/ui/button"
import { Spinner } from "@/components/ui/spinner"

/** A button that shows it's working and can't be pressed twice. */
export function BusyButton({ busy, disabled, children, ...props }: ComponentProps<typeof Button> & { busy?: boolean }) {
  return <Button disabled={disabled || busy} aria-busy={busy || undefined} {...props}>{busy && <Spinner data-icon="inline-start" />}{children}</Button>
}
