import { parseScan } from "@shared/domain"
import { cn } from "cn"
import { CameraOffIcon, FlashlightIcon, KeyboardIcon } from "lucide-react"
import { type FormEvent, useEffect, useRef, useState } from "react"
import { Input } from "@/components/form"
import { Button } from "@/components/ui/button"

type Detect = (video: HTMLVideoElement) => Promise<string | null>
declare class BarcodeDetector {
  constructor(options: { formats: string[] })
  static getSupportedFormats(): Promise<string[]>
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>
}

/** The phone's own detector where there is one (Android, Mac), and a JavaScript one elsewhere (iPhone). */
async function makeDetector(): Promise<Detect> {
  if ("BarcodeDetector" in window && (await BarcodeDetector.getSupportedFormats().catch(() => [] as string[])).includes("qr_code")) {
    const detector = new BarcodeDetector({ formats: ["qr_code"] })
    return async (video) => (await detector.detect(video))[0]?.rawValue ?? null
  }
  const { default: jsQR } = await import("jsqr").catch((error: unknown) => { window.__repair(); throw error })
  const canvas = document.createElement("canvas")
  const context = canvas.getContext("2d", { willReadFrequently: true })!
  return async (video) => {
    // The middle square is what the frame on screen points at; the rest only costs time.
    const side = Math.min(video.videoWidth, video.videoHeight)
    canvas.width = canvas.height = Math.min(side, 640)
    context.drawImage(video, (video.videoWidth - side) / 2, (video.videoHeight - side) / 2, side, side, 0, 0, canvas.width, canvas.height)
    return jsQR(context.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: "dontInvert" })?.data ?? null
  }
}

/** A tiny blip and a buzz, so you can keep your eyes on the shelf. */
export function beep() {
  navigator.vibrate?.(40)
  try {
    const audio = new AudioContext()
    const tone = audio.createOscillator()
    const volume = audio.createGain()
    tone.frequency.value = 1320
    volume.gain.setValueAtTime(0.08, audio.currentTime)
    volume.gain.exponentialRampToValueAtTime(0.0001, audio.currentTime + 0.12)
    tone.connect(volume).connect(audio.destination)
    tone.start()
    tone.stop(audio.currentTime + 0.3)
    tone.onended = () => void audio.close()
  } catch {}
}

export function Scanner({ onCode }: { onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const track = useRef<MediaStreamTrack | null>(null)
  const handler = useRef(onCode)
  handler.current = onCode
  const [problem, setProblem] = useState<string | null>(null)
  const [stranger, setStranger] = useState(false)
  const [caught, setCaught] = useState(false)
  const [torch, setTorch] = useState<boolean | null>(null)
  const [typing, setTyping] = useState(false)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let stopped = false
    let stream: MediaStream | undefined
    let timer: ReturnType<typeof setTimeout> | undefined
    let last = { text: "", at: 0 }
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia) return setProblem("This browser can't use the camera here. Type the code from the label instead.")
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
        if (stopped) return stream.getTracks().forEach((t) => t.stop())
        const el = video.current!
        el.srcObject = stream
        await el.play().catch(() => {})
        track.current = stream.getVideoTracks()[0] ?? null
        if ((track.current?.getCapabilities?.() as { torch?: boolean } | undefined)?.torch) setTorch(false)
        const detect = await makeDetector()
        const tick = async () => {
          if (stopped) return
          if (el.readyState >= 2 && !document.hidden) {
            const text = await detect(el).catch(() => null)
            // Holding the camera still shouldn't scan the same label over and over.
            if (text && !stopped && (text !== last.text || Date.now() - last.at > 2500)) {
              last = { text, at: Date.now() }
              const code = parseScan(text)
              setStranger(!code)
              if (code) { setCaught(true); handler.current(code) }
            }
          }
          timer = setTimeout(tick, 120)
        }
        void tick()
      } catch (error) {
        const name = (error as DOMException).name
        setProblem(name === "NotAllowedError" ? "Keep needs permission to use the camera. Allow it in your browser's settings for this site, then try again." : name === "NotFoundError" ? "This device doesn't have a camera. Type the code from the label instead." : "The camera didn't start. Another app may be using it.")
      }
    }
    setProblem(null)
    void start()
    return () => { stopped = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()) }
  }, [attempt])

  const toggleTorch = () => void track.current?.applyConstraints({ advanced: [{ torch: !torch } as MediaTrackConstraintSet] }).then(() => setTorch(!torch), () => {})

  return (
    <div className="grid gap-3">
      <div className="relative mx-auto aspect-square w-full overflow-hidden short:w-[max(11rem,calc(100dvh-11rem))] rounded-2xl bg-[#101216] text-white">
        <video ref={video} playsInline muted className={cn("size-full object-cover", problem && "hidden")} />
        {problem ? (
          <div className="absolute inset-0 grid place-content-center justify-items-center gap-3 px-8 text-center"><CameraOffIcon className="size-7 stroke-[1.5] opacity-70" /><p role="alert" className="max-w-xs text-sm text-white/85">{problem}</p><Button variant="outline" size="sm" className="border-white/25 bg-white/10 text-white hover:bg-white/20 dark:bg-white/10" onClick={() => setAttempt(attempt + 1)}>Try again</Button></div>
        ) : <>
          {/* The frame is a finder eye with its corners left in: the same shape it's looking for. It closes on a label once it has one. */}
          <svg viewBox="0 0 100 100" aria-hidden className={cn("pointer-events-none absolute inset-0 size-full transition-transform duration-150 ease-out", caught && "scale-75")}><path d="M22 35V27a5 5 0 0 1 5-5h8M65 22h8a5 5 0 0 1 5 5v8M78 65v8a5 5 0 0 1-5 5h-8M35 78h-8a5 5 0 0 1-5-5v-8" fill="none" stroke="#fff" strokeWidth={caught ? 2.4 : 1.4} strokeLinecap="round" /></svg>
          {torch !== null && <button type="button" aria-pressed={torch} aria-label="Torch" onClick={toggleTorch} className={cn("absolute bottom-3 right-3 grid size-11 place-content-center rounded-full bg-black/50", torch && "bg-white text-black")}><FlashlightIcon className="size-5" /></button>}
          {stranger && <p role="status" className="absolute inset-x-6 top-4 rounded-full bg-black/70 px-4 py-2 text-center text-sm">That isn't a Keep label</p>}
        </>}
      </div>
      {typing || problem ? <CodeEntry onCode={(c) => handler.current(c)} /> : <Button variant="ghost" size="sm" className="justify-self-center text-muted-foreground" onClick={() => setTyping(true)}><KeyboardIcon />Type the code instead</Button>}
    </div>
  )
}

export function CodeEntry({ onCode }: { onCode: (code: string) => void }) {
  const [value, setValue] = useState("")
  const [bad, setBad] = useState(false)
  const submit = (e: FormEvent) => {
    e.preventDefault()
    const code = parseScan(value)
    setBad(!code)
    if (code) { setValue(""); onCode(code) }
  }
  return (
    <form onSubmit={submit} className="grid gap-1.5">
      <div className="flex gap-2"><Input autoFocus aria-label="Label code" aria-invalid={bad || undefined} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="Label code, like 7KP-4HT-X9B" value={value} onChange={(e) => { setValue(e.target.value); setBad(false) }} className="font-mono uppercase placeholder:normal-case placeholder:font-sans" /><Button type="submit" variant="outline">Go</Button></div>
      {bad && <p role="alert" className="text-sm text-destructive">Codes have 9 letters and numbers. Check it against the label.</p>}
    </form>
  )
}
