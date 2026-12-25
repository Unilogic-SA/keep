import { createFileRoute, redirect } from "@tanstack/react-router"

/** Where assets used to live. Keeps older bookmarks and emails working. */
export const Route = createFileRoute("/equipment/$")({
  beforeLoad: ({ params }) => { throw params._splat ? redirect({ to: "/assets/$id", params: { id: params._splat }, replace: true }) : redirect({ to: "/assets", replace: true }) },
})
