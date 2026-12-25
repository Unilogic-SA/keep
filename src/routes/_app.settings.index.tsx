import { createFileRoute, redirect } from "@tanstack/react-router"

/** The list itself is the page on a phone, and there's always one open beside it anywhere else. */
export const Route = createFileRoute("/_app/settings/")({ beforeLoad: () => { if (innerWidth >= 1024) throw redirect({ to: "/settings/profile", replace: true }) } })
