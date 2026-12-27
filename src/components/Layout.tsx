import React, { useState } from 'react';
import {
  Activity,
  BookOpen,
  Compass,
  Database,
  FileBarChart2,
  GitMerge,
  GraduationCap,
  LayoutDashboard,
  Megaphone,
  Menu,
  Plus,
  Search,
  Settings,
  Workflow,
  X,
} from 'lucide-react';
import type { NavSection } from '../types';
import { BrandEmblem, PrimaryButton } from './ui/Primitives';

interface NavItem {
  id: NavSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Overview Dashboard', icon: LayoutDashboard },
  { id: 'problems', label: 'Problem Explorer', icon: Search },
  { id: 'checkout', label: 'Checkout Health', icon: Activity },
  { id: 'products', label: 'Product Intelligence', icon: Compass },
  { id: 'solutions', label: 'Solution Mapping', icon: GitMerge },
  { id: 'education', label: 'Education Centre', icon: GraduationCap },
  { id: 'marketing', label: 'Marketing Workspace', icon: Megaphone },
  { id: 'automation', label: 'Automation Centre', icon: Workflow },
  { id: 'knowledge', label: 'Knowledge Base', icon: Database },
  { id: 'reports', label: 'Reports & Analytics', icon: FileBarChart2 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export function Layout({
  active,
  onSelect,
  onNewProblem,
  demoMode,
  children,
}: {
  active: NavSection;
  onSelect: (id: NavSection) => void;
  onNewProblem: () => void;
  demoMode: boolean;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const currentItem = NAV_ITEMS.find((n) => n.id === active) || NAV_ITEMS[0];

  const renderNavContent = () => (
    <div className="flex flex-col h-full bg-[#230152] text-white">
      <div className="px-5 pt-5 pb-4 border-b border-white/10 flex items-center justify-between gap-2">
        <button
          onClick={() => {
            onSelect('overview');
            setMobileOpen(false);
          }}
          className="flex items-center gap-2.5 text-left cursor-pointer"
        >
          <BrandEmblem className="w-7 h-7 shrink-0" />
          <div className="min-w-0">
            <div className="font-display font-semibold text-[15px] leading-tight tracking-tight text-white whitespace-nowrap">
              Cashfree Hub
            </div>
            <div className="text-[11px] text-white/65 leading-tight whitespace-nowrap">
              Merchant Intelligence
            </div>
          </div>
        </button>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 text-white/75 hover:text-white rounded-md"
          aria-label="Close navigation menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto sidebar-scroll py-3 px-3 space-y-0.5" aria-label="Main navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                onSelect(item.id);
                setMobileOpen(false);
              }}
              className={`w-full flex items-center gap-2.5 px-3 py-2 text-[13.5px] rounded-lg transition-colors text-left cursor-pointer ${
                isActive
                  ? 'bg-[#6933D3] text-white font-medium'
                  : 'text-white/78 hover:text-white hover:bg-white/8'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0 opacity-90" />
              <span className="truncate whitespace-nowrap">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="px-4 py-4 border-t border-white/10 text-[11.5px] leading-relaxed text-white/65">
        <div className="font-medium text-white/85 flex items-center gap-1.5">
          <BookOpen className="w-3.5 h-3.5 shrink-0" />
          <span>Independent prototype</span>
        </div>
        <p className="mt-1">
          Uses public Cashfree docs and simulated merchant data. Not an official Cashfree product.
        </p>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[#F7F8FC]">
      {/* Desktop persistent sidebar */}
      <aside className="hidden lg:block lg:w-[252px] lg:fixed lg:inset-y-0 lg:left-0 z-30">
        {renderNavContent()}
      </aside>

      {/* Mobile slide-over sidebar */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#19003B]/60"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-[264px] max-w-[85vw] h-full z-10">
            {renderNavContent()}
          </aside>
        </div>
      )}

      {/* Main viewport */}
      <div className="flex-1 flex flex-col min-w-0 lg:pl-[252px]">
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-[#E5E7F0] px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden p-2 -ml-2 text-[#160B2E] hover:bg-[#F7F8FC] rounded-lg"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="hidden sm:inline text-[#5A5470] whitespace-nowrap shrink-0">
                Workspace
              </span>
              <span className="hidden sm:inline text-[#C5C8D6]" aria-hidden="true">
                /
              </span>
              <h1 className="font-display font-semibold text-[#160B2E] text-[15px] sm:text-base truncate whitespace-nowrap">
                {currentItem.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            {demoMode && (
              <span className="hidden md:inline text-xs font-medium text-[#5A5470] whitespace-nowrap shrink-0">
                Demo data workspace · Simulated records
              </span>
            )}
            <PrimaryButton onClick={onNewProblem}>
              <Plus className="w-4 h-4" />
              <span>Submit Problem</span>
            </PrimaryButton>
          </div>
        </header>

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
