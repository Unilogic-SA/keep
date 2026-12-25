import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { Page } from "@/components/page"
import { beep, Scanner } from "@/features/scanner"

export const Route = createFileRoute("/_app/scan")({ component: ScanPage })

function ScanPage() {
  const navigate = useNavigate()
  return (
    <Page title="Scan a label" className="max-w-md">
      <Scanner onCode={(code) => { beep(); void navigate({ to: "/s/$code", params: { code } }) }} />
      <p className="mt-4 text-center text-[13px] text-muted-foreground">Point at the QR code on any item. Your phone's own camera app works too.</p>
    </Page>
  )
}
