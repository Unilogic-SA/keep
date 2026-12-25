import { stretchPassword } from "@shared/password"
import { changePasswordSchema } from "@shared/schemas"
import { useQuery } from "@tanstack/react-query"
import { createFileRoute } from "@tanstack/react-router"
import { MonitorIcon, SmartphoneIcon } from "lucide-react"
import { Field, PasswordInput } from "@/components/form"
import { Row, Rows, RowText, Section } from "@/components/section"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { SettingsForm } from "@/features/settings"
import { useForm } from "@/lib/form"
import { timeAgo } from "@/lib/format"
import { act, sessionsQuery, useAct, useSession } from "@/lib/queries"

export const Route = createFileRoute("/_app/settings/security")({ component: Security })

function Security() {
  const { me } = useSession()
  const form = useForm(changePasswordSchema, { current: "", password: "" }, async (data) => {
    const [current, password] = await Promise.all([stretchPassword(me.user.email, data.current), stretchPassword(me.user.email, data.password)])
    await act({ method: "POST", path: "/me/password", body: { current, password } }, "Password changed. Your other devices are signed out.")
    form.set({ current: "", password: "" })
  })
  return (
    <>
      <SettingsForm form={{ ...form, dirty: Boolean(form.values.current && form.values.password) }} title="Password" description="Changing it signs you out everywhere else." action="Change password">
        <input type="hidden" autoComplete="username" value={me.user.email} readOnly />
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Current password" error={form.errors.current}><PasswordInput autoComplete="current-password" {...form.text("current")} /></Field>
          <Field label="New password" error={form.errors.password} hint="At least 10 characters"><PasswordInput autoComplete="new-password" {...form.text("password")} /></Field>
        </div>
      </SettingsForm>
      <Sessions />
    </>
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
    <Section flush title="Where you're signed in">
      {!data ? <div className="p-(--card-spacing)"><Skeleton className="h-9" /></div> : <Rows>{data.map((s) => {
        const device = deviceName(s.userAgent)
        const Icon = device.mobile ? SmartphoneIcon : MonitorIcon
        return (
          <li key={s.id}><Row><Icon className="size-4 text-muted-foreground" /><RowText title={device.name}>{s.current ? "Active now" : `Last used ${timeAgo(s.lastSeenAt)}`}</RowText>
            {s.current ? <Badge variant="secondary">This device</Badge> : <Button variant="outline" size="sm" onClick={() => run({ method: "DELETE", path: `/me/sessions/${s.id}` }, "Signed out")}>Sign out</Button>}</Row></li>
        )
      })}</Rows>}
    </Section>
  )
}
