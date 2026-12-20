'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const LINKS = [
  { href: '/', label: 'Dashboard' },
  { href: '/content', label: 'AI Content' },
  { href: '/editor', label: 'Video Editor' },
  { href: '/thumbnails', label: 'Thumbnails' },
  { href: '/drafts', label: 'Drafts & Approval' },
  { href: '/automations', label: 'Automations' },
  { href: '/channels', label: 'Channels' },
];

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="sidebar">
      <div className="brand">
        AI Creator Studio
        <small>Phase 2 - human approval first</small>
      </div>
      <nav className="nav">
        {LINKS.map((l) => {
          const active = l.href === '/' ? pathname === '/' : pathname.startsWith(l.href);
          return (
            <Link key={l.href} href={l.href} className={active ? 'active' : undefined}>
              {l.label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
