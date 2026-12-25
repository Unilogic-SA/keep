import { publicCommentSchema } from "@shared/schemas"
import type { PublicRequest } from "@shared/types"
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { SearchXIcon } from "lucide-react"
import { BusyButton } from "@/components/busy-button"
import { EmptyState } from "@/components/empty-state"
import { Field, FormError, Textarea } from "@/components/form"
import { useTitle } from "@/components/page"
import { PersonAvatar } from "@/components/person"
import { Splash } from "@/components/states"
import { Card, CardContent, CardFooter } from "@/components/ui/card"
import { VisitorPage } from "@/features/visitor"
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
  errorComponent: ({ error }) => <EmptyState className="min-h-dvh" icon={<SearchXIcon />} title="We can't find that request">{messageOf(error)}</EmptyState>,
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
    <VisitorPage name={r.workspace} accent={r.accent} logo={r.logo ? `/api/public/requests/${token}/logo` : null}>
      <Card>
        <CardContent className="flex flex-col gap-3">
          <div className="flex items-center gap-2 text-muted-foreground"><span>#{r.number}</span><RequestStatusBadge status={r.status} /><time title={formatDateTime(r.createdAt)}>{timeAgo(r.createdAt)}</time></div>
          <div><h1 className="text-xl font-semibold tracking-tight">{r.title}</h1>{r.item && <p className="text-muted-foreground">{r.item}</p>}</div>
          {r.body && <p className="whitespace-pre-wrap">{r.body}</p>}
          <ol className="mt-2 flex flex-col gap-4 border-t pt-4">
            {!r.comments.length && <li className="text-muted-foreground">Nobody has replied yet. This page updates by itself.</li>}
            {r.comments.map((c, i) => <li key={i} className="flex gap-3"><PersonAvatar name={c.authorName} /><div className="min-w-0"><p><span className="font-medium">{c.mine ? "You" : c.authorName}</span> <span className="text-muted-foreground">{timeAgo(c.createdAt)}</span></p><p className="mt-0.5 break-words whitespace-pre-wrap">{c.body}</p></div></li>)}
          </ol>
        </CardContent>
        <CardFooter>
          <form onSubmit={form.submit} className="flex w-full flex-col gap-3">
            <Field label={closed ? "Not sorted? Write back to reopen it" : "Reply"} error={form.errors.body}><Textarea className="bg-background" {...form.text("body")} /></Field>
            <FormError>{form.error}</FormError>
            <BusyButton type="submit" className="self-end" busy={form.busy}>Send</BusyButton>
          </form>
        </CardFooter>
      </Card>
    </VisitorPage>
  )
}
