import Link from 'next/link';
import { Ollie } from './Ollie';

export function SiteHeader() {
  return <header className="site-header">
    <a className="skip-link" href="#main">Skip to content</a>
    <Link href="/" className="wordmark"><Ollie size={30} /><span>Ollie’s Library</span></Link>
  </header>;
}
