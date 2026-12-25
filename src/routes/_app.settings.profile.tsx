import { stretchPassword } from "@shared/password"
import { changePasswordSchema, profileSchema } from "@shared/schemas"
import { useQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { Monitor, Moon, Plus, Smartphone, Sun } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Segmented, SwitchRow } from "@/components/ui/controls"
import { Badge, Skeleton } from "@/components/ui/display"
import { Field, FormError, Input, PasswordInput } from "@/components/ui/field"
import { Section } from "@/features/settings-section"
import { useForm } from "@/lib/form"
import { timeAgo } from "@/lib/format"
import { act, sessionsQuery, useAct, useSession } from "@/lib/queries"
import { setTheme, useTheme } from "@/lib/theme"

export const Route = createFileRoute("/_app/settings/profile")({ component: Profile })

function Profile() {
  const { me, member } = useSession()
  const theme = useTheme()
  const form = useForm(profileSchema, { name: member.name, notifyEmail: member.notifyEmail }, (data) => act({ method: "PATCH", path: "/me", body: data }, "Saved"))
  return <>
    <Section title="Your details" footer={<Button type="submit" form="profile-form" busy={form.busy}>Save</Button>}>
      <form id="profile-form" onSubmit={form.submit} noValidate className="grid gap-4">
        <div className="grid gap-4 sm:grid-cols-2"><Field label="Name" error={form.errors.name}><Input autoComplete="name" {...form.text("name")} /></Field><Field label="Email"><Input value={me.user.email} disabled /></Field></div>
        {me.emailEnabled && <SwitchRow label="Email me too" hint="Reminders and replies arrive by email as well as here." checked={form.values.notifyEmail} onChange={(notifyEmail) => form.set({ notifyEmail })} />}
        <FormError>{form.error}</FormError>
      </form>
    </Section>
    <Section title="Appearance"><Segmented label="Theme" value={theme} onChange={setTheme} options={[{ value: "system", label: "Match my device", icon: <Monitor /> }, { value: "light", label: "Light", icon: <Sun /> }, { value: "dark", label: "Dark", icon: <Moon /> }]} /></Section>
    <Password />
    <Sessions />
    <Section title="Workspaces" hint="Run more than one agency? Each workspace is completely separate."><Button asChild variant="outline"><a href="/welcome"><Plus />New workspace</a></Button></Section>
  </>
}

function Password() {
  const { me } = useSession()
  const form = useForm(changePasswordSchema, { current: "", password: "" }, async (data) => {
    const [current, password] = await Promise.all([stretchPassword(me.user.email, data.current), stretchPassword(me.user.email, data.password)])
    await act({ method: "POST", path: "/me/password", body: { current, password } }, "Password changed. Your other devices are signed out.")
    form.set({ current: "", password: "" })
  })
  return (
    <Section title="Password" footer={<Button type="submit" form="password-form" busy={form.busy}>Change password</Button>}>
      <form id="password-form" onSubmit={form.submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <input type="hidden" autoComplete="username" value={me.user.email} readOnly />
        <Field label="Current password" error={form.errors.current}><PasswordInput autoComplete="current-password" {...form.text("current")} /></Field>
        <Field label="New password" error={form.errors.password} hint="At least 10 characters"><PasswordInput autoComplete="new-password" {...form.text("password")} /></Field>
        {form.error && <div className="sm:col-span-2"><FormError>{form.error}</FormError></div>}
      </form>
    </Section>
  )
}

function deviceName(agent: string | null): { name: string; mobile: boolean } {
  const a = agent ?? ""
  const os = /iPhone/.test(a) ? "iPhone" : /iPad/.test(a) ? "iPad" : /Android/.test(a) ? "Android" : /Mac OS/.test(a) ? "Mac" : /Windows/.test(a) ? "Windows" : /Linux/.test(a) ? "Linux" : "Unknown device"
  const browser = /Edg\//.test(a) ? "Edge" : /Firefox|FxiOS/.test(a) ? "Firefox" : /Chrome|CriOS/.test(a) ? "Chrome" : /Safari/.test(a) ? "Safari" : ""
  return { name: browser ? `${browser} on ${os}` : os, mobile: /iPhone|Android/.test(a) }
}

function Sessions() {
  const { data } = useQuery(sessionsQuery)
  const { run } = useAct()
  return (
    <Section title="Where you're signed in">
      {!data ? <Skeleton className="h-10" /> : <ul className="-my-2 divide-y">{data.map((s) => {
        const device = deviceName(s.userAgent)
        const Icon = device.mobile ? Smartphone : Monitor
        return <li key={s.id} className="flex items-center gap-3 py-2.5"><Icon className="size-4.5 text-muted-foreground" /><div className="min-w-0 flex-1"><p>{device.name}</p><p className="text-[13px] text-muted-foreground">{s.current ? "Active now" : `Last used ${timeAgo(s.lastSeenAt)}`}</p></div>{s.current ? <Badge tone="good">This device</Badge> : <Button variant="outline" size="sm" onClick={() => run({ method: "DELETE", path: `/me/sessions/${s.id}` }, "Signed out")}>Sign out</Button>}</li>
      })}</ul>}
    </Section>
  )
}
