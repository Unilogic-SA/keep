import { ROLE_META } from "@shared/domain"
import { createFileRoute } from "@tanstack/react-router"
import { PlusIcon } from "lucide-react"
import { Row, Rows, RowText, Section } from "@/components/section"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { OrgLogo, switchTo } from "@/features/shell"
import { useSession } from "@/lib/queries"

export const Route = createFileRoute("/_app/settings/workspaces")({ component: Workspaces })

function Workspaces() {
  const { me, org } = useSession()
  return (
    <Section flush title="Workspaces" description="Run more than one company? Each has its own people, assets and look." action={<Button asChild variant="outline" size="sm"><a href="/welcome"><PlusIcon data-icon="inline-start" />New workspace</a></Button>}>
      <Rows>{me.workspaces.map((w) => (
        <li key={w.id}><Row><OrgLogo org={w} /><RowText title={w.name}>{ROLE_META[w.role].label}</RowText>{w.id === org.id ? <Badge variant="secondary">You're here</Badge> : <Button variant="outline" size="sm" onClick={() => void switchTo(w.id)}>Switch</Button>}</Row></li>
      ))}</Rows>
    </Section>
  )
}
