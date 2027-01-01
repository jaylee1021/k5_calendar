import { useCallback, useEffect, useState } from 'react';
import { PTAProvider } from './context/PTAContext';
import { Navbar } from './components/Navbar';
import { CalendarView } from './components/CalendarView';
import { SignUpView } from './components/SignUpView';
import { TournamentView } from './components/TournamentView';
import { FinanceView } from './components/FinanceView';
import { AdminPortal, type AdminTab } from './components/admin/AdminPortal';
import type { NavSection } from './types';

interface RouteState {
  section: NavSection;
  calendarEventId?: string | null;
  signUpEventId: string | null;
  tournamentId?: string | null;
  tournamentMode?: 'list' | 'create' | 'detail' | 'edit';
  adminTab: AdminTab;
  adminFormEventId: string | null;
  adminFormMode?: 'edit' | 'create';
  adminEditEventId?: string | null;
  scrollToSubmissions?: boolean;
}

function parseRouteFromLocation(): RouteState {
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(window.location.search);
  const eventParam = params.get('event');
  const idParam = params.get('id');
  const editParam = params.get('edit');
  const sectionParam = params.get('section');
  const modeParam = params.get('mode');

  if (pathname === '/signups') {
    return {
      section: 'signups',
      signUpEventId: eventParam,
      adminTab: 'events',
      adminFormEventId: null,
      adminEditEventId: null,
    };
  }

  if (pathname === '/tournament/new') {
    return {
      section: 'tournament',
      signUpEventId: null,
      tournamentId: null,
      tournamentMode: 'create',
      adminTab: 'events',
      adminFormEventId: null,
      adminEditEventId: null,
    };
  }

  if (pathname === '/tournament') {
    return {
      section: 'tournament',
      signUpEventId: null,
      tournamentId: idParam,
      tournamentMode: idParam ? (editParam === '1' ? 'edit' : 'detail') : 'list',
      adminTab: 'events',
      adminFormEventId: null,
      adminEditEventId: null,
    };
  }

  if (pathname === '/finance') {
    return {
      section: 'finance',
      signUpEventId: null,
      adminTab: 'events',
      adminFormEventId: null,
      adminEditEventId: null,
    };
  }

  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    const sub = pathname.slice('/admin/'.length);
    const adminTab: AdminTab =
      sub === 'forms' || sub === 'finance' || sub === 'events' || sub === 'team'
        ? sub
        : 'events';
    return {
      section: 'admin',
      signUpEventId: null,
      adminTab,
      adminFormEventId: adminTab === 'forms' ? eventParam : null,
      adminFormMode:
        adminTab === 'forms' && modeParam === 'create' ? 'create' : undefined,
      adminEditEventId: adminTab === 'events' ? editParam : null,
      scrollToSubmissions: adminTab === 'forms' && sectionParam === 'submissions',
    };
  }

  return {
    section: 'calendar',
    calendarEventId: eventParam,
    signUpEventId: null,
    adminTab: 'events',
    adminFormEventId: null,
    adminEditEventId: null,
  };
}

function buildUrlFromRoute(route: RouteState): string {
  if (route.section === 'signups') {
    return route.signUpEventId
      ? `/signups?event=${encodeURIComponent(route.signUpEventId)}`
      : '/signups';
  }
  if (route.section === 'tournament') {
    if (route.tournamentMode === 'create') {
      return '/tournament/new';
    }
    if (route.tournamentId) {
      return route.tournamentMode === 'edit'
        ? `/tournament?id=${encodeURIComponent(route.tournamentId)}&edit=1`
        : `/tournament?id=${encodeURIComponent(route.tournamentId)}`;
    }
    return '/tournament';
  }
  if (route.section === 'finance') {
    return '/finance';
  }
  if (route.section === 'admin') {
    const base = `/admin/${route.adminTab}`;
    if (route.adminTab === 'forms') {
      const qs = new URLSearchParams();
      if (route.adminFormEventId) qs.set('event', route.adminFormEventId);
      if (route.adminFormMode === 'create') qs.set('mode', 'create');
      if (route.scrollToSubmissions) qs.set('section', 'submissions');
      const qStr = qs.toString();
      return qStr ? `${base}?${qStr}` : base;
    }
    if (route.adminTab === 'events' && route.adminEditEventId) {
      return `${base}?edit=${encodeURIComponent(route.adminEditEventId)}`;
    }
    return base;
  }
  return route.calendarEventId
    ? `/?event=${encodeURIComponent(route.calendarEventId)}`
    : '/';
}

function PTAAppShell() {
  const [route, setRoute] = useState<RouteState>(() => parseRouteFromLocation());

  useEffect(() => {
    const handlePopState = () => {
      setRoute(parseRouteFromLocation());
      window.scrollTo({ top: 0, behavior: 'smooth' });
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((next: RouteState) => {
    const nextUrl = buildUrlFromRoute(next);
    const currentUrl = `${window.location.pathname}${window.location.search}`;
    if (nextUrl !== currentUrl) {
      window.history.pushState(null, '', nextUrl);
    }
    setRoute(next);
    if (!next.scrollToSubmissions) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleNavigateSection = (section: NavSection) => {
    navigate({
      section,
      signUpEventId: null,
      tournamentId: null,
      tournamentMode: section === 'tournament' ? 'list' : undefined,
      adminTab: section === 'admin' ? route.adminTab : 'events',
      adminFormEventId: null,
    });
  };

  const handleOpenEventOnCalendar = (eventId: string | null) => {
    navigate({
      section: 'calendar',
      calendarEventId: eventId,
      signUpEventId: null,
      adminTab: 'events',
      adminFormEventId: null,
    });
  };

  const handleOpenSignUpForEvent = (eventId: string) => {
    navigate({
      section: 'signups',
      signUpEventId: eventId,
      adminTab: 'events',
      adminFormEventId: null,
    });
  };

  const handleNavigateTournament = (
    mode: 'list' | 'create' | 'detail' | 'edit',
    tournamentId: string | null = null
  ) => {
    navigate({
      section: 'tournament',
      signUpEventId: null,
      tournamentId,
      tournamentMode: mode,
      adminTab: 'events',
      adminFormEventId: null,
    });
  };

  const handleGoToAdmin = (
    tab: AdminTab,
    formEventId: string | null = null,
    scrollToSubmissions = false,
    editEventId: string | null = null,
    formMode?: 'edit' | 'create'
  ) => {
    navigate({
      section: 'admin',
      signUpEventId: null,
      adminTab: tab,
      adminFormEventId: formEventId,
      adminFormMode: formMode,
      adminEditEventId: editEventId,
      scrollToSubmissions,
    });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F4] text-slate-800">
      <Navbar activeSection={route.section} onNavigate={handleNavigateSection} />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {route.section === 'calendar' && (
          <CalendarView
            initialEventId={route.calendarEventId}
            onClearInitialEvent={() => {
              if (route.calendarEventId) {
                window.history.replaceState(null, '', '/');
                setRoute((prev) => ({ ...prev, calendarEventId: null }));
              }
            }}
            onOpenSignUp={handleOpenSignUpForEvent}
            onGoToAdminEvents={() => handleGoToAdmin('events')}
            onCreateFormInAdmin={(eventId) => handleGoToAdmin('forms', eventId)}
            onEditEventInAdmin={(eventId) =>
              handleGoToAdmin('events', null, false, eventId)
            }
          />
        )}

        {route.section === 'signups' && (
          <SignUpView
            initialEventId={route.signUpEventId}
            onSelectEvent={handleOpenSignUpForEvent}
            onGoToAdminFormBuilder={() =>
              handleGoToAdmin('forms', null, false, null, 'create')
            }
            onEditFormInAdmin={(eventId) => handleGoToAdmin('forms', eventId)}
            onViewSubmissionsInAdmin={(eventId) =>
              handleGoToAdmin('forms', eventId, true)
            }
          />
        )}

        {route.section === 'tournament' && (
          <TournamentView
            mode={route.tournamentMode ?? (route.tournamentId ? 'detail' : 'list')}
            tournamentId={route.tournamentId ?? null}
            onNavigateTournament={handleNavigateTournament}
            onGoToAdminLogin={() => handleGoToAdmin('events')}
          />
        )}

        {route.section === 'finance' && (
          <FinanceView onGoToAdminFinance={() => handleGoToAdmin('finance')} />
        )}

        {route.section === 'admin' && (
          <AdminPortal
            initialTab={route.adminTab}
            initialFormEventId={route.adminFormEventId}
            initialFormMode={route.adminFormMode}
            initialEditEventId={route.adminEditEventId}
            scrollToSubmissions={route.scrollToSubmissions}
            onTabChange={(tab, eventId) => handleGoToAdmin(tab, eventId ?? null)}
            onOpenLiveSignUp={handleOpenSignUpForEvent}
            onViewEventOnCalendar={(eventId) => handleOpenEventOnCalendar(eventId)}
          />
        )}
      </main>

      <footer className="mt-12 border-t border-[#E7E2D8] bg-white/60 py-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <img
              src="/logo.png"
              alt="TCPC K5 logo"
              className="h-6 w-6 rounded-md bg-white object-contain p-0.5 ring-1 ring-[#E7E2D8]"
            />
            <div>
              © {new Date().getFullYear()}{' '}
              <strong className="text-slate-700">TCPC K5</strong>. All rights reserved.
            </div>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => handleNavigateSection('calendar')}
              className="hover:text-brand-700"
            >
              Calendar
            </button>
            <button
              type="button"
              onClick={() => handleNavigateSection('signups')}
              className="hover:text-brand-700"
            >
              Sign-Ups
            </button>
            <button
              type="button"
              onClick={() => handleNavigateSection('tournament')}
              className="hover:text-brand-700"
            >
              Tournament
            </button>
            <button
              type="button"
              onClick={() => handleNavigateSection('finance')}
              className="hover:text-brand-700"
            >
              Finances
            </button>
            <button
              type="button"
              onClick={() => handleGoToAdmin('events')}
              className="hover:text-brand-700"
            >
              Admin
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <PTAProvider>
      <PTAAppShell />
    </PTAProvider>
  );
}
