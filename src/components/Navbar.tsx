import {
  Calendar,
  ClipboardCheck,
  DollarSign,
  ShieldCheck,
  Trophy,
} from 'lucide-react';
import { usePTA } from '../context/PTAContext';
import type { NavSection } from '../types';
import { isSignUpFormOpen } from '../utils/format';

interface NavbarProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
}

export function Navbar({ activeSection, onNavigate }: NavbarProps) {
  const { signUpForms, events, tournaments, currentSchoolYear } = usePTA();
  const openFormsCount = signUpForms.filter((f) => isSignUpFormOpen(f)).length;

  const navItems: {
    id: NavSection;
    label: string;
    icon: typeof Calendar;
    badge?: number;
  }[] = [
    { id: 'calendar', label: 'Event Calendar', icon: Calendar, badge: events.length },
    { id: 'signups', label: 'Event Sign-Up', icon: ClipboardCheck, badge: openFormsCount },
    {
      id: 'tournament',
      label: 'Tournament',
      icon: Trophy,
      badge: tournaments.length > 0 ? tournaments.length : undefined,
    },
    { id: 'finance', label: 'Finances', icon: DollarSign },
    { id: 'admin', label: 'Admin Portal', icon: ShieldCheck },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-[#E7E2D8] bg-[#FAF8F4]/95 backdrop-blur-md">
      <div className="h-1 w-full bg-gradient-to-r from-brand-700 via-gold-400 to-coral-500" />
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
        {/* Brand */}
        <button
          type="button"
          onClick={() => onNavigate('calendar')}
          className="flex items-center gap-3 text-left transition hover:opacity-90"
        >
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white p-1 shadow-xs ring-1 ring-[#E7E2D8]">
            <img
              src="/logo.png"
              alt="TCPC K5 logo"
              className="h-full w-full object-contain"
            />
          </div>
          <div>
            <div className="font-display text-lg font-bold leading-tight text-brand-900">
              TCPC K5
            </div>
            <div className="text-xs font-medium text-slate-500">
              Family Hub · {currentSchoolYear.label}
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
                      ? 'bg-brand-900 text-gold-300 shadow-sm'
                      : 'bg-brand-700 text-white shadow-sm'
                    : 'text-slate-600 hover:bg-brand-50 hover:text-brand-800'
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
                      ? 'bg-brand-900 text-gold-300'
                      : 'bg-brand-700 text-white'
                    : 'text-slate-600 hover:bg-brand-50'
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

