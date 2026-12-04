import type React from "react"
import type { Metadata, Viewport } from "next"
import "./quiet-chamber.css"

export const metadata: Metadata = {
  title: "ChatSense",
  description: "Local behavioral analytics for WhatsApp chat exports.",
  icons: "/logo.png",
}

// viewport-fit=cover lets the report draw edge to edge; the CSS safe-area
// tokens (and Capacitor's edge-to-edge margins on Android) keep content clear
// of system bars. The two theme colors track the system theme and match the
// native bar colors set in MainActivity.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#F5F3EE" },
    { media: "(prefers-color-scheme: dark)", color: "#151412" },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main-content">
          Skip to main content
        </a>
        <div className="app-root">{children}</div>
      </body>
    </html>
  )
}
