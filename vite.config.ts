import { createHash } from "node:crypto"
import { fileURLToPath } from "node:url"
import tailwindcss from "@tailwindcss/vite"
import { tanstackRouter } from "@tanstack/router-plugin/vite"
import react from "@vitejs/plugin-react"
import { defineConfig, type Plugin } from "vite"

const r = (p: string) => fileURLToPath(new URL(p, import.meta.url))

/** Hashes the inline boot script into a strict CSP and writes Cloudflare's `_headers` file. */
function securityHeaders(): Plugin {
  return {
    name: "keep:security-headers",
    apply: "build",
    enforce: "post",
    generateBundle(_, bundle) {
      // Only on this throwaway branch: a narrow frame counts as a phone, so the rules for fingers apply in it.
      for (const f of Object.values(bundle)) if (f.type === "asset" && f.fileName.endsWith(".css")) f.source = String(f.source)
        .replace(/\(pointer:\s*coarse\)/g, "(max-width:1023px)").replace(/\(hover:\s*hover\)/g, "(min-width:1024px)").replace(/env\(safe-area-inset-(top|bottom|left|right)\)/g, "var(--sa-$1,0px)")
      const html = bundle["index.html"]
      if (html?.type !== "asset") throw new Error("index.html missing from the bundle")
      const hashes = [...String(html.source).matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
        (m) => `'sha256-${createHash("sha256").update(m[1]!).digest("base64")}'`,
      )
      const csp = [
        "default-src 'self'",
        `script-src 'self' ${hashes.join(" ")}`,
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "font-src 'self'",
        "connect-src 'self'",
        "media-src 'self' blob:",
        "worker-src 'self' blob:",
        "frame-ancestors 'self'",
        "base-uri 'none'",
        "form-action 'self'",
        "object-src 'none'",
      ].join("; ")
      this.emitFile({
        type: "asset",
        fileName: "_headers",
        source: `/*
  Content-Security-Policy: ${csp}
  X-Content-Type-Options: nosniff
  X-Frame-Options: SAMEORIGIN
  X-Robots-Tag: noindex
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: camera=(self), microphone=(), geolocation=()
  Strict-Transport-Security: max-age=31536000; includeSubDomains
/static/*
  Cache-Control: public, max-age=31536000, immutable
`,
      })
    },
  }
}

export default defineConfig({
  plugins: [
    tanstackRouter({ target: "react", autoCodeSplitting: true, routeFileIgnorePrefix: "-" }),
    react(),
    tailwindcss(),
    securityHeaders(),
  ],
  resolve: { alias: { "@": r("./src"), "@shared": r("./shared") } },
  server: { port: 5173, proxy: { "/api": { target: "http://localhost:8787", changeOrigin: false } } },
  // Not `assets`: that is a page in the app, and pages must never be cached like files.
  build: { target: "es2023", assetsDir: "static", assetsInlineLimit: 0, chunkSizeWarningLimit: 650,
    // Otherwise every icon and small component becomes a file of its own, and a first visit fetches dozens.
    rolldownOptions: { output: { chunkFileNames: (chunk) => `static/${chunk.name.split("~")[0]}-[hash].js`, codeSplitting: { groups: [
      { name: "icons", test: /lucide-react/, priority: 2 },
      { name: "shared", test: /\/src\/(components|features|hooks|lib)\/|@radix-ui|@floating-ui|cmdk|\/shared\//, minShareCount: 2, entriesAware: true, entriesAwareMergeThreshold: 25_000 },
    ] } } },
  },
})
