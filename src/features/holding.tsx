import type { EquipmentRow } from "@shared/types"
import { Link, useNavigate } from "@tanstack/react-router"
import { cn } from "cn"
import { ArrowRightLeftIcon, CalendarClockIcon, MessageSquareWarningIcon, PrinterIcon, Undo2Icon } from "lucide-react"
import { AssetTag } from "@/components/brand"
import { RowMenu } from "@/components/data-table"
import { Row, Rows, RowText, wholeRow } from "@/components/section"
import { Thumb } from "@/components/thumb"
import { Button } from "@/components/ui/button"
import { relativeDate } from "@/lib/format"
import { AssetStatusBadge } from "@/lib/meta"
import { useCatalog, useSession } from "@/lib/queries"
import { openAssign, openDue, openReturn } from "./custody"
import { openRequest } from "./request-form"

/** What can be done with something that's with a person. Taking it back is there, just not in the way. */
export function useHoldingActions() {
  const { member, can } = useSession()
  const navigate = useNavigate()
  const manage = can("equipment.manage")
  return (e: Pick<EquipmentRow, "id" | "name" | "dueOn" | "holderId">, from?: string) => [
    manage && { label: "Move to someone else", icon: <ArrowRightLeftIcon />, onSelect: () => openAssign([e]) },
    manage && { label: e.dueOn ? "Change the return date" : "Set a return date", icon: <CalendarClockIcon />, onSelect: () => openDue([e], e.dueOn) },
    { label: "Report a problem", icon: <MessageSquareWarningIcon />, onSelect: () => openRequest({ equipmentId: e.id }) },
    manage && { label: "Print label", icon: <PrinterIcon />, onSelect: () => navigate({ to: "/labels", search: { ids: e.id } }) },
    (manage || e.holderId === member.id) && { label: "Mark as returned", icon: <Undo2Icon />, onSelect: () => openReturn([e], from) },
  ]
}

/** The assets with one person, as rows. */
export function HoldingRows({ items, from }: { items: EquipmentRow[]; from?: string }) {
  const { today } = useSession()
  const { category } = useCatalog()
  const actions = useHoldingActions()
  return (
    <Rows>
      {items.map((e) => (
        <li key={e.id}>
          <Row>
            <Thumb fileId={e.photoFileId} icon={category.get(e.categoryId ?? "")?.icon} />
            <RowText title={<Link to="/assets/$id" params={{ id: e.id }} className={wholeRow}>{e.name}</Link>}>
              {e.dueOn ? `${e.dueOn < today ? "Was due" : "Due back"} ${relativeDate(e.dueOn, today)}` : [e.brand, e.model].filter(Boolean).join(" ") || category.get(e.categoryId ?? "")?.name}
            </RowText>
            <AssetTag className="max-sm:hidden">{e.assetTag}</AssetTag>
            {e.dueOn && <span className={cn("contents", e.dueOn >= today && "max-md:hidden")}><AssetStatusBadge status="out" dueOn={e.dueOn} today={today} /></span>}
            {/* Handing back is the whole point of a loan, so there it's one tap. */}
            {e.dueOn && <Button variant="outline" size="sm" className="max-sm:hidden" onClick={() => openReturn([e], from)}>Return</Button>}
            <RowMenu label={`More for ${e.name}`} actions={actions(e, from)} />
          </Row>
        </li>
      ))}
    </Rows>
  )
}
