import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CalendarDays,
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
  balanceTeamsIntoGroups,
  describeBracketStructure,
  describeCustomGroupStructure,
  formatOrdinalPlace,
  generateBracketMatches,
  generateCustomGroupBracketMatches,
  getAllianceFinalOutcome,
  getBracketSize,
  getFinalStandingsIds,
  getMatchSelectionLimit,
  getMatchTeamIds,
  getMatchWinnerIds,
  getRoundLabel,
  getRoundSubtitle,
  getTournamentChampionId,
  groupMatchesByRound,
  isMatchComplete,
  MAX_TOURNAMENT_TEAMS,
  selectAllianceFinalSide,
  selectMatchWinner,
  shuffleTeams,
  type CustomFinalFormat,
} from '../utils/bracket';
import { formatDateShort, generateId } from '../utils/format';

export type TournamentPageMode = 'list' | 'create' | 'detail' | 'edit';

interface TournamentViewProps {
  mode: TournamentPageMode;
  tournamentId: string | null;
  onNavigateTournament: (mode: TournamentPageMode, tournamentId?: string | null) => void;
  onGoToAdminLogin: () => void;
}

export function TournamentView({
  mode,
  tournamentId,
  onNavigateTournament,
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

  const activeTournament: Tournament | null = useMemo(
    () => (tournamentId ? tournaments.find((t) => t.id === tournamentId) ?? null : null),
    [tournaments, tournamentId]
  );

  // Local optimistic match state so clicks feel instant while D1 saves
  const [optimisticMatches, setOptimisticMatches] = useState<TournamentMatch[] | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [isPresenterMode, setIsPresenterMode] = useState(false);

  // Draft state for /tournament/new or /tournament?id=...&edit=1
  const [draftTitle, setDraftTitle] = useState('');
  const [draftEventId, setDraftEventId] = useState('');
  const [draftSetupMode, setDraftSetupMode] = useState<'auto' | 'custom'>('auto');
  const [draftTeamsPerMatch, setDraftTeamsPerMatch] = useState<number>(2);
  const [draftAdvancersPerMatch, setDraftAdvancersPerMatch] = useState<number>(1);
  const [draftGroupCount, setDraftGroupCount] = useState<number>(4);
  const [draftFinalFormat, setDraftFinalFormat] = useState<CustomFinalFormat>('direct');
  const [newTeamGroupTarget, setNewTeamGroupTarget] = useState<'auto' | number>('auto');
  const [draftTeams, setDraftTeams] = useState<TournamentTeam[]>([]);
  const [newTeamName, setNewTeamName] = useState('');
  const [showBulkPaste, setShowBulkPaste] = useState(false);
  const [bulkPasteText, setBulkPasteText] = useState('');
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [editingTeamName, setEditingTeamName] = useState('');
  const [isSubmittingDraft, setIsSubmittingDraft] = useState(false);

  const newTeamInputRef = useRef<HTMLInputElement | null>(null);

  const eventMap = useMemo(() => new Map(events.map((e) => [e.id, e])), [events]);

  // Find a likely default event (e.g., K5 윷놀이 대회 & 떡국) when creating a new tournament
  const suggestedYutEvent = useMemo(() => {
    return (
      events.find(
        (e) => e.title.includes('윷놀이') || e.title.toLowerCase().includes('tournament')
      ) ?? null
    );
  }, [events]);

  // Initialize draft state whenever entering create or edit mode
  useEffect(() => {
    setErrorMsg(null);
    setNewTeamName('');
    setBulkPasteText('');
    setShowBulkPaste(false);
    setEditingTeamId(null);

    if (mode === 'create') {
      setDraftTitle(suggestedYutEvent ? suggestedYutEvent.title : 'K5 윷놀이 대회');
      setDraftEventId(suggestedYutEvent?.id ?? '');
      setDraftSetupMode('auto');
      setDraftTeamsPerMatch(2);
      setDraftAdvancersPerMatch(1);
      setDraftGroupCount(4);
      setDraftFinalFormat('direct');
      setNewTeamGroupTarget('auto');
      setDraftTeams([]);
      setIsPresenterMode(false);
      setTimeout(() => newTeamInputRef.current?.focus(), 60);
    } else if (mode === 'edit' && activeTournament) {
      setDraftTitle(activeTournament.title);
      setDraftEventId(activeTournament.eventId ?? '');
      setDraftTeamsPerMatch(activeTournament.teamsPerMatch ?? 2);
      setDraftAdvancersPerMatch(activeTournament.advancersPerMatch ?? 1);
      const hasCustomGroups = activeTournament.teams.some(
        (t) => typeof t.groupIndex === 'number'
      );
      setDraftSetupMode(hasCustomGroups ? 'custom' : 'auto');
      if (hasCustomGroups) {
        const maxG = Math.max(
          0,
          ...activeTournament.teams.map((t) => t.groupIndex ?? 0)
        );
        setDraftGroupCount(Math.max(2, maxG + 1));
        const existingRounds = groupMatchesByRound(activeTournament.matches);
        const existingFinal = existingRounds[existingRounds.length - 1]?.[0];
        if (existingFinal?.isAllianceFinal) {
          setDraftFinalFormat('alliance');
        } else if (existingRounds.length <= 2) {
          setDraftFinalFormat('direct');
        } else {
          setDraftFinalFormat('auto');
        }
      } else {
        setDraftGroupCount(4);
        setDraftFinalFormat('direct');
      }
      setNewTeamGroupTarget('auto');
      setDraftTeams(activeTournament.teams.map((t) => ({ ...t })));
      setIsPresenterMode(false);
    } else if (mode === 'list') {
      setIsPresenterMode(false);
    }
  }, [mode, activeTournament?.id, suggestedYutEvent]);

  // Clear optimistic matches when switching tournaments
  useEffect(() => {
    setOptimisticMatches(null);
    setSaveStatus('idle');
    setErrorMsg(null);
  }, [activeTournament?.id, mode]);

  // Optional 15-second live auto-refresh on detail view
  useEffect(() => {
    if (!autoRefresh || mode !== 'detail') return;
    const timer = window.setInterval(() => {
      void refreshTournaments();
    }, 15000);
    return () => window.clearInterval(timer);
  }, [autoRefresh, mode, refreshTournaments]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    try {
      await refreshTournaments();
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleCopyLink = async (id: string) => {
    const shareUrl = `${window.location.origin}/tournament?id=${encodeURIComponent(id)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      window.prompt('Copy tournament link:', shareUrl);
    }
  };

  // --- Draft Team Management ---
  const findSmallestGroupIndex = (teams: TournamentTeam[], groupCount: number): number => {
    const counts = Array.from({ length: groupCount }, () => 0);
    teams.forEach((t) => {
      const g = typeof t.groupIndex === 'number' && t.groupIndex >= 0 && t.groupIndex < groupCount
        ? t.groupIndex
        : 0;
      counts[g] += 1;
    });
    let bestIdx = 0;
    for (let i = 1; i < counts.length; i++) {
      if (counts[i] < counts[bestIdx]) bestIdx = i;
    }
    return bestIdx;
  };

  const handleSwitchSetupMode = (nextMode: 'auto' | 'custom') => {
    setDraftSetupMode(nextMode);
    if (nextMode === 'custom') {
      const suggestedGroups =
        draftTeams.length >= 2
          ? Math.max(2, Math.min(16, Math.ceil(draftTeams.length / Math.max(2, draftTeamsPerMatch))))
          : draftGroupCount;
      setDraftGroupCount(suggestedGroups);
      if (draftTeams.length > 0 && !draftTeams.some((t) => typeof t.groupIndex === 'number')) {
        setDraftTeams((prev) => balanceTeamsIntoGroups(prev, suggestedGroups, false));
      }
    } else {
      setDraftTeams((prev) => prev.map(({ groupIndex: _ignored, ...rest }) => rest));
    }
  };

  const handleChangeGroupCount = (nextCount: number) => {
    const clamped = Math.max(2, Math.min(16, nextCount));
    setDraftGroupCount(clamped);
    if (typeof newTeamGroupTarget === 'number' && newTeamGroupTarget >= clamped) {
      setNewTeamGroupTarget('auto');
    }
    setDraftTeams((prev) =>
      prev.length > 0 ? balanceTeamsIntoGroups(prev, clamped, false) : prev
    );
  };

  const handleAssignTeamGroup = (teamId: string, nextGroupIdx: number) => {
    setDraftTeams((prev) =>
      prev.map((t) => (t.id === teamId ? { ...t, groupIndex: nextGroupIdx } : t))
    );
  };

  const handleAddSingleTeam = () => {
    const clean = newTeamName.trim();
    if (!clean) return;
    if (draftTeams.length >= MAX_TOURNAMENT_TEAMS) {
      setErrorMsg(`Maximum of ${MAX_TOURNAMENT_TEAMS} teams per tournament.`);
      return;
    }
    setDraftTeams((prev) => {
      const assignedGroup =
        draftSetupMode === 'custom'
          ? newTeamGroupTarget === 'auto'
            ? findSmallestGroupIndex(prev, draftGroupCount)
            : Math.min(draftGroupCount - 1, newTeamGroupTarget)
          : undefined;
      return [
        ...prev,
        {
          id: generateId('team'),
          name: clean,
          seed: prev.length + 1,
          ...(assignedGroup !== undefined ? { groupIndex: assignedGroup } : {}),
        },
      ];
    });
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
    setDraftTeams((prev) => {
      const combined: TournamentTeam[] = [
        ...prev,
        ...toAdd.map((name, idx) => ({
          id: generateId('team'),
          name,
          seed: prev.length + idx + 1,
        })),
      ];
      return draftSetupMode === 'custom'
        ? balanceTeamsIntoGroups(combined, draftGroupCount, false)
        : combined;
    });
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
    if (draftSetupMode === 'custom') {
      setDraftTeams((prev) => balanceTeamsIntoGroups(prev, draftGroupCount, true));
    } else {
      setDraftTeams((prev) => shuffleTeams(prev));
    }
  };

  const handleAutoBalanceGroups = () => {
    setDraftTeams((prev) => balanceTeamsIntoGroups(prev, draftGroupCount, false));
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

    const normalizedTeams: TournamentTeam[] =
      draftSetupMode === 'custom'
        ? draftTeams.map((t, idx) => ({
            ...t,
            seed: idx + 1,
            groupIndex:
              typeof t.groupIndex === 'number' &&
              t.groupIndex >= 0 &&
              t.groupIndex < draftGroupCount
                ? t.groupIndex
                : idx % draftGroupCount,
          }))
        : draftTeams.map(({ groupIndex: _ignored, ...rest }, idx) => ({
            ...rest,
            seed: idx + 1,
          }));

    const maxCustomGroupSize =
      draftSetupMode === 'custom'
        ? Math.max(
            2,
            ...Array.from({ length: draftGroupCount }, (_, gIdx) =>
              normalizedTeams.filter((t) => t.groupIndex === gIdx).length
            )
          )
        : draftTeamsPerMatch;

    const effectiveTeamsPerMatch =
      draftSetupMode === 'custom' ? Math.min(8, maxCustomGroupSize) : draftTeamsPerMatch;

    const effectiveAdvancers =
      draftSetupMode === 'custom'
        ? Math.max(1, Math.min(2, draftAdvancersPerMatch))
        : draftTeamsPerMatch === 2
        ? 1
        : Math.min(draftAdvancersPerMatch, draftTeamsPerMatch - 1);

    if (mode === 'edit' && activeTournament) {
      const hasRecordedWinners = activeTournament.matches.some(
        (m) => !m.isBye && getMatchWinnerIds(m).length > 0
      );
      const prevWasCustom = activeTournament.teams.some(
        (t) => typeof t.groupIndex === 'number'
      );
      const prevRounds = groupMatchesByRound(activeTournament.matches);
      const prevFinal = prevRounds[prevRounds.length - 1]?.[0];
      const prevFinalFormat: CustomFinalFormat = prevFinal?.isAllianceFinal
        ? 'alliance'
        : prevRounds.length <= 2
        ? 'direct'
        : 'auto';

      const formatChanged =
        prevWasCustom !== (draftSetupMode === 'custom') ||
        (draftSetupMode === 'custom' && prevFinalFormat !== draftFinalFormat) ||
        (activeTournament.teamsPerMatch ?? 2) !== effectiveTeamsPerMatch ||
        (activeTournament.advancersPerMatch ?? 1) !== effectiveAdvancers;
      const teamSetChanged =
        formatChanged ||
        normalizedTeams.length !== activeTournament.teams.length ||
        normalizedTeams.some(
          (t, idx) =>
            activeTournament.teams[idx]?.id !== t.id ||
            activeTournament.teams[idx]?.seed !== t.seed ||
            activeTournament.teams[idx]?.groupIndex !== t.groupIndex
        );

      // If only title / event / team names changed (same team IDs, seed order, groups & format), keep match winners!
      if (!teamSetChanged) {
        setIsSubmittingDraft(true);
        setErrorMsg(null);
        try {
          await updateTournament(activeTournament.id, {
            title: cleanTitle,
            eventId: draftEventId || null,
            teamsPerMatch: effectiveTeamsPerMatch,
            advancersPerMatch: effectiveAdvancers,
            teams: normalizedTeams,
          });
          onNavigateTournament('detail', activeTournament.id);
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
          'Rebuilding the bracket with the updated format, groups, or team list will reset existing match winners. Continue?'
        )
      ) {
        return;
      }
    }

    const generatedMatches =
      draftSetupMode === 'custom'
        ? generateCustomGroupBracketMatches(
            normalizedTeams,
            draftGroupCount,
            effectiveAdvancers,
            draftFinalFormat
          )
        : generateBracketMatches(
            normalizedTeams,
            effectiveTeamsPerMatch,
            effectiveAdvancers
          );

    setIsSubmittingDraft(true);
    setErrorMsg(null);

    try {
      if (mode === 'create' || !activeTournament) {
        const created = await createTournament({
          title: cleanTitle,
          eventId: draftEventId || undefined,
          teamsPerMatch: effectiveTeamsPerMatch,
          advancersPerMatch: effectiveAdvancers,
          teams: normalizedTeams,
          matches: generatedMatches,
        });
        onNavigateTournament('detail', created.id);
      } else {
        await updateTournament(activeTournament.id, {
          title: cleanTitle,
          eventId: draftEventId || null,
          teamsPerMatch: effectiveTeamsPerMatch,
          advancersPerMatch: effectiveAdvancers,
          teams: normalizedTeams,
          matches: generatedMatches,
        });
        setOptimisticMatches(null);
        onNavigateTournament('detail', activeTournament.id);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save tournament.');
    } finally {
      setIsSubmittingDraft(false);
    }
  };

  const handleResetBracket = async (target: Tournament) => {
    if (
      !window.confirm(
        `Reset all match results for "${target.title}"? Teams and group assignments will be kept.`
      )
    ) {
      return;
    }
    const hasCustomGroups = target.teams.some((t) => typeof t.groupIndex === 'number');
    let freshMatches: TournamentMatch[];
    if (hasCustomGroups) {
      const maxG = Math.max(0, ...target.teams.map((t) => t.groupIndex ?? 0));
      const existingRounds = groupMatchesByRound(target.matches);
      const existingFinal = existingRounds[existingRounds.length - 1]?.[0];
      const finalFmt: CustomFinalFormat = existingFinal?.isAllianceFinal
        ? 'alliance'
        : existingRounds.length <= 2
        ? 'direct'
        : 'auto';
      freshMatches = generateCustomGroupBracketMatches(
        target.teams,
        maxG + 1,
        target.advancersPerMatch ?? 1,
        finalFmt
      );
    } else {
      freshMatches = generateBracketMatches(
        target.teams,
        target.teamsPerMatch ?? 2,
        target.advancersPerMatch ?? 1
      );
    }
    setOptimisticMatches(freshMatches);
    setSaveStatus('saving');
    try {
      await updateTournament(target.id, { matches: freshMatches });
      setOptimisticMatches(null);
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus('idle'), 2000);
    } catch (err) {
      setOptimisticMatches(null);
      setSaveStatus('error');
      setErrorMsg(err instanceof Error ? err.message : 'Failed to reset bracket.');
    }
  };

  const handleDeleteTournament = async (target: Tournament) => {
    if (
      !window.confirm(`Delete tournament "${target.title}"? This cannot be undone.`)
    ) {
      return;
    }
    try {
      await deleteTournament(target.id);
      if (mode !== 'list') {
        onNavigateTournament('list', null);
      }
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

  const handlePickAllianceSide = async (matchId: string, side: 'A' | 'B') => {
    if (!isAdminAuthenticated || !activeTournament) return;
    const nextMatches = selectAllianceFinalSide(displayedMatches, matchId, side);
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
  const allianceOutcome = useMemo(
    () => getAllianceFinalOutcome(displayedMatches),
    [displayedMatches]
  );
  const allianceWinningTeams = useMemo(() => {
    if (!allianceOutcome || !allianceOutcome.winningSide) return [];
    const ids =
      allianceOutcome.winningSide === 'A'
        ? allianceOutcome.sideAIds
        : allianceOutcome.sideBIds;
    return ids
      .map((id) => (id ? teamMap.get(id) ?? null : null))
      .filter((t): t is TournamentTeam => Boolean(t));
  }, [allianceOutcome, teamMap]);

  const finalStandingsIds = useMemo(
    () => getFinalStandingsIds(displayedMatches),
    [displayedMatches]
  );
  const finalStandingsTeams = useMemo(
    () => finalStandingsIds.map((id) => (id ? teamMap.get(id) ?? null : null)),
    [finalStandingsIds, teamMap]
  );
  const championTeam = finalStandingsTeams[0] ?? null;

  const draftBracketSummary = useMemo(() => {
    if (draftSetupMode === 'custom') {
      return describeCustomGroupStructure(
        draftTeams,
        draftGroupCount,
        draftAdvancersPerMatch,
        draftFinalFormat
      );
    }
    return describeBracketStructure(
      draftTeams.length,
      draftTeamsPerMatch,
      draftTeamsPerMatch === 2 ? 1 : draftAdvancersPerMatch
    );
  }, [
    draftSetupMode,
    draftTeams,
    draftGroupCount,
    draftTeamsPerMatch,
    draftAdvancersPerMatch,
    draftFinalFormat,
  ]);

  // =========================================================================
  // PAGE 1: TOURNAMENTS LIST (/tournament)
  // =========================================================================
  if (mode === 'list') {
    return (
      <div className="mx-auto max-w-5xl space-y-5">
        <div className="rounded-2xl border border-[#E7E2D8] bg-white p-5 shadow-xs">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-100 to-gold-200 text-amber-800 ring-1 ring-amber-300/60">
                <Trophy className="h-5 w-5" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-2xl font-bold text-brand-900">
                    Tournaments
                  </h1>
                  {tournaments.length > 0 && (
                    <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-800">
                      {tournaments.length}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  Select a tournament to view its live interactive bracket and follow each round.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void handleRefresh()}
                disabled={isRefreshing}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-[#FAF8F4] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
                Refresh
              </button>

              {isAdminAuthenticated ? (
                <button
                  type="button"
                  onClick={() => onNavigateTournament('create', null)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-brand-800"
                >
                  <Plus className="h-4 w-4" />
                  New Tournament
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onGoToAdminLogin}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-bold text-brand-800 transition hover:bg-brand-100"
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

        {tournaments.length === 0 ? (
          <div className="rounded-2xl border border-[#E7E2D8] bg-white p-12 text-center shadow-xs">
            <Trophy className="mx-auto h-12 w-12 text-amber-400" />
            <h2 className="mt-3 font-display text-xl font-bold text-slate-900">
              No Tournaments Yet
            </h2>
            <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">
              {isAdminAuthenticated
                ? 'Create your first interactive bracket (like K5 윷놀이 대회), add teams, and advance winners live.'
                : 'Tournament brackets will appear here once an organizer creates one!'}
            </p>
            {isAdminAuthenticated && (
              <button
                type="button"
                onClick={() => onNavigateTournament('create', null)}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-brand-700 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition hover:bg-brand-800"
              >
                <Plus className="h-4 w-4" />
                Create First Tournament
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {tournaments.map((t) => {
              const linked = t.eventId ? eventMap.get(t.eventId) ?? null : null;
              const tAlliance = getAllianceFinalOutcome(t.matches);
              const tAllianceWinners =
                tAlliance && tAlliance.winningSide
                  ? (tAlliance.winningSide === 'A' ? tAlliance.sideAIds : tAlliance.sideBIds)
                      .map((id) => (id ? t.teams.find((tm) => tm.id === id) ?? null : null))
                      .filter((tm): tm is TournamentTeam => Boolean(tm))
                  : [];
              const champId = getTournamentChampionId(t.matches);
              const champ = champId ? t.teams.find((tm) => tm.id === champId) ?? null : null;
              const champLabel =
                tAllianceWinners.length > 0
                  ? tAllianceWinners.map((tm) => tm.name).join(' · ')
                  : champ?.name ?? null;
              const maxRoundIdx =
                t.matches.length > 0 ? Math.max(...t.matches.map((m) => m.roundIndex)) : 0;
              const playableMatches = t.matches.filter((m) => !m.isBye);
              const completedCount = playableMatches.filter((m) =>
                isMatchComplete(m, m.roundIndex === maxRoundIdx)
              ).length;
              const isCustom = t.teams.some((tm) => typeof tm.groupIndex === 'number');
              const r0Count = t.matches.filter((m) => m.roundIndex === 0).length;
              const teamsPerGame = t.teamsPerMatch ?? 2;
              const advPerGame = t.advancersPerMatch ?? 1;
              const formatLabel = isCustom
                ? `${r0Count} Custom Groups`
                : teamsPerGame > 2
                ? `${teamsPerGame} per Game${advPerGame > 1 ? ` · Top ${advPerGame} Advance` : ''}`
                : `Round of ${getBracketSize(t.teams.length)}`;

              return (
                <div
                  key={t.id}
                  onClick={() => onNavigateTournament('detail', t.id)}
                  className="group flex cursor-pointer flex-col justify-between gap-4 rounded-2xl border border-[#E7E2D8] bg-white p-5 shadow-xs transition hover:border-brand-300 hover:shadow-sm"
                >
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-800">
                        <Users className="h-3 w-3" />
                        {t.teams.length} Teams · {formatLabel}
                      </span>

                      {champ ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-900">
                          <Crown className="h-3 w-3 text-amber-600" />
                          Completed
                        </span>
                      ) : completedCount > 0 ? (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                          In Progress · {completedCount}/{playableMatches.length} matches
                        </span>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                          Ready to Start
                        </span>
                      )}
                    </div>

                    <h2 className="font-display text-xl font-bold text-brand-900 transition group-hover:text-brand-700">
                      {t.title}
                    </h2>

                    {linked && (
                      <div className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                        <CalendarDays className="h-3.5 w-3.5 text-brand-700" />
                        {formatDateShort(linked.date)} — {linked.title}
                      </div>
                    )}

                    {champLabel && (
                      <div className="flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs font-bold text-amber-950">
                        <Trophy className="h-4 w-4 shrink-0 text-amber-500" />
                        <span>
                          {tAllianceWinners.length > 0 ? 'Champions' : 'Champion'}: {champLabel}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFEAE0] pt-3">
                    <div className="flex items-center gap-1.5">
                      {isAdminAuthenticated && (
                        <>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onNavigateTournament('edit', t.id);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#D6CFC2] bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-[#FAF8F4]"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                            Edit Teams
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleDeleteTournament(t);
                            }}
                            className="inline-flex items-center justify-center rounded-lg border border-[#D6CFC2] bg-white p-1.5 text-rose-600 transition hover:border-rose-200 hover:bg-rose-50"
                            title="Delete tournament"
                            aria-label={`Delete ${t.title}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>

                    <span className="inline-flex items-center gap-1 rounded-xl bg-brand-700 px-3.5 py-1.5 text-xs font-bold text-white transition group-hover:bg-brand-800">
                      Open Bracket
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // PAGE 2: DEDICATED CREATE / EDIT TOURNAMENT PAGE (/tournament/new or ?id=...&edit=1)
  // =========================================================================
  if (mode === 'create' || mode === 'edit') {
    const isEditMode = mode === 'edit';

    if (!isAdminAuthenticated) {
      return (
        <div className="mx-auto max-w-xl rounded-2xl border border-[#E7E2D8] bg-white p-8 text-center shadow-xs">
          <Lock className="mx-auto h-10 w-10 text-brand-700" />
          <h2 className="mt-3 font-display text-xl font-bold text-slate-900">
            Admin Sign-In Required
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Please sign in as a PTA board admin to {isEditMode ? 'edit teams' : 'create a new tournament bracket'}.
          </p>
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() =>
                onNavigateTournament(
                  isEditMode && tournamentId ? 'detail' : 'list',
                  isEditMode ? tournamentId : null
                )
              }
              className="rounded-xl border border-[#D6CFC2] bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-[#FAF8F4]"
            >
              ← Back
            </button>
            <button
              type="button"
              onClick={onGoToAdminLogin}
              className="rounded-xl bg-brand-700 px-5 py-2 text-xs font-bold text-white hover:bg-brand-800"
            >
              Go to Admin Login
            </button>
          </div>
        </div>
      );
    }

    if (isEditMode && !activeTournament) {
      return (
        <div className="mx-auto max-w-xl rounded-2xl border border-[#E7E2D8] bg-white p-8 text-center shadow-xs">
          <Trophy className="mx-auto h-10 w-10 text-slate-300" />
          <h2 className="mt-3 font-display text-xl font-bold text-slate-900">
            Tournament Not Found
          </h2>
          <button
            type="button"
            onClick={() => onNavigateTournament('list', null)}
            className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white hover:bg-brand-800"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Tournaments
          </button>
        </div>
      );
    }

    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() =>
              onNavigateTournament(
                isEditMode && activeTournament ? 'detail' : 'list',
                isEditMode && activeTournament ? activeTournament.id : null
              )
            }
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-2xs transition hover:bg-[#FAF8F4]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            {isEditMode ? 'Back to Bracket' : 'Back to Tournaments'}
          </button>
        </div>

        <form
          onSubmit={handleSaveDraftAndGenerate}
          className="rounded-2xl border border-[#E7E2D8] bg-white p-5 shadow-xs sm:p-6"
        >
          <div className="flex items-start gap-3 border-b border-[#EFEAE0] pb-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-100 to-gold-200 text-amber-800 ring-1 ring-amber-300/60">
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-bold text-brand-900">
                {isEditMode
                  ? `Edit Teams — ${activeTournament?.title}`
                  : 'Create New Tournament Bracket'}
              </h1>
              <p className="mt-0.5 text-xs text-slate-500">
                Add teams in seed order (or shuffle for a random draw). Bracket size (Round of 4 / 8 / 16 / 32 / 64) and BYEs are calculated automatically.
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-800">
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

          {/* Tournament Title & Optional Event Link */}
          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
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

          {/* Match Format Selector (Auto Bracket vs Custom Group Sizes) */}
          <div className="mt-5 space-y-4 rounded-xl border border-[#E7E2D8] bg-[#FAF8F4] p-4">
            {/* Setup Mode Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex rounded-xl border border-[#D6CFC2] bg-white p-1 text-xs">
                <button
                  type="button"
                  onClick={() => handleSwitchSetupMode('auto')}
                  className={`rounded-lg px-3 py-1.5 font-bold transition ${
                    draftSetupMode === 'auto'
                      ? 'bg-brand-700 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-[#FAF8F4]'
                  }`}
                >
                  Auto Bracket
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchSetupMode('custom')}
                  className={`rounded-lg px-3 py-1.5 font-bold transition ${
                    draftSetupMode === 'custom'
                      ? 'bg-brand-700 text-white shadow-2xs'
                      : 'text-slate-600 hover:bg-[#FAF8F4]'
                  }`}
                >
                  Custom Groups (e.g., 4, 4, 3, 3, 3, 3)
                </button>
              </div>
              <span className="text-[11px] text-slate-500">
                {draftSetupMode === 'custom'
                  ? 'Pick how many Round-1 groups & customize how many teams go in each group.'
                  : 'Automatically splits all teams evenly into games.'}
              </span>
            </div>

            {draftSetupMode === 'auto' ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-bold text-slate-700">
                    Teams Competing per Game
                  </label>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { value: 2, label: '2', sub: '1 vs 1' },
                      { value: 3, label: '3', sub: '3-Way' },
                      { value: 4, label: '4', sub: '4-Way' },
                      { value: 5, label: '5', sub: '5-Way' },
                    ].map((opt) => {
                      const active = draftTeamsPerMatch === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            setDraftTeamsPerMatch(opt.value);
                            if (opt.value === 2) setDraftAdvancersPerMatch(1);
                          }}
                          className={`rounded-xl border px-2 py-2 text-center transition ${
                            active
                              ? 'border-brand-700 bg-brand-700 text-white shadow-xs'
                              : 'border-[#D6CFC2] bg-white text-slate-700 hover:bg-[#F5F1E8]'
                          }`}
                        >
                          <div className="text-xs font-bold">{opt.label} Teams</div>
                          <div
                            className={`text-[10px] ${
                              active ? 'text-brand-100' : 'text-slate-400'
                            }`}
                          >
                            {opt.sub}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {draftTeamsPerMatch > 2 ? (
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-700">
                      Winners Advancing per Game
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { value: 1, label: 'Top 1 Winner', sub: '1st place advances' },
                        { value: 2, label: 'Top 2 Winners', sub: '1st & 2nd advance' },
                      ].map((opt) => {
                        const active = draftAdvancersPerMatch === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setDraftAdvancersPerMatch(opt.value)}
                            className={`rounded-xl border px-2.5 py-2 text-center transition ${
                              active
                                ? 'border-brand-700 bg-brand-700 text-white shadow-xs'
                                : 'border-[#D6CFC2] bg-white text-slate-700 hover:bg-[#F5F1E8]'
                            }`}
                          >
                            <div className="text-xs font-bold">{opt.label}</div>
                            <div
                              className={`text-[10px] ${
                                active ? 'text-brand-100' : 'text-slate-400'
                              }`}
                            >
                              {opt.sub}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                    <p className="mt-1.5 text-[11px] text-slate-500">
                      In the Final, rank places in elimination order (4th → 3rd → 2nd → 1st).
                    </p>
                  </div>
                ) : (
                  <div className="flex items-center text-xs text-slate-500">
                    Classic head-to-head single-elimination bracket (Round of 4 / 8 / 16 / 32 / 64). Switch to <strong>3, 4, or 5 Teams</strong> or <strong>Custom Groups</strong> for 윷놀이 tables!
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  {/* Number of Round-1 Groups */}
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-700">
                      Number of Round-1 Groups
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={draftGroupCount <= 2}
                        onClick={() => handleChangeGroupCount(draftGroupCount - 1)}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#D6CFC2] bg-white text-sm font-bold text-slate-700 hover:bg-[#F5F1E8] disabled:opacity-40"
                        aria-label="Decrease groups"
                      >
                        −
                      </button>
                      <div className="flex-1 rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-center text-sm font-bold text-brand-900">
                        {draftGroupCount} Groups
                      </div>
                      <button
                        type="button"
                        disabled={draftGroupCount >= 16}
                        onClick={() => handleChangeGroupCount(draftGroupCount + 1)}
                        className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#D6CFC2] bg-white text-sm font-bold text-slate-700 hover:bg-[#F5F1E8] disabled:opacity-40"
                        aria-label="Increase groups"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  {/* Winners Advancing per Group */}
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-700">
                      Advancing per Group
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {[
                        { value: 1, label: 'Top 1', sub: '1 winner' },
                        { value: 2, label: 'Top 2', sub: '1st & 2nd' },
                      ].map((opt) => {
                        const active = draftAdvancersPerMatch === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setDraftAdvancersPerMatch(opt.value)}
                            className={`rounded-xl border px-2 py-2 text-center transition ${
                              active
                                ? 'border-brand-700 bg-brand-700 text-white shadow-xs'
                                : 'border-[#D6CFC2] bg-white text-slate-700 hover:bg-[#F5F1E8]'
                            }`}
                          >
                            <div className="text-xs font-bold">{opt.label}</div>
                            <div
                              className={`text-[10px] ${
                                active ? 'text-brand-100' : 'text-slate-400'
                              }`}
                            >
                              {opt.sub}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Final Format */}
                  <div>
                    <label className="mb-1.5 block text-xs font-bold text-slate-700">
                      Final Round Style
                    </label>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { value: 'direct', label: 'Direct Final', sub: '2 Rounds' },
                          { value: 'alliance', label: 'Team-Up', sub: 'e.g. 3v3' },
                          { value: 'auto', label: 'Auto', sub: 'Multi-Rd' },
                        ] as const
                      ).map((opt) => {
                        const active = draftFinalFormat === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setDraftFinalFormat(opt.value)}
                            className={`rounded-xl border px-1.5 py-2 text-center transition ${
                              active
                                ? 'border-brand-700 bg-brand-700 text-white shadow-xs'
                                : 'border-[#D6CFC2] bg-white text-slate-700 hover:bg-[#F5F1E8]'
                            }`}
                          >
                            <div className="text-[11px] font-bold">{opt.label}</div>
                            <div
                              className={`text-[10px] ${
                                active ? 'text-brand-100' : 'text-slate-400'
                              }`}
                            >
                              {opt.sub}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {draftFinalFormat === 'alliance' && (
                  <p className="text-[11px] text-slate-600">
                    <strong>Team-Up Final (e.g., 3v3):</strong> Splits an even number of group winners (4, 6, 8…) into <strong>Side A</strong> vs. <strong>Side B</strong> in one championship game (2 rounds total).
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Add Teams Bar */}
          <div className="mt-6">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-bold uppercase tracking-wider text-slate-600">
                Teams ({draftTeams.length})
              </label>
              <div className="flex flex-wrap items-center gap-2">
                {draftBracketSummary && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 ring-1 ring-emerald-200">
                    <Sparkles className="h-3 w-3" />
                    Bracket: {draftBracketSummary}
                  </span>
                )}
                {draftSetupMode === 'custom' && draftTeams.length >= 2 && (
                  <button
                    type="button"
                    onClick={handleAutoBalanceGroups}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#D6CFC2] bg-[#FAF8F4] px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-[#EFEAE0]"
                  >
                    Auto-Balance Groups
                  </button>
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
                    {draftSetupMode === 'custom' ? 'Shuffle into Groups' : 'Shuffle Draw'}
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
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
                placeholder="Type a team/family name (e.g., Kim Family) and press Enter"
                className="flex-1 rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-brand-600"
              />
              {draftSetupMode === 'custom' && (
                <select
                  value={newTeamGroupTarget === 'auto' ? 'auto' : String(newTeamGroupTarget)}
                  onChange={(e) =>
                    setNewTeamGroupTarget(
                      e.target.value === 'auto' ? 'auto' : Number(e.target.value)
                    )
                  }
                  aria-label="Target group for new team"
                  className="rounded-xl border border-[#D6CFC2] bg-[#FAF8F4] px-3 py-2 text-xs font-bold text-slate-700 outline-none focus:border-brand-600"
                >
                  <option value="auto">Auto (Smallest Group)</option>
                  {Array.from({ length: draftGroupCount }, (_, gIdx) => (
                    <option key={gIdx} value={gIdx}>
                      Add to Group {gIdx + 1}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={handleAddSingleTeam}
                className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white transition hover:bg-brand-800"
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
                  rows={5}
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

            {/* Team Seed List (Auto) or Per-Group Organizer (Custom Groups) */}
            {draftTeams.length === 0 ? (
              <div className="mt-3 rounded-xl border border-dashed border-[#D6CFC2] bg-[#FAF8F4] px-4 py-8 text-center text-xs text-slate-500">
                No teams added yet. Add at least <strong>2 teams</strong> above to generate your bracket.
              </div>
            ) : draftSetupMode === 'custom' ? (
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
                {Array.from({ length: draftGroupCount }, (_, gIdx) => {
                  const groupTeams = draftTeams.filter(
                    (t, idx) =>
                      (typeof t.groupIndex === 'number' ? t.groupIndex : idx % draftGroupCount) ===
                      gIdx
                  );
                  return (
                    <div
                      key={gIdx}
                      className="flex flex-col overflow-hidden rounded-xl border border-[#E7E2D8] bg-[#FCFBF8]"
                    >
                      <div className="flex items-center justify-between border-b border-[#EFEAE0] bg-[#FAF8F4] px-3 py-2">
                        <span className="text-xs font-bold text-brand-900">
                          Group {gIdx + 1}
                        </span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            groupTeams.length === 0
                              ? 'bg-rose-50 text-rose-700'
                              : 'bg-brand-50 text-brand-800'
                          }`}
                        >
                          {groupTeams.length} {groupTeams.length === 1 ? 'team' : 'teams'}
                        </span>
                      </div>
                      <div className="divide-y divide-[#EFEAE0] p-1.5">
                        {groupTeams.length === 0 ? (
                          <div className="px-2 py-4 text-center text-[11px] text-slate-400">
                            Empty group — assign a team here or reduce group count.
                          </div>
                        ) : (
                          groupTeams.map((team) => (
                            <div
                              key={team.id}
                              className="flex items-center justify-between gap-1.5 px-2 py-1.5"
                            >
                              <div className="min-w-0 flex-1">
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
                                    className="w-full rounded-lg border border-brand-400 bg-white px-2 py-0.5 text-xs font-semibold text-slate-900 outline-none"
                                  />
                                ) : (
                                  <span className="block truncate text-xs font-semibold text-slate-800">
                                    {team.name}
                                  </span>
                                )}
                              </div>
                              <div className="flex shrink-0 items-center gap-1">
                                <select
                                  value={gIdx}
                                  onChange={(e) =>
                                    handleAssignTeamGroup(team.id, Number(e.target.value))
                                  }
                                  aria-label={`Move ${team.name} to another group`}
                                  className="rounded-md border border-[#D6CFC2] bg-white px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 outline-none focus:border-brand-600"
                                >
                                  {Array.from({ length: draftGroupCount }, (_, optIdx) => (
                                    <option key={optIdx} value={optIdx}>
                                      G{optIdx + 1}
                                    </option>
                                  ))}
                                </select>
                                <button
                                  type="button"
                                  onClick={() => handleStartRenameTeam(team)}
                                  className="rounded p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
                                  title="Rename"
                                >
                                  <Pencil className="h-3 w-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleRemoveDraftTeam(team.id)}
                                  className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                                  title="Remove"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  );
                })}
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
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-[#EFEAE0] pt-4">
            <div className="flex flex-wrap items-center gap-2">
              {isEditMode && activeTournament && (
                <>
                  <button
                    type="button"
                    onClick={() => void handleResetBracket(activeTournament)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6CFC2] bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-[#FAF8F4]"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset Match Winners
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeleteTournament(activeTournament)}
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
                onClick={() =>
                  onNavigateTournament(
                    isEditMode && activeTournament ? 'detail' : 'list',
                    isEditMode && activeTournament ? activeTournament.id : null
                  )
                }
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
                  : isEditMode
                  ? 'Save & Update Bracket'
                  : 'Create & Generate Bracket'}
              </button>
            </div>
          </div>
        </form>
      </div>
    );
  }

  // =========================================================================
  // PAGE 3: SINGLE TOURNAMENT BRACKET VIEW (/tournament?id=<id>)
  // =========================================================================
  if (!activeTournament) {
    return (
      <div className="mx-auto max-w-xl rounded-2xl border border-[#E7E2D8] bg-white p-10 text-center shadow-xs">
        <Trophy className="mx-auto h-12 w-12 text-slate-300" />
        <h2 className="mt-3 font-display text-xl font-bold text-slate-900">
          Tournament Not Found
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          This tournament may have been removed, or the link is no longer valid.
        </p>
        <button
          type="button"
          onClick={() => onNavigateTournament('list', null)}
          className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-brand-700 px-4 py-2 text-xs font-bold text-white hover:bg-brand-800"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to All Tournaments
        </button>
      </div>
    );
  }

  const linkedEvent = activeTournament.eventId
    ? eventMap.get(activeTournament.eventId) ?? null
    : null;
  const activeTeamsPerMatch = activeTournament.teamsPerMatch ?? 2;
  const activeAdvancersPerMatch = activeTournament.advancersPerMatch ?? 1;
  const activeIsCustomGroups = activeTournament.teams.some(
    (t) => typeof t.groupIndex === 'number'
  );
  const firstRoundMatchCount = rounds[0]?.length ?? 0;
  const activeFormatBadge = activeIsCustomGroups
    ? `${activeTournament.teams.length} Teams · ${firstRoundMatchCount} Custom Groups`
    : activeTeamsPerMatch > 2
    ? `${activeTournament.teams.length} Teams · ${activeTeamsPerMatch} per Game${
        activeAdvancersPerMatch > 1 ? ` · Top ${activeAdvancersPerMatch} Advance` : ''
      }`
    : `${activeTournament.teams.length} Teams · Round of ${getBracketSize(
        activeTournament.teams.length
      )}`;
  const maxSlotsInFirstRound = Math.max(
    2,
    ...(rounds[0] ?? []).map((m) => getMatchTeamIds(m).length)
  );
  const perMatchHeightPx = maxSlotsInFirstRound * 44 + (maxSlotsInFirstRound > 2 ? 56 : 24);
  const bracketMinHeightPx = Math.max(240, firstRoundMatchCount * perMatchHeightPx);

  const finalMatch = rounds[totalRounds - 1]?.[0];
  const finalSlotCount = finalMatch ? getMatchTeamIds(finalMatch).length : 2;
  const isAllianceFinal = Boolean(finalMatch?.isAllianceFinal);
  const showFullPodium = !isAllianceFinal && finalSlotCount > 2;

  const renderMatchCard = (match: TournamentMatch, roundIdx: number) => {
    const isFinalRound = roundIdx === totalRounds - 1;
    const slotTeamIds = getMatchTeamIds(match);
    const winnerIds = getMatchWinnerIds(match);
    const selectionLimit = getMatchSelectionLimit(match, isFinalRound);
    const allSlotsFilled = slotTeamIds.every((id) => Boolean(id));
    const matchComplete = isMatchComplete(match, isFinalRound);
    const isPlayable = isAdminAuthenticated && !match.isBye && allSlotsFilled;

    // Dedicated 2-side Alliance Final Card (e.g., 3v3 Final: Side A vs Side B)
    if (isFinalRound && match.isAllianceFinal) {
      const half = Math.floor(slotTeamIds.length / 2);
      const sideASlots = slotTeamIds.slice(0, half);
      const sideBSlots = slotTeamIds.slice(half);
      const winningSide = allianceOutcome?.winningSide ?? null;

      const renderAllianceSide = (side: 'A' | 'B', slots: (string | null)[]) => {
        const isWinner = winningSide === side;
        const isLoser = Boolean(winningSide && winningSide !== side);
        const sideBody = (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`text-[11px] font-bold uppercase tracking-wider ${
                  isWinner ? 'text-amber-800' : 'text-slate-500'
                }`}
              >
                Side {side} ({slots.length} Teams)
              </span>
              {isWinner ? (
                <span className="inline-flex items-center gap-1 rounded-md bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold text-white">
                  🏆 Winners
                </span>
              ) : isPlayable ? (
                <span className="hidden rounded-md bg-brand-700 px-1.5 py-0.5 text-[10px] font-bold text-white group-hover:inline-block">
                  Win
                </span>
              ) : null}
            </div>
            <div className="space-y-1">
              {slots.map((id, idx) => {
                const t = id ? teamMap.get(id) ?? null : null;
                return (
                  <div
                    key={idx}
                    className={`flex items-center gap-1.5 text-sm ${
                      t
                        ? isWinner
                          ? 'font-bold text-amber-950'
                          : isLoser
                          ? 'text-slate-400 line-through'
                          : 'font-semibold text-slate-900'
                        : 'text-xs text-slate-400'
                    }`}
                  >
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-current opacity-60" />
                    <span className="truncate">{t ? t.name : 'TBD'}</span>
                  </div>
                );
              })}
            </div>
          </div>
        );

        const cls = `group block w-full px-3 py-2.5 text-left transition ${
          isWinner
            ? 'bg-amber-50'
            : isLoser
            ? 'bg-slate-50/70'
            : isPlayable
            ? 'bg-white hover:bg-brand-50 cursor-pointer'
            : 'bg-[#FCFBF8]'
        }`;

        if (isPlayable) {
          return (
            <button
              type="button"
              onClick={() => void handlePickAllianceSide(match.id, side)}
              className={cls}
              title={
                isWinner
                  ? `Click to undo Side ${side} win`
                  : `Click to crown Side ${side} as Champions`
              }
            >
              {sideBody}
            </button>
          );
        }
        return <div className={cls}>{sideBody}</div>;
      };

      return (
        <div className="w-full overflow-hidden rounded-xl border-2 border-amber-300 bg-white shadow-xs ring-1 ring-amber-200/70">
          <div className="flex items-center justify-between border-b border-amber-200 bg-amber-50/80 px-3 py-1.5 text-[11px] font-bold text-amber-950">
            <span>
              {half}v{slotTeamIds.length - half} Final
            </span>
            <span className={winningSide ? 'text-emerald-700' : 'text-amber-800'}>
              {winningSide ? `Side ${winningSide} Won ✓` : 'Pick Winning Side'}
            </span>
          </div>
          {renderAllianceSide('A', sideASlots)}
          <div className="border-y border-[#EFEAE0] bg-[#FAF8F4] py-0.5 text-center text-[10px] font-bold uppercase tracking-widest text-slate-400">
            VS
          </div>
          {renderAllianceSide('B', sideBSlots)}
        </div>
      );
    }

    const isRankedFinal = isFinalRound && slotTeamIds.length > 2;
    const showMatchHeader =
      activeIsCustomGroups ||
      activeTeamsPerMatch > 2 ||
      slotTeamIds.length > 2 ||
      selectionLimit > 1;
    // Multi-team Final picks in elimination order: 4th -> 3rd -> 2nd -> 1st
    const nextPlaceToPick = isRankedFinal
      ? slotTeamIds.length - winnerIds.length
      : winnerIds.length + 1;

    return (
      <div
        className={`w-full overflow-hidden rounded-xl border shadow-2xs transition ${
          isFinalRound
            ? 'border-amber-300 ring-1 ring-amber-200/70'
            : matchComplete && !match.isBye
            ? 'border-emerald-200'
            : isPlayable
            ? 'border-brand-200 shadow-xs'
            : 'border-[#E7E2D8]'
        }`}
      >
        {showMatchHeader && (
          <div className="flex items-center justify-between border-b border-[#EFEAE0] bg-[#FAF8F4] px-3 py-1.5 text-[11px] font-semibold text-slate-600">
            <span>{isFinalRound ? 'Final Game' : `Game ${match.matchIndex + 1}`}</span>
            <span className={matchComplete ? 'text-emerald-700' : 'text-slate-500'}>
              {matchComplete
                ? isRankedFinal
                  ? 'All Placed ✓'
                  : 'Done ✓'
                : isRankedFinal
                ? `Pick ${formatOrdinalPlace(nextPlaceToPick)} Place`
                : selectionLimit > 1
                ? `Pick Top ${selectionLimit} (${winnerIds.length}/${selectionLimit})`
                : 'Pick Winner'}
            </span>
          </div>
        )}

        <div className="divide-y divide-[#EFEAE0]">
          {slotTeamIds.map((slotTeamId, slotIdx) => {
            const team = slotTeamId ? teamMap.get(slotTeamId) ?? null : null;
            const winnerRankIdx = team ? winnerIds.indexOf(team.id) : -1;
            const isWinner = winnerRankIdx !== -1;
            const placeNumber = isRankedFinal
              ? slotTeamIds.length - winnerRankIdx
              : winnerRankIdx + 1;
            const isEliminated = Boolean(
              team && matchComplete && !isWinner && !isRankedFinal
            );
            const isByeSlot = match.isBye && !team;
            const canPickThisSlot =
              isPlayable &&
              Boolean(team) &&
              (isWinner || selectionLimit === 1 || winnerIds.length < selectionLimit);

            const baseClasses =
              'group flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition';

            let stateClasses = 'bg-white text-slate-800';
            if (isWinner) {
              if (isRankedFinal) {
                if (placeNumber === 1) {
                  stateClasses = 'bg-amber-50 text-amber-950 font-bold';
                } else if (placeNumber === 2) {
                  stateClasses = 'bg-slate-100/90 text-slate-900 font-bold';
                } else if (placeNumber === 3) {
                  stateClasses = 'bg-orange-50/90 text-orange-950 font-semibold';
                } else {
                  stateClasses = 'bg-sky-50/70 text-sky-950 font-semibold';
                }
              } else {
                stateClasses = isFinalRound
                  ? 'bg-amber-50 text-amber-950 font-bold'
                  : 'bg-emerald-50 text-emerald-950 font-bold';
              }
            } else if (isEliminated) {
              stateClasses = 'bg-slate-50/70 text-slate-400 line-through';
            } else if (isByeSlot) {
              stateClasses = 'bg-slate-50/70 text-slate-400 italic';
            } else if (!team) {
              stateClasses = 'bg-[#FCFBF8] text-slate-400';
            } else if (canPickThisSlot) {
              stateClasses = 'bg-white text-slate-900 hover:bg-brand-50 cursor-pointer';
            }

            const seedBadgeClass = isWinner
              ? isRankedFinal
                ? placeNumber === 1
                  ? 'bg-amber-400 text-white'
                  : placeNumber === 2
                  ? 'bg-slate-500 text-white'
                  : placeNumber === 3
                  ? 'bg-orange-500 text-white'
                  : 'bg-sky-600 text-white'
                : isFinalRound
                ? 'bg-amber-400 text-white'
                : 'bg-emerald-600 text-white'
              : 'bg-[#EFEAE0] text-slate-600';

            const content = (
              <>
                <div className="flex min-w-0 items-center gap-2">
                  {team ? (
                    <>
                      <span
                        className={`inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${seedBadgeClass}`}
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
                    isRankedFinal ? (
                      <span
                        className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                          placeNumber === 1
                            ? 'bg-amber-400 text-white'
                            : placeNumber === 2
                            ? 'bg-slate-600 text-white'
                            : placeNumber === 3
                            ? 'bg-orange-500 text-white'
                            : 'bg-sky-600 text-white'
                        }`}
                      >
                        {placeNumber === 1
                          ? '🥇 '
                          : placeNumber === 2
                          ? '🥈 '
                          : placeNumber === 3
                          ? '🥉 '
                          : ''}
                        {formatOrdinalPlace(placeNumber)}
                      </span>
                    ) : isFinalRound ? (
                      <Crown className="h-4 w-4 text-amber-500" />
                    ) : selectionLimit > 1 ? (
                      <span className="inline-flex items-center gap-0.5 rounded-md bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                        {formatOrdinalPlace(placeNumber)}
                      </span>
                    ) : (
                      <Check className="h-4 w-4 text-emerald-600" />
                    )
                  ) : canPickThisSlot && team ? (
                    <span className="hidden rounded-md bg-brand-700 px-1.5 py-0.5 text-[10px] font-bold text-white group-hover:inline-block">
                      {isRankedFinal
                        ? formatOrdinalPlace(nextPlaceToPick)
                        : selectionLimit > 1
                        ? 'Advance'
                        : 'Win'}
                    </span>
                  ) : null}
                </div>
              </>
            );

            if (canPickThisSlot && team) {
              return (
                <button
                  key={slotIdx}
                  type="button"
                  onClick={() => void handlePickWinner(match.id, team.id)}
                  title={
                    isWinner
                      ? `Click to undo ${team.name} (${formatOrdinalPlace(placeNumber)})`
                      : isRankedFinal
                      ? `Click to assign ${formatOrdinalPlace(nextPlaceToPick)} place to ${team.name}`
                      : `Click to advance ${team.name}`
                  }
                  className={`${baseClasses} ${stateClasses}`}
                >
                  {content}
                </button>
              );
            }

            return (
              <div key={slotIdx} className={`${baseClasses} ${stateClasses}`}>
                {content}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div
      className={
        isPresenterMode
          ? 'fixed inset-0 z-50 overflow-auto bg-[#FAF8F4] p-4 sm:p-6'
          : 'space-y-4'
      }
    >
      {/* Back to List Bar */}
      {!isPresenterMode && (
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onNavigateTournament('list', null)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6CFC2] bg-white px-3.5 py-2 text-xs font-bold text-slate-700 shadow-2xs transition hover:bg-[#FAF8F4]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Tournaments
          </button>

          {isAdminAuthenticated && (
            <button
              type="button"
              onClick={() => onNavigateTournament('create', null)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-bold text-brand-800 transition hover:bg-brand-100"
            >
              <Plus className="h-3.5 w-3.5" />
              New Tournament
            </button>
          )}
        </div>
      )}

      {/* Bracket Header & Controls */}
      <div className="rounded-2xl border border-[#E7E2D8] bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-amber-100 to-gold-200 text-amber-800 ring-1 ring-amber-300/60">
              <Trophy className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-2xl font-bold text-brand-900">
                  {activeTournament.title}
                </h1>
                <span className="rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-bold text-brand-800">
                  {activeFormatBadge}
                </span>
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
                  ? 'Click any winning team to advance them automatically to the next round.'
                  : 'Follow the live tournament bracket! Refresh anytime for the latest results.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void handleRefresh()}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#D6CFC2] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-[#FAF8F4] disabled:opacity-60"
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
              onClick={() => void handleCopyLink(activeTournament.id)}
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

            {isAdminAuthenticated ? (
              <button
                type="button"
                onClick={() => onNavigateTournament('edit', activeTournament.id)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-bold text-brand-800 transition hover:bg-brand-100"
              >
                <Users className="h-3.5 w-3.5" />
                Edit Teams
              </button>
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

      {/* Champion & Final Podium Banner */}
      {(championTeam || allianceWinningTeams.length > 0) && (
        <div className="relative overflow-hidden rounded-2xl border-2 border-amber-300 bg-gradient-to-r from-amber-50 via-gold-50 to-amber-50 p-5 shadow-sm">
          <div className="flex flex-col items-center justify-between gap-4 sm:flex-row">
            <div className="flex flex-col items-center gap-3 text-center sm:flex-row sm:text-left">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 to-amber-500 text-white shadow-md">
                <Crown className="h-7 w-7" />
              </div>
              <div>
                <div className="text-xs font-bold uppercase tracking-widest text-amber-800">
                  {allianceWinningTeams.length > 0
                    ? `Side ${allianceOutcome?.winningSide} · Tournament Champions`
                    : '1st Place · Tournament Champion'}
                </div>
                <div className="mt-0.5 font-display text-2xl font-bold text-brand-900 sm:text-3xl">
                  🏆{' '}
                  {allianceWinningTeams.length > 0
                    ? allianceWinningTeams.map((t) => t.name).join(' · ')
                    : championTeam?.name}
                </div>
              </div>
            </div>
            {allianceWinningTeams.length === 0 &&
            finalStandingsTeams.slice(1).some(Boolean) ? (
              <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-end">
                {finalStandingsTeams.slice(1).map((team, idx) => {
                  if (!team) return null;
                  const place = idx + 2;
                  const medal = place === 2 ? '🥈' : place === 3 ? '🥉' : `#${place}`;
                  return (
                    <span
                      key={team.id}
                      className="inline-flex items-center gap-1.5 rounded-full bg-white/90 px-3 py-1 text-xs font-bold text-slate-800 ring-1 ring-amber-200"
                    >
                      <span>{medal}</span>
                      <span className="text-slate-500">{formatOrdinalPlace(place)}:</span>
                      <span>{team.name}</span>
                    </span>
                  );
                })}
              </div>
            ) : (
              <span className="rounded-full bg-white/80 px-3 py-1 text-xs font-bold text-amber-900 ring-1 ring-amber-300">
                Winner of {activeTournament.title}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Main Bracket Canvas */}
      <div className="rounded-2xl border border-[#E7E2D8] bg-white shadow-xs">
        {isAdminAuthenticated && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EFEAE0] bg-[#FAF8F4] px-5 py-2.5 text-xs text-slate-600">
            <span>
              <strong className="text-brand-800">Admin Mode:</strong> Click a team in any match to
              mark them as the winner and advance them automatically. Click a winner again to undo.
            </span>
            <button
              type="button"
              onClick={() => void handleResetBracket(activeTournament)}
              className="inline-flex items-center gap-1 font-semibold text-slate-500 transition hover:text-brand-700"
            >
              <RotateCcw className="h-3 w-3" />
              Reset Winners
            </button>
          </div>
        )}

        {/* MOBILE / TABLET VIEW (< lg): Sideways (Left-to-Right) Scrollable Bracket */}
        <div className="overflow-x-auto p-5 sm:p-6 lg:hidden">
          <div className="inline-flex min-w-full items-stretch gap-8 pb-2">
            {rounds.map((roundMatches, roundIdx) => {
              const isFinalRound = roundIdx === totalRounds - 1;
              const roundLabel = getRoundLabel(
                roundIdx,
                totalRounds,
                activeTeamsPerMatch,
                activeIsCustomGroups
              );
              const roundSub = getRoundSubtitle(
                roundIdx,
                totalRounds,
                activeTeamsPerMatch,
                roundMatches,
                activeIsCustomGroups
              );
              const playableMatches = roundMatches.filter((m) => !m.isBye);
              const completedCount = playableMatches.filter((m) =>
                isMatchComplete(m, isFinalRound)
              ).length;

              return (
                <div key={roundIdx} className="flex w-64 shrink-0 flex-col">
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
                        <>
                          {' '}
                          · {completedCount}/{playableMatches.length} done
                        </>
                      )}
                    </div>
                  </div>

                  <div
                    className="flex flex-1 flex-col justify-around gap-4"
                    style={{ minHeight: `${bracketMinHeightPx}px` }}
                  >
                    {roundMatches.map((match) => (
                      <div key={match.id} className="relative flex items-center">
                        {roundIdx > 0 && (
                          <div
                            className="pointer-events-none absolute -left-4 top-1/2 h-px w-4 bg-[#D6CFC2]"
                            aria-hidden="true"
                          />
                        )}
                        {renderMatchCard(match, roundIdx)}
                        {!isFinalRound && (
                          <div
                            className="pointer-events-none absolute -right-4 top-1/2 h-px w-4 bg-[#D6CFC2]"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}

            {/* Final Standings / Podium Column (Mobile sideways) */}
            {totalRounds > 0 && (
              <div className="flex w-60 shrink-0 flex-col">
                <div className="mb-4 rounded-xl border border-amber-300 bg-gradient-to-r from-amber-50 to-gold-50 px-3.5 py-2 text-center text-amber-950">
                  <div className="flex items-center justify-center gap-1.5 text-xs font-bold uppercase tracking-wider">
                    <Crown className="h-3.5 w-3.5 text-amber-600" />
                    {showFullPodium ? 'Final Standings' : 'Champion'}
                  </div>
                  <div className="mt-0.5 text-[11px] font-medium text-amber-800/80">
                    {showFullPodium
                      ? `1st – ${formatOrdinalPlace(finalSlotCount)} Place 🏆`
                      : '1st Place 🏆'}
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
                    {showFullPodium ? (
                      <div className="w-full overflow-hidden rounded-2xl border-2 border-amber-300 bg-white shadow-sm">
                        <div className="divide-y divide-[#EFEAE0]">
                          {Array.from({ length: finalSlotCount }, (_, idx) => {
                            const place = idx + 1;
                            const placedTeam = finalStandingsTeams[idx] ?? null;
                            const medal =
                              place === 1
                                ? '🥇'
                                : place === 2
                                ? '🥈'
                                : place === 3
                                ? '🥉'
                                : `#${place}`;
                            const rowBg =
                              placedTeam && place === 1
                                ? 'bg-amber-50/90'
                                : placedTeam && place === 2
                                ? 'bg-slate-50'
                                : placedTeam && place === 3
                                ? 'bg-orange-50/60'
                                : 'bg-white';
                            return (
                              <div
                                key={place}
                                className={`flex items-center gap-2.5 px-3.5 py-2.5 ${rowBg}`}
                              >
                                <span className="text-base leading-none">{medal}</span>
                                <div className="min-w-0 flex-1">
                                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                    {formatOrdinalPlace(place)} Place
                                  </div>
                                  <div
                                    className={`truncate text-sm ${
                                      placedTeam
                                        ? place === 1
                                          ? 'font-display font-bold text-brand-900'
                                          : 'font-semibold text-slate-800'
                                        : 'text-slate-400'
                                    }`}
                                  >
                                    {placedTeam ? placedTeam.name : 'TBD'}
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    ) : (
                      <div
                        className={`w-full rounded-2xl border-2 p-4 text-center transition ${
                          championTeam || allianceWinningTeams.length > 0
                            ? 'border-amber-400 bg-gradient-to-b from-amber-50 to-white shadow-md'
                            : 'border-dashed border-[#D6CFC2] bg-[#FCFBF8]'
                        }`}
                      >
                        <Trophy
                          className={`mx-auto h-8 w-8 ${
                            championTeam || allianceWinningTeams.length > 0
                              ? 'text-amber-500'
                              : 'text-slate-300'
                          }`}
                        />
                        <div
                          className={`mt-2 font-display text-lg font-bold ${
                            championTeam || allianceWinningTeams.length > 0
                              ? 'text-brand-900'
                              : 'text-slate-400'
                          }`}
                        >
                          {allianceWinningTeams.length > 0
                            ? allianceWinningTeams.map((t) => t.name).join(', ')
                            : championTeam
                            ? championTeam.name
                            : 'TBD'}
                        </div>
                        <div className="mt-0.5 text-[11px] font-medium text-slate-500">
                          {allianceWinningTeams.length > 0
                            ? `Side ${allianceOutcome?.winningSide} Champions!`
                            : championTeam
                            ? `Seed #${championTeam.seed} Champion!`
                            : 'Awaiting Final winner'}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* DESKTOP VIEW (>= lg): Bottom-to-Top Pyramid Bracket (Round 1 at bottom -> Champion at top) */}
        <div className="hidden overflow-x-auto p-6 lg:block">
          <div className="mx-auto flex min-w-fit flex-col items-stretch gap-6">
            {/* Peak: Champion / Final Standings at the very top */}
            {totalRounds > 0 && (
              <div className="flex flex-col items-center">
                {showFullPodium ? (
                  <div className="w-full max-w-2xl overflow-hidden rounded-2xl border-2 border-amber-300 bg-white shadow-sm">
                    <div className="flex items-center justify-center gap-1.5 border-b border-amber-200 bg-gradient-to-r from-amber-50 via-gold-50 to-amber-50 px-4 py-2 text-xs font-bold uppercase tracking-wider text-amber-950">
                      <Crown className="h-4 w-4 text-amber-600" />
                      Final Standings (1st – {formatOrdinalPlace(finalSlotCount)} Place)
                    </div>
                    <div
                      className="grid divide-x divide-[#EFEAE0]"
                      style={{
                        gridTemplateColumns: `repeat(${finalSlotCount}, minmax(0, 1fr))`,
                      }}
                    >
                      {Array.from({ length: finalSlotCount }, (_, idx) => {
                        const place = idx + 1;
                        const placedTeam = finalStandingsTeams[idx] ?? null;
                        const medal =
                          place === 1
                            ? '🥇'
                            : place === 2
                            ? '🥈'
                            : place === 3
                            ? '🥉'
                            : `#${place}`;
                        const colBg =
                          placedTeam && place === 1
                            ? 'bg-amber-50/90'
                            : placedTeam && place === 2
                            ? 'bg-slate-50'
                            : placedTeam && place === 3
                            ? 'bg-orange-50/60'
                            : 'bg-white';
                        return (
                          <div
                            key={place}
                            className={`flex flex-col items-center px-3 py-3 text-center ${colBg}`}
                          >
                            <span className="text-lg leading-none">{medal}</span>
                            <div className="mt-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              {formatOrdinalPlace(place)} Place
                            </div>
                            <div
                              className={`mt-0.5 w-full truncate text-sm ${
                                placedTeam
                                  ? place === 1
                                    ? 'font-display font-bold text-brand-900'
                                    : 'font-semibold text-slate-800'
                                  : 'text-slate-400'
                              }`}
                            >
                              {placedTeam ? placedTeam.name : 'TBD'}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div
                    className={`min-w-64 max-w-md rounded-2xl border-2 px-5 py-4 text-center transition ${
                      championTeam || allianceWinningTeams.length > 0
                        ? 'border-amber-400 bg-gradient-to-b from-amber-50 to-white shadow-md'
                        : 'border-dashed border-[#D6CFC2] bg-[#FCFBF8]'
                    }`}
                  >
                    <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-800">
                      <Crown className="h-3.5 w-3.5 text-amber-600" />
                      {isAllianceFinal ? 'Champions' : 'Champion'}
                    </div>
                    <Trophy
                      className={`mx-auto mt-1.5 h-7 w-7 ${
                        championTeam || allianceWinningTeams.length > 0
                          ? 'text-amber-500'
                          : 'text-slate-300'
                      }`}
                    />
                    <div
                      className={`mt-1 font-display text-lg font-bold ${
                        championTeam || allianceWinningTeams.length > 0
                          ? 'text-brand-900'
                          : 'text-slate-400'
                      }`}
                    >
                      {allianceWinningTeams.length > 0
                        ? allianceWinningTeams.map((t) => t.name).join(' · ')
                        : championTeam
                        ? championTeam.name
                        : 'TBD'}
                    </div>
                  </div>
                )}
                {/* Vertical connector down from Champion to Final */}
                <div className="h-5 w-0.5 bg-amber-300" aria-hidden="true" />
              </div>
            )}

            {/* Reversed Round Tiers: Final near top -> Semifinals -> ... -> Round 1 at bottom */}
            {[...rounds].reverse().map((roundMatches, revIdx) => {
              const roundIdx = totalRounds - 1 - revIdx;
              const isFinalRound = roundIdx === totalRounds - 1;
              const isFirstRound = roundIdx === 0;
              const roundLabel = getRoundLabel(
                roundIdx,
                totalRounds,
                activeTeamsPerMatch,
                activeIsCustomGroups
              );
              const roundSub = getRoundSubtitle(
                roundIdx,
                totalRounds,
                activeTeamsPerMatch,
                roundMatches,
                activeIsCustomGroups
              );
              const playableMatches = roundMatches.filter((m) => !m.isBye);
              const completedCount = playableMatches.filter((m) =>
                isMatchComplete(m, isFinalRound)
              ).length;
              const cardWidthClass = roundMatches.length >= 6 ? 'w-56' : 'w-64';

              return (
                <div key={roundIdx} className="flex flex-col items-stretch">
                  {/* Centered Round Pill Divider */}
                  <div className="mb-3 flex items-center gap-3">
                    <div className="h-px flex-1 bg-[#EFEAE0]" />
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1 text-xs font-bold uppercase tracking-wider ${
                        isFinalRound
                          ? 'border-amber-300 bg-amber-50 text-amber-950'
                          : 'border-[#E7E2D8] bg-[#FAF8F4] text-slate-700'
                      }`}
                    >
                      {isFinalRound && <Trophy className="h-3.5 w-3.5 text-amber-600" />}
                      {roundLabel}
                      <span className="font-medium normal-case tracking-normal text-slate-500">
                        · {roundSub}
                        {playableMatches.length > 0 &&
                          ` · ${completedCount}/${playableMatches.length} done`}
                      </span>
                    </span>
                    <div className="h-px flex-1 bg-[#EFEAE0]" />
                  </div>

                  {/* Matches Row (evenly distributed horizontally across the tier) */}
                  <div className="flex items-start justify-around gap-4">
                    {roundMatches.map((match) => (
                      <div
                        key={match.id}
                        className={`relative flex shrink-0 flex-col items-center ${cardWidthClass}`}
                      >
                        {/* Upward stem connecting to next round above */}
                        {!isFinalRound && (
                          <div
                            className="h-4 w-px bg-[#D6CFC2]"
                            aria-hidden="true"
                          />
                        )}

                        {renderMatchCard(match, roundIdx)}

                        {/* Downward stem connecting from previous round below */}
                        {!isFirstRound && (
                          <div
                            className="h-4 w-px bg-[#D6CFC2]"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
