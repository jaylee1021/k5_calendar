import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Crown,
  Link2,
  ListPlus,
  Lock,
  Maximize2,
  Minimize2,
  Pencil,
  Plus,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { usePTA } from '../context/PTAContext';
import type { Tournament, TournamentMatch, TournamentTeam } from '../types';
import {
  generateBracketMatches,
  getBracketSize,
  getRoundLabel,
  getRoundSubtitle,
  getTournamentChampionId,
  groupMatchesByRound,
  MAX_TOURNAMENT_TEAMS,
  selectMatchWinner,
  shuffleTeams,
} from '../utils/bracket';
import { formatDateShort, generateId } from '../utils/format';

interface TournamentViewProps {
  initialTournamentId?: string | null;
  onSelectTournament?: (tournamentId: string | null) => void;
  onGoToAdminLogin: () => void;
}

export function TournamentView({
  initialTournamentId,
  onSelectTournament,
  onGoToAdminLogin,
}: TournamentViewProps) {
  const {
    tournaments,
    events,
    isAdminAuthenticated,
    refreshTournaments,
    createTournament,
    updateTournament,
    deleteTournament,
  } = usePTA();

  const [selectedId, setSelectedId] = useState<string>(() => {
    if (initialTournamentId && tournaments.some((t) => t.id === initialTournamentId)) {
      return initialTournamentId;
    }
    return tournaments[0]?.id ?? '';
  });

  // Sync when URL param or tournament list updates
  useEffect(() => {
    if (initialTournamentId && tournaments.some((t) => t.id === initialTournamentId)) {
      setSelectedId(initialTournamentId);
      return;
    }
    if (tournaments.length > 0 && !tournaments.some((t) => t.id === selectedId)) {
      setSelectedId(tournaments[0].id);
    } else if (tournaments.length === 0) {
      setSelectedId('');
    }
  }, [initialTournamentId, tournaments, selectedId]);

  const activeTournament: Tournament | null = useMemo(
    () => tournaments.find((t) => t.id === selectedId) ?? tournaments[0] ?? null,
    [tournaments, selectedId]
  );

  // Local optimistic match state so clicks feel instant while D1 saves
  const [optimisticMatches, setOptimisticMatches] = useState<TournamentMatch[] | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [isPresenterMode, setIsPresenterMode] = useState(false);

  // Admin editor drawer / create modal state
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const [showTeamEditor, setShowTeamEditor] = useState(false);

  // Draft state for creating or editing a tournament's title/event/teams
  const [draftTitle, setDraftTitle] = useState('');
  const [draftEventId, setDraftEventId] = useState('');
  const [draftTeams, setDraftTeams] = useState<TournamentTeam[]>([]);
  const [newTeamName, setNewTeamName] = useState('');
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkPasteText, setBulkPasteText] = useState('');
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [editingTeamName, setEditingTeamName] = useState('');
  const [isSubmittingDraft, setIsSubmittingDraft] = useState(false);

  const newTeamInputRef = useRef<HTMLInputElement | null>(null);

  // Clear optimistic matches when switching tournaments
  useEffect(() => {
    setOptimisticMatches(null);
    setSaveStatus('idle');
    setErrorMsg(null);
  }, [activeTournament?.id]);

  // Optional 15-second live auto-refresh (great for projector/TV screens!)
  useEffect(() => {
    if (!autoRefresh) return;
    const timer = window.setInterval(() => {
      void refreshTournaments();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, refreshTournaments]);

  // Find a likely default event (e.g., K5 윷놀이 대회 & 떡국) when creating a new tournament
  const suggestedYutEvent = useMemo(() => {
    return (
      events.find((e) => e.title.includes('윷놀이') || e.title.toLowerCase().includes('tournament')) ??
      null
    );
  }, [events]);

  const openCreatePanel = () => {
    setIsCreatingNew(true);
    setShowTeamEditor(true);
    setDraftTitle(suggestedYutEvent ? suggestedYutEvent.title : 'K5 윷놀이 대회');
    setDraftEventId(suggestedYutEvent?.id ?? '');
    setDraftTeams([]);
    setNewTeamName('');
    setBulkPasteText('');
    setShowBulkPaste(false);
    setErrorMsg(null);
    setTimeout(() => newTeamInputRef.current?.focus(), 60);
  };

  const openEditTeamsPanel = () => {
    if (!activeTournament) return;
    setIsCreatingNew(false);
    setShowTeamEditor((prev) => {
      const next = !prev;
      if (next) {
        setDraftTitle(activeTournament.title);
        setDraftEventId(activeTournament.eventId ?? '');
        setDraftTeams(activeTournament.teams.map((t) => ({ ...t })));
        setNewTeamName('');
        setBulkPasteText('');
        setShowBulkPaste(false);
        setErrorMsg(null);
      }
      return next;
    });
  };

  const handleSelectTournamentId = (id: string) => {
    setSelectedId(id);
    setShowTeamEditor(false);
    setIsCreatingNew(false);
    onSelectTournament?.(id);
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshTournaments();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleCopyLink = async () => {
    if (!activeTournament) return;
    const shareUrl = `${window.location.origin}/tournament?id=${encodeURIComponent(
      activeTournament.id
    )}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      window.prompt('Copy tournament link:', shareUrl);
    }
  };

  // --- Draft Team Management ---
  const handleAddSingleTeam = () => {
    const clean = newTeamName.trim();
    if (!clean) return;
    if (draftTeams.length >= MAX_TOURNAMENT_TEAMS) {
      setErrorMsg(`Maximum of ${MAX_TOURNAMENT_TEAMS} teams per tournament.`);
      return;
    }
    setDraftTeams((prev) => [
      ...prev,
      { id: generateId('team'), name: clean, seed: prev.length + 1 },
    ]);
    setNewTeamName('');
    setErrorMsg(null);
    newTeamInputRef.current?.focus();
  };

  const handleBulkAddTeams = () => {
    const lines = bulkPasteText
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*\d+[.)\-\s]+/, '').trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const remaining = MAX_TOURNAMENT_TEAMS - draftTeams.length;
    const toAdd = lines.slice(0, remaining);
    setDraftTeams((prev) => [
      ...prev,
      ...toAdd.map((name, idx) => ({
        id: generateId('team'),
        name,
        seed: prev.length + idx + 1,
      })),
    ]);
    setBulkPasteText('');
    setShowBulkPaste(false);
    setErrorMsg(
      lines.length > remaining
        ? `Added ${toAdd.length} teams (limit is ${MAX_TOURNAMENT_TEAMS} teams).`
        : null
    );
  };

  const handleRemoveDraftTeam = (teamId: string) => {
    setDraftTeams((prev) =>
      prev.filter((t) => t.id !== teamId).map((t, idx) => ({ ...t, seed: idx + 1 }))
    );
  };

  const handleMoveDraftTeam = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= draftTeams.length) return;
    setDraftTeams((prev) => {
      const copy = [...prev];
      [copy[index], copy[targetIdx]] = [copy[targetIdx], copy[index]];
      return copy.map((t, idx) => ({ ...t, seed: idx + 1 }));
    });
  };

  const handleShuffleDraftTeams = () => {
    setDraftTeams((prev) => shuffleTeams(prev));
  };

  const handleStartRenameTeam = (team: TournamentTeam) => {
    setEditingTeamId(team.id);
    setEditingTeamName(team.name);
  };

  const handleCommitRenameTeam = () => {
    if (!editingTeamId) return;
    const clean = editingTeamName.trim();
    if (clean) {
      setDraftTeams((prev) =>
        prev.map((t) => (t.id === editingTeamId ? { ...t, name: clean } : t))
      );
    }
    setEditingTeamId(null);
    setEditingTeamName('');
  };

  const handleSaveDraftAndGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = draftTitle.trim();
    if (!cleanTitle) {
      setErrorMsg('Please enter a tournament title.');
      return;
    }
    if (draftTeams.length < 2) {
      setErrorMsg('Please add at least 2 teams to generate a bracket.');
      return;
    }

    // Warn if regenerating an existing bracket that already has recorded winners
    if (!isCreatingNew && activeTournament) {
      const hasRecordedWinners = activeTournament.matches.some(
        (m) => !m.isBye && Boolean(m.winnerId)
      );
      const teamSetChanged =
        draftTeams.length !== activeTournament.teams.length ||
        draftTeams.some(
          (t, idx) =>
            activeTournament.teams[idx]?.id !== t.id ||
            activeTournament.teams[idx]?.seed !== t.seed
        );

      // If only title / event / team names changed (same team IDs & seed order), keep existing match results!
      if (!teamSetChanged) {
        setIsSubmittingDraft(true);
        setErrorMsg(null);
        try {
          await updateTournament(activeTournament.id, {
            title: cleanTitle,
            eventId: draftEventId || null,
            teams: draftTeams,
          });
          setShowTeamEditor(false);
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Failed to save tournament.');
        } finally {
          setIsSubmittingDraft(false);
        }
        return;
      }

      if (
        hasRecordedWinners &&
        !window.confirm(
          'Rebuilding the bracket with the updated team list/seeding will reset existing match winners. Continue?'
        )
      ) {
        return;
      }
    }

    const generatedMatches = generateBracketMatches(draftTeams);
    setIsSubmittingDraft(true);
    setErrorMsg(null);

    try {
      if (isCreatingNew || !activeTournament) {
        const created = await createTournament({
          title: cleanTitle,
          eventId: draftEventId || undefined,
          teams: draftTeams,
          matches: generatedMatches,
        });
        setSelectedId(created.id);
        onSelectTournament?.(created.id);
        setIsCreatingNew(false);
        setShowTeamEditor(false);
      } else {
        await updateTournament(activeTournament.id, {
          title: cleanTitle,
          eventId: draftEventId || null,
          teams: draftTeams,
          matches: generatedMatches,
        });
        setOptimisticMatches(null);
        setShowTeamEditor(false);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save tournament.');
    } finally {
      setIsSubmittingDraft(false);
    }
  };

  const handleResetBracket = async () => {
    if (!activeTournament) return;
    if (
      !window.confirm(
        `Reset all match results for "${activeTournament.title}"? Teams and seeding will be kept.`
      )
    ) {
      return;
    }
    const freshMatches = generateBracketMatches(activeTournament.teams);
    setOptimisticMatches(freshMatches);
    setSaveStatus('saving');
    try {
      await updateTournament(activeTournament.id, { matches: freshMatches });
      setOptimisticMatches(null);
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus('idle'), 2000);
    } catch (err) {
      setOptimisticMatches(null);
      setSaveStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'Failed to reset bracket.');
    }
  };

  const handleDeleteTournament = async () => {
    if (!activeTournament) return;
    if (
      !window.confirm(
        `Delete tournament "${activeTournament.title}"? This cannot be undone.`
      )
    ) {
      return;
    }
    try {
      await deleteTournament(activeTournament.id);
      setShowTeamEditor(false);
      setIsCreatingNew(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to delete tournament.');
    }
  };

  // --- Interactive Click-to-Advance Match Winner ---
  const displayedMatches = optimisticMatches ?? activeTournament?.matches ?? [];

  const handlePickWinner = async (matchId: string, chosenTeamId: string) => {
    if (!isAdminAuthenticated || !activeTournament) return;
    const nextMatches = selectMatchWinner(displayedMatches, matchId, chosenTeamId);
    setOptimisticMatches(nextMatches);
    setSaveStatus('saving');
    setErrorMsg(null);
    try {
      await updateTournament(activeTournament.id, { matches: nextMatches });
      setOptimisticMatches(null);
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus('idle'), 1800);
    } catch (err) {
      setOptimisticMatches(null);
      setSaveStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save match result.');
    }
  };

  const teamMap = useMemo(() => {
    const map = new Map<string, TournamentTeam>();
    for (const t of activeTournament?.teams ?? []) {
      map.set(t.id, t);
    }
    return map;
  }, [activeTournament?.teams]);

  const rounds = useMemo(() => groupMatchesByRound(displayedMatches), [displayedMatches]);
  const totalRounds = rounds.length;
  const championId = useMemo(
    () => getTournamentChampionId(displayedMatches),
    [displayedMatches]
  );
  const championTeam = championId ? teamMap.get(championId) ?? null : null;

  const linkedEvent = useMemo(() => {
    if (!activeTournament?.eventId) return null;
    return events.find((e) => e.id === activeTournament.eventId) ?? null;
  }, [activeTournament?.eventId, events]);

  const draftBracketPreview = useMemo(() => {
    if (draftTeams.length < 2) return null;
    const size = getBracketSize(draftTeams.length);
    const byes = size - draftTeams.length;
    const firstRoundLabel = getRoundLabel(0, Math.log2(size));
    return { size, byes, firstRoundLabel };
  }, [draftTeams.length]);

  const firstRoundMatchCount = rounds[0]?.length ?? 0;
  // Base vertical height scales cleanly with match count so connector lines stay crisp
  const bracketMinHeightPx = Math.max(240, firstRoundMatchCount * 108);

  return (
    <div
      className={
        isPresenterMode
          ? 'fixed inset-0 z-50 overflow-auto bg-[#FAF8F4] p-4 sm:p-6'
          : 'space-y-5'
      }
    >
      {/* Top Header & Controls */}
      <div className="rounded-2xl border border-[#E7E2D8] bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-100 to-gold-200 text-amber-800 ring-1 ring-amber-300/60">
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-bold text-brand-900">
                  {activeTournament ? activeTournament.title : 'K5 Tournament Bracket'}
                </h1>
                {activeTournament && (
                  <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-800">
                    {activeTournament.teams.length} Teams · Round of{' '}
                    {getBracketSize(activeTournament.teams.length)}
                  </span>
                )}
                {saveStatus === 'saving' && (
                  <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                    Saving...
                  </span>
                )}
                {saveStatus === 'saved' && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                    <Check className="h-3 w-3" />
                    Saved Live
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                {linkedEvent
                  ? `Linked Event: ${formatDateShort(linkedEvent.date)} — ${linkedEvent.title}`
                  : isAdminAuthenticated
                  ? 'Add teams to auto-build the bracket, then click any winning team to advance them to the next round.'
                  : 'Follow the live tournament bracket! Refresh anytime for the latest results.'}
              </p>
            </div>
          </div>

          {/* Right Toolbar */}
          <div className="flex flex-wrap items-center gap-2">
            {tournaments.length > 1 && (
              <select
                value={activeTournament?.id ?? ''}
                onChange={(e) => handleSelectTournamentId(e.target.value)}
                aria-label="Select tournament"
                className="rounded-xl border border-[#D6CFC2] bg-[#FAF8F4] px-3 py-1.5 text-xs font-bold text-slate-800 outline-none focus:border-brand-600"
              >
                {tournaments.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.title} ({t.teams.length} teams)
                  </option>
                ))}
              </select>
            )}

            {activeTournament && (
              <>
                <button
                  type="button"
                  onClick={() => void handleRefresh()}
                  disabled={isRefreshing}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6CFC2] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-[#FAF8F4] disabled:opacity-60"
                  title="Refresh live bracket results"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                  Refresh
                </button>

                <label
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                    autoRefresh
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                      : 'border-[#D6CFC2] bg-white text-slate-600 hover:bg-[#FAF8F4]'
                  }`}
                  title="Automatically refresh every 15 seconds (great for TVs & projectors)"
                >
                  <input
                    type="checkbox"
                    checked={autoRefresh}
                    onChange={(e) => setAutoRefresh(e.target.checked)}
                    className="h-3.5 w-3.5 accent-emerald-600"
                  />
                  Live (15s)
                </label>

                <button
                  type="button"
                  onClick={() => void handleCopyLink()}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6CFC2] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-[#FAF8F4]"
                >
                  {copiedLink ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-600" />
                      Copied!
                    </>
                  ) : (
                    <>
                      <Link2 className="h-3.5 w-3.5" />
                      Share
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setIsPresenterMode((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6CFC2] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-[#FAF8F4]"
                  title={isPresenterMode ? 'Exit fullscreen view' : 'Fullscreen projector view'}
                >
                  {isPresenterMode ? (
                    <>
                      <Minimize2 className="h-3.5 w-3.5" />
                      Exit Fullscreen
                    </>
                  ) : (
                    <>
                      <Maximize2 className="h-3.5 w-3.5" />
                      Fullscreen
                    </>
                  )}
                </button>
              </>
            )}

            {isAdminAuthenticated ? (
              <>
                {activeTournament && (
                  <button
                    type="button"
                    onClick={openEditTeamsPanel}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      showTeamEditor && !isCreatingNew
                        ? 'border-brand-700 bg-brand-700 text-white'
                        : 'border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100'
                    }`}
                  >
                    <Users className="h-3.5 w-3.5" />
                    Edit Teams
                  </button>
                )}
                <button
                  type="button"
                  onClick={openCreatePanel}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-3.5 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-brand-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  New Bracket
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={onGoToAdminLogin}
                className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-800 transition hover:bg-brand-100"
              >
                <Lock className="h-3.5 w-3.5" />
                Admin Login
              </button>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="rounded p-0.5 hover:bg-rose-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Admin Team Setup & Bracket Generator Panel */}
      {isAdminAuthenticated && showTeamEditor && (
        <form
          onSubmit={handleSaveDraftAndGenerate}
          className="rounded-2xl border-2 border-brand-200 bg-white p-5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEAE0] pb-3">
            <div>
              <h2 className="font-display text-lg font-bold text-brand-900">
                {isCreatingNew ? 'Create New Tournament Bracket' : `Edit Teams — ${activeTournament?.title}`}
              </h2>
              <p className="text-xs text-slate-500">
                Add teams in seed order (or shuffle for a random draw). Bracket size (Round of 4 / 8 / 16 / 32 / 64) and BYEs are calculated automatically.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setShowTeamEditor(false);
                setIsCreatingNew(false);
              }}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Close team editor"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Tournament Title & Optional Event Link */}
          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Tournament Name <span className="text-rose-600">*</span>
              </label>
              <input
                type="text"
                required
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                placeholder="e.g., K5 윷놀이 대회"
                className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm font-semibold text-slate-900 outline-none focus:border-brand-600"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Link to Calendar Event (Optional)
              </label>
              <select
                value={draftEventId}
                onChange={(e) => setDraftEventId(e.target.value)}
                className="w-full rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm text-slate-800 outline-none focus:border-brand-600"
              >
                <option value="">No linked event</option>
                {events.map((evt) => (
                  <option key={evt.id} value={evt.id}>
                    {formatDateShort(evt.date)} — {evt.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Add Teams Bar */}
          <div className="mt-5">
            <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Teams ({draftTeams.length})
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {draftBracketPreview && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-200">
                    <Sparkles className="h-3 w-3" />
                    Auto Bracket: {draftBracketPreview.firstRoundLabel} (
                    {draftBracketPreview.size} slots
                    {draftBracketPreview.byes > 0
                      ? ` · ${draftBracketPreview.byes} BYE${draftBracketPreview.byes === 1 ? '' : 's'}`
                      : ''}
                    )
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setShowBulkPaste((prev) => !prev)}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#D6CFC2] bg-[#FAF8F4] px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-[#EFEAE0]"
                >
                  <ListPlus className="h-3.5 w-3.5" />
                  {showBulkPaste ? 'Hide Bulk Paste' : 'Bulk Paste List'}
                </button>
                {draftTeams.length >= 2 && (
                  <button
                    type="button"
                    onClick={handleShuffleDraftTeams}
                    className="inline-flex items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-900 hover:bg-amber-100"
                  >
                    <Shuffle className="h-3.5 w-3.5" />
                    Shuffle Draw
                  </button>
                )}
              </div>
            </div>

            <div className="flex gap-2">
              <input
                ref={newTeamInputRef}
                type="text"
                value={newTeamName}
                onChange={(e) => setNewTeamName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddSingleTeam();
                  }
                }}
                placeholder="Type a team name (e.g., Kim Family, Team 1, 3rd Grade Tigers) and press Enter"
                className="flex-1 rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-brand-600"
              />
              <button
                type="button"
                onClick={handleAddSingleTeam}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-brand-800"
              >
                <Plus className="h-4 w-4" />
                Add Team
              </button>
            </div>

            {showBulkPaste && (
              <div className="mt-3 rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] p-3">
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Paste one team name per line:
                </label>
                <textarea
                  rows={4}
                  value={bulkPasteText}
                  onChange={(e) => setBulkPasteText(e.target.value)}
                  placeholder={'Kim Family\nLee Family\nPark Family\nChoi Family'}
                  className="w-full rounded-xl border border-[#D6CFC2] bg-white p-2.5 text-sm text-slate-900 outline-none focus:border-brand-600"
                />
                <div className="mt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowBulkPaste(false);
                      setBulkPasteText('');
                    }}
                    className="rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-[#EFEAE0]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleBulkAddTeams}
                    className="rounded-lg bg-brand-700 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-brand-800"
                  >
                    Add All Lines
                  </button>
                </div>
              </div>
            )}

            {/* Team Seed List */}
            {draftTeams.length === 0 ? (
              <div className="mt-3 rounded-xl border border-dashed border-[#D6CFC2] bg-[#FAF8F4] px-4 py-6 text-center text-xs text-slate-500">
                No teams added yet. Add at least <strong>2 teams</strong> above to build your bracket.
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {draftTeams.map((team, idx) => (
                  <div
                    key={team.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#E7E2D8] bg-[#FCFBF8] px-3 py-2"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-bold text-brand-800">
                        {team.seed}
                      </span>
                      {editingTeamId === team.id ? (
                        <input
                          type="text"
                          autoFocus
                          value={editingTeamName}
                          onChange={(e) => setEditingTeamName(e.target.value)}
                          onBlur={handleCommitRenameTeam}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              handleCommitRenameTeam();
                            } else if (e.key === 'Escape') {
                              setEditingTeamId(null);
                            }
                          }}
                          className="w-full rounded-lg border border-brand-400 bg-white px-2 py-0.5 text-sm font-semibold text-slate-900 outline-none"
                        />
                      ) : (
                        <span className="truncate text-sm font-semibold text-slate-800">
                          {team.name}
                        </span>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleMoveDraftTeam(idx, -1)}
                        className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-30"
                        title="Move up"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draftTeams.length - 1}
                        onClick={() => handleMoveDraftTeam(idx, 1)}
                        className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:opacity-30"
                        title="Move down"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStartRenameTeam(team)}
                        className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                        title="Rename team"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveDraftTeam(team.id)}
                        className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                        title="Remove team"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Save / Generate Footer */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFEAE0] pt-4">
            <div className="flex flex-wrap items-center gap-2">
              {!isCreatingNew && activeTournament && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleResetBracket()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#FAF8F4]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset Match Winners
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteTournament()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Delete Tournament
                  </button>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setShowTeamEditor(false);
                  setIsCreatingNew(false);
                }}
                className="rounded-xl border border-[#D6CFC2] bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-[#FAF8F4]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmittingDraft || draftTeams.length < 2}
                className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-brand-800 disabled:opacity-50"
              >
                <Trophy className="h-3.5 w-3.5" />
                {isSubmittingDraft
                  ? 'Saving...'
                  : isCreatingNew
                  ? 'Create & Generate Bracket'
                  : 'Save & Update Bracket'}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Champion Celebration Banner */}
      {championTeam && (
        <div className="relative overflow-hidden rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 via-gold-50 to-amber-50 p-5 shadow-sm">
          <div className="flex flex-col items-center justify-between gap-3 text-center sm:flex-row sm:text-left">
            <div className="flex flex-col items-center gap-3 sm:flex-row">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-amber-500 text-white shadow-md">
                <Crown className="h-7 w-7" />
              </div>
              <div>
                <div className="text-xs font-bold uppercase tracking-widest text-amber-800">
                  Tournament Champion
                </div>
                <div className="mt-0.5 font-display text-2xl font-bold text-brand-900 sm:text-3xl">
                  🏆 {championTeam.name}
                </div>
              </div>
            </div>
            <span className="rounded-full bg-white/80 px-3 py-1 text-xs font-bold text-amber-900 ring-1 ring-amber-300">
              Seed #{championTeam.seed} · Winner of {activeTournament?.title}
            </span>
          </div>
        </div>
      )}

      {/* Main Bracket Canvas or Empty State */}
      {!activeTournament ? (
        <div className="rounded-2xl border border-[#E7E2D8] bg-white p-12 text-center shadow-xs">
          <Trophy className="mx-auto h-12 w-12 text-amber-400" />
          <h2 className="mt-3 font-display text-xl font-bold text-slate-900">
            No Tournament Brackets Yet
          </h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
            {isAdminAuthenticated
              ? 'Create your first interactive bracket (like K5 윷놀이 대회), add teams, and click winners to advance them automatically through each round.'
              : 'Tournament brackets will appear here once an organizer sets up the teams!'}
          </p>
          {isAdminAuthenticated && !showTeamEditor && (
            <button
              type="button"
              onClick={openCreatePanel}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-brand-800"
            >
              <Plus className="h-4 w-4" />
              Create First Tournament Bracket
            </button>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-[#E7E2D8] bg-white shadow-xs">
          {/* Admin Quick Tip Bar */}
          {isAdminAuthenticated && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEAE0] bg-[#FAF8F4] px-5 py-2.5 text-xs text-slate-600">
              <span>
                <strong className="text-brand-800">Admin Mode:</strong> Click a team in any match to
                mark them as the winner and advance them automatically. Click a winner again to undo.
              </span>
              <button
                type="button"
                onClick={() => void handleResetBracket()}
                className="inline-flex items-center gap-1 font-semibold text-slate-500 transition hover:text-brand-700"
              >
                <RotateCcw className="h-3 w-3" />
                Reset Winners
              </button>
            </div>
          )}

          {/* Horizontally Scrollable Bracket Tree */}
          <div className="overflow-x-auto p-5 sm:p-6">
            <div className="inline-flex min-w-full items-stretch gap-8 pb-2">
              {rounds.map((roundMatches, roundIdx) => {
                const isFinalRound = roundIdx === totalRounds - 1;
                const roundLabel = getRoundLabel(roundIdx, totalRounds);
                const roundSub = getRoundSubtitle(roundIdx, totalRounds);
                const playableMatches = roundMatches.filter((m) => !m.isBye);
                const completedCount = playableMatches.filter((m) => Boolean(m.winnerId)).length;

                return (
                  <div
                    key={roundIdx}
                    className="flex w-64 shrink-0 flex-col"
                  >
                    {/* Round Header */}
                    <div
                      className={`mb-4 rounded-xl border px-3.5 py-2 text-center ${
                        isFinalRound
                          ? 'border-amber-300 bg-amber-50/90 text-amber-950'
                          : 'border-[#E7E2D8] bg-[#FAF8F4] text-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-center gap-1.5 text-xs font-bold uppercase tracking-wider">
                        {isFinalRound && <Trophy className="h-3.5 w-3.5 text-amber-600" />}
                        {roundLabel}
                      </div>
                      <div className="mt-0.5 text-[11px] font-medium text-slate-500">
                        {roundSub}
                        {playableMatches.length > 0 && (
                          <> · {completedCount}/{playableMatches.length} done</>
                        )}
                      </div>
                    </div>

                    {/* Matches Column (evenly spaced vertically to align feeder pairs) */}
                    <div
                      className="flex flex-1 flex-col justify-around gap-4"
                      style={{ minHeight: `${bracketMinHeightPx}px` }}
                    >
                      {roundMatches.map((match) => {
                        const teamA = match.teamAId ? teamMap.get(match.teamAId) ?? null : null;
                        const teamB = match.teamBId ? teamMap.get(match.teamBId) ?? null : null;
                        const isPlayable =
                          isAdminAuthenticated && !match.isBye && Boolean(teamA && teamB);

                        const renderSlot = (
                          team: TournamentTeam | null,
                          slotKey: 'A' | 'B'
                        ) => {
                          const isWinner = Boolean(team && match.winnerId === team.id);
                          const isLoser = Boolean(
                            team && match.winnerId && match.winnerId !== team.id
                          );
                          const isByeSlot = match.isBye && !team;

                          const baseClasses =
                            'group flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition';

                          let stateClasses = 'bg-white text-slate-800';
                          if (isWinner) {
                            stateClasses = isFinalRound
                              ? 'bg-amber-50 text-amber-950 font-bold'
                              : 'bg-emerald-50 text-emerald-950 font-bold';
                          } else if (isLoser) {
                            stateClasses = 'bg-slate-50/70 text-slate-400 line-through';
                          } else if (isByeSlot) {
                            stateClasses = 'bg-slate-50/70 text-slate-400 italic';
                          } else if (!team) {
                            stateClasses = 'bg-[#FCFBF8] text-slate-400';
                          } else if (isPlayable) {
                            stateClasses =
                              'bg-white text-slate-900 hover:bg-brand-50 cursor-pointer';
                          }

                          const content = (
                            <>
                              <div className="flex min-w-0 items-center gap-2">
                                {team ? (
                                  <>
                                    <span
                                      className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                                        isWinner
                                          ? isFinalRound
                                            ? 'bg-amber-400 text-white'
                                            : 'bg-emerald-600 text-white'
                                          : 'bg-[#EFEAE0] text-slate-600'
                                      }`}
                                    >
                                      {team.seed}
                                    </span>
                                    <span className="truncate text-sm">{team.name}</span>
                                  </>
                                ) : isByeSlot ? (
                                  <span className="text-xs font-medium">BYE — Auto Advance</span>
                                ) : (
                                  <span className="text-xs">TBD</span>
                                )}
                              </div>

                              <div className="shrink-0">
                                {isWinner ? (
                                  isFinalRound ? (
                                    <Crown className="h-4 w-4 text-amber-500" />
                                  ) : (
                                    <Check className="h-4 w-4 text-emerald-600" />
                                  )
                                ) : isPlayable && team ? (
                                  <span className="hidden rounded-md bg-brand-700 px-1.5 py-0.5 text-[10px] font-bold text-white group-hover:inline-block">
                                    Win
                                  </span>
                                ) : null}
                              </div>
                            </>
                          );

                          if (isPlayable && team) {
                            return (
                              <button
                                key={slotKey}
                                type="button"
                                onClick={() => void handlePickWinner(match.id, team.id)}
                                title={
                                  isWinner
                                    ? `Click to undo ${team.name}'s win`
                                    : `Click to advance ${team.name}`
                                }
                                className={`${baseClasses} ${stateClasses}`}
                              >
                                {content}
                              </button>
                            );
                          }

                          return (
                            <div key={slotKey} className={`${baseClasses} ${stateClasses}`}>
                              {content}
                            </div>
                          );
                        };

                        return (
                          <div key={match.id} className="relative flex items-center">
                            {/* Incoming connector from previous round */}
                            {roundIdx > 0 && (
                              <div
                                className="pointer-events-none absolute -left-4 top-1/2 h-px w-4 bg-[#D6CFC2]"
                                aria-hidden="true"
                              />
                            )}

                            {/* Match Card */}
                            <div
                              className={`w-full overflow-hidden rounded-xl border shadow-2xs transition ${
                                isFinalRound
                                  ? 'border-amber-300 ring-1 ring-amber-200/70'
                                  : match.winnerId && !match.isBye
                                  ? 'border-emerald-200'
                                  : isPlayable
                                  ? 'border-brand-200 shadow-xs'
                                  : 'border-[#E7E2D8]'
                              }`}
                            >
                              <div className="divide-y divide-[#EFEAE0]">
                                {renderSlot(teamA, 'A')}
                                {renderSlot(teamB, 'B')}
                              </div>
                            </div>

                            {/* Outgoing connector toward next round */}
                            {!isFinalRound && (
                              <div
                                className="pointer-events-none absolute -right-4 top-1/2 h-px w-4 bg-[#D6CFC2]"
                                aria-hidden="true"
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}

              {/* Champion Trophy Column on the far right */}
              {totalRounds > 0 && (
                <div className="flex w-52 shrink-0 flex-col">
                  <div className="mb-4 rounded-xl border border-amber-300 bg-gradient-to-r from-amber-50 to-gold-50 px-3.5 py-2 text-center text-amber-950">
                    <div className="flex items-center justify-center gap-1.5 text-xs font-bold uppercase tracking-wider">
                      <Crown className="h-3.5 w-3.5 text-amber-600" />
                      Champion
                    </div>
                    <div className="mt-0.5 text-[11px] font-medium text-amber-800/80">
                      1st Place 🏆
                    </div>
                  </div>
                  <div
                    className="flex flex-1 flex-col justify-center"
                    style={{ minHeight: `${bracketMinHeightPx}px` }}
                  >
                    <div className="relative flex items-center">
                      <div
                        className="pointer-events-none absolute -left-4 top-1/2 h-px w-4 bg-amber-300"
                        aria-hidden="true"
                      />
                      <div
                        className={`w-full rounded-2xl border-2 p-4 text-center transition ${
                          championTeam
                            ? 'border-amber-400 bg-gradient-to-b from-amber-50 to-white shadow-md'
                            : 'border-dashed border-[#D6CFC2] bg-[#FCFBF8]'
                        }`}
                      >
                        <Trophy
                          className={`mx-auto h-8 w-8 ${
                            championTeam ? 'text-amber-500' : 'text-slate-300'
                          }`}
                        />
                        <div
                          className={`mt-2 font-display text-lg font-bold ${
                            championTeam ? 'text-brand-900' : 'text-slate-400'
                          }`}
                        >
                          {championTeam ? championTeam.name : 'TBD'}
                        </div>
                        <div className="mt-0.5 text-[11px] font-medium text-slate-500">
                          {championTeam
                            ? `Seed #${championTeam.seed} Champion!`
                            : 'Awaiting Final winner'}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
