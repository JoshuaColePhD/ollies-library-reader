import type { Metadata, Viewport } from 'next';
import { Atkinson_Hyperlegible, Newsreader } from 'next/font/google';
import { SiteHeader } from '@/components/SiteHeader';
import './globals.css';

const reading = Newsreader({ subsets: ['latin'], style: ['normal', 'italic'], axes: ['opsz'], variable: '--font-reading', display: 'swap' });
const interface_ = Atkinson_Hyperlegible({ subsets: ['latin'], weight: ['400', '700'], variable: '--font-ui', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'Ollie’s Library', template: '%s · Ollie’s Library' },
  description: 'Illustrated, guided readings of classic stories, with a friendly otter to talk them through.',
};
export const viewport: Viewport = { themeColor: '#f4eee0' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" className={`${reading.variable} ${interface_.variable}`}><body><SiteHeader />{children}</body></html>;
}
