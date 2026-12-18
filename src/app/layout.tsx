import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import { JsonLd } from '@/components/ui/JsonLd'
import { websiteJsonLd } from '@/modules/catalog/structured-data'
import { fontVariables } from '@/shared/fonts'
import { SITE_DESCRIPTION, SITE_NAME, SITE_URL } from '@/shared/site'
import { Providers } from './providers'
import './globals.css'

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_NAME,
    template: `%s - ${SITE_NAME}`,
  },
  description: SITE_DESCRIPTION,
  applicationName: SITE_NAME,
  openGraph: {
    type: 'website',
    siteName: SITE_NAME,
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
    url: '/',
  },
  twitter: {
    card: 'summary',
    title: SITE_NAME,
    description: SITE_DESCRIPTION,
  },
  icons: { icon: '/favicon.svg' },
  other: { google: 'notranslate' },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="id"
      className={`${fontVariables} h-full antialiased notranslate`}
      translate="no"
      suppressHydrationWarning
    >
      <body className="min-h-full select-none">
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{var v=localStorage.getItem('nimeplay:has-progress');if(v==='0'||v==='1')document.documentElement.dataset.hasProgress=v}catch{}",
          }}
        />
        <JsonLd data={websiteJsonLd()} />
        <Providers>
          <main>{children}</main>
        </Providers>
        <script
          dangerouslySetInnerHTML={{
            __html:
              "(()=>{try{var el=document.querySelector('[data-genre-scroll]');if(!el)return;var active=el.querySelector('[data-active=\"true\"]');if(!active)return;var r=el.getBoundingClientRect(),a=active.getBoundingClientRect();var left=el.scrollLeft+(a.left-r.left)-(el.clientWidth-a.width)/2;el.scrollLeft=Math.max(0,Math.min(el.scrollWidth-el.clientWidth,left));if(el.scrollLeft>1){var s=el.parentElement.querySelector('[data-genre-left-shadow]');if(s){s.classList.remove('opacity-0');s.classList.add('opacity-100')}}}catch{}})()",
          }}
        />
      </body>
    </html>
  )
}
