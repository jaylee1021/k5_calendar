import { useState } from 'react';
import { PTAProvider, usePTA } from './context/PTAContext';
import { Navbar } from './components/Navbar';
import { CalendarView } from './components/CalendarView';
import { SignUpView } from './components/SignUpView';
import { FinanceView } from './components/FinanceView';
import { AdminPortal, type AdminTab } from './components/admin/AdminPortal';
import type { NavSection } from './types';

function PTAAppShell() {
  const { backendMode } = usePTA();
  const [activeSection, setActiveSection] = useState<NavSection>('calendar');
  const [signUpTargetEventId, setSignUpTargetEventId] = useState<string | null>(null);
  const [adminInitialTab, setAdminInitialTab] = useState<AdminTab>('events');
  const [adminFormEventId, setAdminFormEventId] = useState<string | null>(null);

  const handleOpenSignUpForEvent = (eventId: string) => {
    setSignUpTargetEventId(eventId);
    setActiveSection('signups');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGoToAdmin = (tab: AdminTab, formEventId: string | null = null) => {
    setAdminInitialTab(tab);
    setAdminFormEventId(formEventId);
    setActiveSection('admin');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F4] text-slate-800">
      <Navbar
        activeSection={activeSection}
        onNavigate={(section) => {
          setActiveSection(section);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
        {activeSection === 'calendar' && (
          <CalendarView
            onOpenSignUp={handleOpenSignUpForEvent}
            onGoToAdminEvents={() => handleGoToAdmin('events')}
            onCreateFormInAdmin={(eventId) => handleGoToAdmin('forms', eventId)}
          />
        )}

        {activeSection === 'signups' && (
          <SignUpView
            initialEventId={signUpTargetEventId}
            onGoToAdminFormBuilder={() => handleGoToAdmin('forms')}
          />
        )}

        {activeSection === 'finance' && (
          <FinanceView onGoToAdminFinance={() => handleGoToAdmin('finance')} />
        )}

        {activeSection === 'admin' && (
          <AdminPortal
            initialTab={adminInitialTab}
            initialFormEventId={adminFormEventId}
          />
        )}
      </main>

      <footer className="mt-12 border-t border-[#E7E2D8] bg-white/60 py-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2">
            <img
              src="/logo.png"
              alt="TCPC K5 PTA logo"
              className="h-6 w-6 rounded-md bg-white object-contain p-0.5 ring-1 ring-[#E7E2D8]"
            />
            <div>
              <strong className="text-slate-700">TCPC K5 PTA</strong> ·{' '}
              {backendMode === 'api'
                ? 'Synced live with Cloudflare D1.'
                : 'Running in local browser storage mode.'}
            </div>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveSection('calendar')}
              className="hover:text-brand-700"
            >
              Calendar
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('signups')}
              className="hover:text-brand-700"
            >
              Sign-Ups
            </button>
            <button
              type="button"
              onClick={() => setActiveSection('finance')}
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

