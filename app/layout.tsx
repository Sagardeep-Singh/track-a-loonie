import type { Metadata } from 'next';
import { Radio_Canada, Sansita } from 'next/font/google';
import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { ThemeInit } from '@/components/settings/theme-init';
import { ServiceWorkerRegister } from '@/components/pwa/service-worker-register';
import { MotionProvider } from '@/components/motion/motion-provider';
import { APPEARANCES, APPEARANCE_KEY } from '@/lib/preferences';
import './globals.css';

// Runs synchronously during HTML parsing, before first paint, so a saved
// appearance applies immediately instead of flashing the server default
// (system) first. See ThemeInit for the same logic re-applied
// reactively after hydration (and to survive React Strict Mode's dev
// remount, which clears attributes the script set).
const themeInitScript = `(function(){try{
var theme=localStorage.getItem(${JSON.stringify(APPEARANCE_KEY)});
if(theme&&theme!=='system'&&${JSON.stringify(APPEARANCES)}.indexOf(theme)>-1)document.documentElement.setAttribute('data-theme',theme);
}catch(e){}})()`;

const sansita = Sansita({
  variable: '--font-sansita',
  subsets: ['latin'],
  weight: '800',
});

const radioCanada = Radio_Canada({
  variable: '--font-radio-canada',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'Track a Loonie',
  description: 'A small, honest budget tracker.',
};

const RootLayout = ({ children }: { children: React.ReactNode }): React.ReactElement => (
  <html
    lang="en"
    suppressHydrationWarning
    className={`${sansita.variable} ${radioCanada.variable} h-full`}
  >
    <head>
      <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
    </head>
    <body className="flex min-h-full flex-col antialiased">
      <ThemeInit />
      <ServiceWorkerRegister />
      <MotionProvider>{children}</MotionProvider>
      <Analytics />
      <SpeedInsights />
    </body>
  </html>
);

export default RootLayout;
