import { ROLE_META } from "@shared/domain"
import { profileSchema } from "@shared/schemas"
import { createFileRoute, Link } from "@tanstack/react-router"
import { Field, Input, SwitchRow } from "@/components/form"
import { PersonAvatar } from "@/components/person"
import { SeeAll } from "@/components/section"
import { Card, CardAction, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { SettingsForm } from "@/features/settings"
import { useForm } from "@/lib/form"
import { act, useSession } from "@/lib/queries"

export const Route = createFileRoute("/_app/settings/profile")({ component: Profile })

function Profile() {
  const { me, member, org, can } = useSession()
  const form = useForm(profileSchema, { name: member.name, notifyEmail: member.notifyEmail }, (data) => act({ method: "PATCH", path: "/me", body: data }, "Saved"))
  return (
    <>
      <Card className="flex-row items-center gap-0">
        <PersonAvatar name={member.name} className="ml-(--card-spacing) size-12" />
        <CardHeader className="flex-1"><CardTitle>{member.name}</CardTitle><CardDescription>{[member.title, `${ROLE_META[member.role].label} at ${org.name}`].filter(Boolean).join(", ")}</CardDescription>{can("people.view") && <CardAction className="self-center"><SeeAll to="/people/$id" params={{ id: member.id }}>See your page</SeeAll></CardAction>}</CardHeader>
      </Card>
      <SettingsForm form={form} title="Your details" description="Your name is what everyone else sees next to your assets.">
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Name" error={form.errors.name}><Input autoComplete="name" {...form.text("name")} /></Field>
          <Field label="Email"><Input value={me.user.email} disabled /></Field>
        </div>
        {me.emailEnabled && <SwitchRow label="Email me too" hint="Reminders and updates arrive by email as well as here." checked={form.values.notifyEmail} onChange={(notifyEmail) => form.set({ notifyEmail })} />}
      </SettingsForm>
      <p className="px-1 text-muted-foreground">Looking for your password? It's under <Link to="/settings/security" className="text-foreground underline underline-offset-4">Password and devices</Link>.</p>
    </>
  )
}
