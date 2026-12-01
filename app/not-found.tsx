import Link from 'next/link';
export default function NotFound() {
  return <main id="main" className="home"><div className="notice"><h1>That page isn’t on the shelf</h1><p>The link may be old, or the address may have a typo.</p><Link className="button" href="/">Back to the library</Link></div></main>;
}
