import type { Metadata, Viewport } from 'next'
import { Providers } from './providers'
import './globals.css'

export const metadata: Metadata = {
  title: {
    default: 'Nimeplay',
    template: '%s - Nimeplay',
  },
  description: 'Minimal anime streaming',
  icons: { icon: '/favicon.svg' },
  other: { google: 'notranslate' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="id" className="h-full antialiased notranslate" translate="no" suppressHydrationWarning>
      <body className="min-h-full">
        <Providers>
          <main>{children}</main>
        </Providers>
      </body>
    </html>
  )
}
