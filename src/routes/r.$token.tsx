import { publicCommentSchema } from "@shared/schemas"
import type { PublicRequest } from "@shared/types"
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { SearchX } from "lucide-react"
import { Mark } from "@/components/brand"
import { useTitle } from "@/components/page"
import { Splash } from "@/components/states"
import { Button } from "@/components/ui/button"
import { Avatar, Empty } from "@/components/ui/display"
import { Field, FormError, Textarea } from "@/components/ui/field"
import { api, messageOf } from "@/lib/api"
import { useForm } from "@/lib/form"
import { formatDateTime, timeAgo } from "@/lib/format"
import { RequestStatusBadge } from "@/lib/meta"
import { queryClient } from "@/lib/queries"

const trackQuery = (token: string) => queryOptions({ queryKey: ["track", token], queryFn: () => api<PublicRequest>("GET", `/public/requests/${token}`), refetchInterval: 30_000 })

/** Lets someone without an account follow what they reported. */
export const Route = createFileRoute("/r/$token")({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(trackQuery(params.token)),
  pendingComponent: Splash,
  errorComponent: ({ error }) => <Empty className="min-h-dvh justify-center" icon={<SearchX />} title="We can't find that request">{messageOf(error)}</Empty>,
  component: Track,
})

function Track() {
  const { token } = Route.useParams()
  const { data: r } = useSuspenseQuery(trackQuery(token))
  useTitle(`#${r.number} ${r.title}`)
  const form = useForm(publicCommentSchema, { body: "" }, async (data) => {
    await api("POST", `/public/requests/${token}/comments`, data)
    form.set({ body: "" })
    await queryClient.invalidateQueries({ queryKey: ["track", token] })
  })
  const closed = r.status === "resolved" || r.status === "declined"
  return (
    <main className="mx-auto min-h-dvh w-full max-w-md px-4 pb-10 pt-4">
      <div className="mb-6 flex h-9 items-center justify-center gap-2 text-[15px] font-semibold"><Mark className="size-5" />{r.workspace}</div>
      <div className="flex items-center gap-2 text-[13px] text-muted-foreground"><span>#{r.number}</span><RequestStatusBadge status={r.status} /><time title={formatDateTime(r.createdAt)}>{timeAgo(r.createdAt)}</time></div>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">{r.title}</h1>
      {r.item && <p className="mt-1 text-muted-foreground">{r.item}</p>}
      {r.body && <p className="mt-4 whitespace-pre-wrap">{r.body}</p>}
      <ol className="mt-8 grid gap-4 border-t pt-6">
        {!r.comments.length && <li className="text-muted-foreground">Nobody has replied yet. This page updates by itself.</li>}
        {r.comments.map((c, i) => <li key={i} className="flex gap-3"><Avatar name={c.authorName} size="sm" /><div className="min-w-0"><p className="text-[13px]"><span className="font-medium">{c.mine ? "You" : c.authorName}</span> <span className="text-muted-foreground">{timeAgo(c.createdAt)}</span></p><p className="mt-0.5 whitespace-pre-wrap break-words">{c.body}</p></div></li>)}
      </ol>
      <form onSubmit={form.submit} className="mt-8 grid gap-3">
        <Field label={closed ? "Not sorted? Write back to reopen it" : "Reply"} error={form.errors.body}><Textarea {...form.text("body")} /></Field>
        <FormError>{form.error}</FormError>
        <Button type="submit" busy={form.busy} className="justify-self-end">Send</Button>
      </form>
    </main>
  )
}
