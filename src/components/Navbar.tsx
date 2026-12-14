import {
  Calendar,
  ClipboardCheck,
  DollarSign,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { usePTA } from '../context/PTAContext';
import type { NavSection } from '../types';

interface NavbarProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
}

export function Navbar({ activeSection, onNavigate }: NavbarProps) {
  const { signUpForms, events } = usePTA();
  const openFormsCount = signUpForms.filter((f) => f.isOpen).length;

  const navItems: {
    id: NavSection;
    label: string;
    icon: typeof Calendar;
    badge?: number;
  }[] = [
    { id: 'calendar', label: 'Event Calendar', icon: Calendar, badge: events.length },
    { id: 'signups', label: 'Event Sign-Up', icon: ClipboardCheck, badge: openFormsCount },
    { id: 'finance', label: 'Finances', icon: DollarSign },
    { id: 'admin', label: 'Admin Portal', icon: ShieldCheck },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-[#E7E2D8] bg-[#FAF8F4]/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onNavigate('calendar')}
          className="flex items-center gap-3 text-left transition hover:opacity-90"
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-700 text-amber-300 shadow-sm">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="font-display text-lg font-bold leading-tight text-slate-900">
              Oakridge K–5 PTA
            </div>
            <div className="text-xs font-medium text-slate-500">
              Family Hub · 2026–2027
            </div>
          </div>
        </button>

        {/* Desktop Nav */}
        <nav className="hidden items-center gap-1 md:flex" aria-label="Primary navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition-all ${
                  isActive
                    ? item.id === 'admin'
                      ? 'bg-slate-900 text-white shadow-sm'
                      : 'bg-teal-700 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-[#EFEAE0] hover:text-slate-900'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{item.label}</span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[11px] font-bold leading-none ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-[#E7E2D8] text-slate-700'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Mobile Nav */}
        <nav className="flex items-center gap-1 md:hidden" aria-label="Mobile navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                title={item.label}
                className={`flex items-center gap-1.5 rounded-lg p-2 text-xs font-semibold transition ${
                  isActive
                    ? item.id === 'admin'
                      ? 'bg-slate-900 text-white'
                      : 'bg-teal-700 text-white'
                    : 'text-slate-600 hover:bg-[#EFEAE0]'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span className="hidden sm:inline">{item.label.split(' ')[0]}</span>
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
