'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  GitBranch,
  Ticket,
  Workflow,
  Bot,
  Settings,
  Zap,
} from 'lucide-react';
import { clsx } from 'clsx';

const navItems = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/pipelines', label: 'Pipelines', icon: GitBranch },
  { href: '/tickets', label: 'Tickets', icon: Ticket },
  { href: '/workflow', label: 'Workflow', icon: Workflow },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <nav className="w-56 flex-shrink-0 bg-[#0d1117] border-r border-white/[0.08] flex flex-col">
      {/* Logo */}
      <div className="px-4 py-5 border-b border-white/[0.08]">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center flex-shrink-0">
            <Zap className="w-4 h-4 text-white" />
          </div>
          <div>
            <div className="text-sm font-semibold text-white leading-none">Agentic</div>
            <div className="text-[10px] text-gray-500 mt-0.5">Dev Kit</div>
          </div>
        </div>
      </div>

      {/* Navigation */}
      <div className="flex-1 px-2 py-3 space-y-0.5">
        <div className="px-2 mb-2">
          <span className="text-[10px] text-gray-600 uppercase tracking-widest font-medium">Menu</span>
        </div>
        {navItems.map(({ href, label, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={clsx(
                'flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors',
                active
                  ? 'bg-white/10 text-white'
                  : 'text-gray-400 hover:text-gray-200 hover:bg-white/5'
              )}
            >
              <Icon className={clsx('w-4 h-4 flex-shrink-0', active ? 'text-violet-400' : '')} />
              {label}
            </Link>
          );
        })}
      </div>

      {/* Bottom section */}
      <div className="px-2 pb-3 border-t border-white/[0.08] pt-3">
        <div className="flex items-center gap-2.5 px-3 py-2 text-xs text-gray-600">
          <Bot className="w-4 h-4" />
          <span>AI-powered workflow</span>
        </div>
      </div>
    </nav>
  );
}
