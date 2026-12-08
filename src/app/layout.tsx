import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import './globals.css';
import { site, SITE_URL } from '@/lib/site';
import WhatsAppFloat from '@/components/WhatsAppFloat';
import BrandLoader from '@/components/BrandLoader';
import { getTelegramConfig } from '@/lib/settings';

export const metadata: Metadata = {
  title: { default: site.name, template: `%s · ${site.name}` },
  description: site.description,
  metadataBase: new URL(SITE_URL),
  openGraph: { title: site.name, description: site.description, type: 'website' },
  // Opens full-screen like an app when added to the iPhone home screen
  appleWebApp: { capable: true, title: site.shortName, statusBarStyle: 'black-translucent' },
};

export const viewport: Viewport = { themeColor: '#0B1020' };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const telegram = await getTelegramConfig();
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Apply the saved light/dark choice before the page paints (no flash) */}
        <script
          dangerouslySetInnerHTML={{
            __html: "try{if(localStorage.getItem('dd-theme')==='light'){document.documentElement.classList.add('light');var m=document.querySelector('meta[name=theme-color]');m&&m.setAttribute('content','#F5F6FB')}}catch(e){}",
          }}
        />
        {/* Logo loading screen: show once per visit when the site is first opened */}
        <script dangerouslySetInnerHTML={{ __html: "try{if(sessionStorage.getItem('dd-seen'))document.documentElement.classList.add('dd-seen')}catch(e){}" }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap"
        />
      </head>
      <body className="font-sans">
        <BrandLoader />
        {children}
        <WhatsAppFloat channel={telegram.channel} bot={telegram.bot} />
      </body>
    </html>
  );
}
