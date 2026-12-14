import { useEffect, useState } from 'react';
import {
  CalendarPlus,
  ClipboardList,
  DollarSign,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { usePTA } from '../../context/PTAContext';
import { AdminEventsTab } from './AdminEventsTab';
import { AdminFinanceTab } from './AdminFinanceTab';
import { AdminFormBuilderTab } from './AdminFormBuilderTab';

export type AdminTab = 'events' | 'forms' | 'finance';

interface AdminPortalProps {
  initialTab?: AdminTab;
  initialFormEventId?: string | null;
}

export function AdminPortal({
  initialTab = 'events',
  initialFormEventId = null,
}: AdminPortalProps) {
  const { events, signUpForms, submissions, transactions, resetDemoData } = usePTA();
  const [activeTab, setActiveTab] = useState<AdminTab>(initialTab);
  const [formTargetEventId, setFormTargetEventId] = useState<string | null>(
    initialFormEventId
  );

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (initialFormEventId) {
      setFormTargetEventId(initialFormEventId);
    }
  }, [initialFormEventId]);

  const handleOpenFormBuilderForEvent = (eventId: string) => {
    setFormTargetEventId(eventId);
    setActiveTab('forms');
  };

  const handleReset = () => {
    if (
      window.confirm(
        'Reset all events, sign-up forms, submissions, and finances back to the original K–5 PTA demo data?'
      )
    ) {
      resetDemoData();
    }
  };

  const tabs: { id: AdminTab; label: string; icon: typeof CalendarPlus; count: number }[] = [
    { id: 'events', label: 'Manage Calendar Events', icon: CalendarPlus, count: events.length },
    { id: 'forms', label: 'Sign-Up Form Builder', icon: ClipboardList, count: signUpForms.length },
    { id: 'finance', label: 'Manage Finances', icon: DollarSign, count: transactions.length },
  ];

  return (
    <div className="space-y-6">
      {/* Admin Header */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-6 text-white shadow-sm">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-400/20 px-3 py-1 text-xs font-bold text-amber-300">
              <ShieldCheck className="h-3.5 w-3.5" />
              PTA Board Admin Workspace
            </span>
            <h1 className="mt-2 font-display text-3xl font-bold text-white">
              Admin Portal
            </h1>
            <p className="mt-1 text-sm text-slate-300">
              Add events to the K–5 calendar, build custom sign-up forms for any event, and manage PTA finances.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-xl bg-white/10 px-4 py-2 text-center">
              <div className="text-lg font-bold text-white">{submissions.length}</div>
              <div className="text-[11px] text-slate-300">Total Sign-Ups</div>
            </div>
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-3.5 py-2 text-xs font-semibold text-slate-200 transition hover:bg-white/15"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Demo Data
            </button>
          </div>
        </div>

        {/* Admin Sub-Navigation */}
        <div className="mt-6 flex flex-wrap gap-2">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                  isActive
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'bg-white/10 text-slate-200 hover:bg-white/15'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
                <span
                  className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                    isActive ? 'bg-white/20 text-white' : 'bg-white/10 text-slate-300'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'events' && (
        <AdminEventsTab onOpenFormBuilderForEvent={handleOpenFormBuilderForEvent} />
      )}
      {activeTab === 'forms' && (
        <AdminFormBuilderTab preselectedEventId={formTargetEventId} />
      )}
      {activeTab === 'finance' && <AdminFinanceTab />}
    </div>
  );
}
