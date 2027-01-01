import type { TournamentMatch, TournamentTeam } from '../types';

export const MAX_TOURNAMENT_TEAMS = 64;

/**
 * Smallest power of 2 >= max(2, teamCount), capped at 64.
 */
export function getBracketSize(teamCount: number): number {
  const clamped = Math.min(MAX_TOURNAMENT_TEAMS, Math.max(2, teamCount));
  let size = 2;
  while (size < clamped) {
    size *= 2;
  }
  return size;
}

/**
 * Standard tournament seed ordering so top seeds only meet in later rounds
 * and BYEs always pair against the highest seeds.
 * e.g., size 8 -> [1, 8, 4, 5, 2, 7, 3, 6]
 */
export function buildSeedOrder(bracketSize: number): number[] {
  let order = [1, 2];
  while (order.length < bracketSize) {
    const nextSize = order.length * 2;
    const expanded: number[] = [];
    for (const seed of order) {
      expanded.push(seed, nextSize + 1 - seed);
    }
    order = expanded;
  }
  return order;
}

/**
 * Human-friendly label for each round column.
 */
export function getRoundLabel(roundIndex: number, totalRounds: number): string {
  const fromEnd = totalRounds - roundIndex;
  if (fromEnd === 1) return 'Final';
  if (fromEnd === 2) return 'Semifinals';
  if (fromEnd === 3) return 'Quarterfinals';
  if (fromEnd === 4) return 'Round of 16';
  if (fromEnd === 5) return 'Round of 32';
  if (fromEnd === 6) return 'Round of 64';
  return `Round ${roundIndex + 1}`;
}

export function getRoundSubtitle(roundIndex: number, totalRounds: number): string {
  const fromEnd = totalRounds - roundIndex;
  if (fromEnd === 1) return 'Championship';
  if (fromEnd === 2) return 'Round of 4';
  if (fromEnd === 3) return 'Round of 8';
  const teamsInRound = Math.pow(2, fromEnd);
  return `${teamsInRound} Teams`;
}

/**
 * Generates a complete single-elimination bracket for 2..64 teams,
 * automatically advancing any Round 1 BYEs into Round 2.
 */
export function generateBracketMatches(teams: TournamentTeam[]): TournamentMatch[] {
  if (teams.length < 2) return [];

  const sortedTeams = [...teams]
    .slice(0, MAX_TOURNAMENT_TEAMS)
    .sort((a, b) => a.seed - b.seed);
  const bracketSize = getBracketSize(sortedTeams.length);
  const totalRounds = Math.log2(bracketSize);
  const seedOrder = buildSeedOrder(bracketSize);

  const matches: TournamentMatch[] = [];

  for (let r = 0; r < totalRounds; r++) {
    const matchCount = bracketSize / Math.pow(2, r + 1);
    for (let m = 0; m < matchCount; m++) {
      matches.push({
        id: `r${r}-m${m}`,
        roundIndex: r,
        matchIndex: m,
        teamAId: null,
        teamBId: null,
        winnerId: null,
      });
    }
  }

  const byKey = new Map<string, TournamentMatch>(
    matches.map((match) => [`${match.roundIndex}-${match.matchIndex}`, match])
  );

  // Fill Round 0 pairs using standard seeding
  const firstRoundMatchCount = bracketSize / 2;
  for (let m = 0; m < firstRoundMatchCount; m++) {
    const seedA = seedOrder[m * 2];
    const seedB = seedOrder[m * 2 + 1];
    const teamA = sortedTeams[seedA - 1] ?? null;
    const teamB = sortedTeams[seedB - 1] ?? null;
    const match = byKey.get(`0-${m}`)!;
    match.teamAId = teamA?.id ?? null;
    match.teamBId = teamB?.id ?? null;

    // Auto-advance BYEs into Round 1
    if (Boolean(match.teamAId) !== Boolean(match.teamBId)) {
      const autoWinner = match.teamAId ?? match.teamBId;
      match.winnerId = autoWinner;
      match.isBye = true;

      if (totalRounds > 1) {
        const nextMatch = byKey.get(`1-${Math.floor(m / 2)}`);
        if (nextMatch) {
          if (m % 2 === 0) {
            nextMatch.teamAId = autoWinner;
          } else {
            nextMatch.teamBId = autoWinner;
          }
        }
      }
    }
  }

  return matches;
}

/**
 * Selects (or toggles off) the winner of a match and cascades updates
 * into all downstream rounds while safely clearing any invalidated future wins.
 */
export function selectMatchWinner(
  matches: TournamentMatch[],
  matchId: string,
  chosenTeamId: string
): TournamentMatch[] {
  const cloned = matches.map((m) => ({ ...m }));
  const byKey = new Map<string, TournamentMatch>(
    cloned.map((m) => [`${m.roundIndex}-${m.matchIndex}`, m])
  );

  const target = cloned.find((m) => m.id === matchId);
  if (!target || target.isBye) return cloned;

  // Require both teams to be present before deciding a winner (unless undoing)
  const isValidParticipant =
    chosenTeamId === target.teamAId || chosenTeamId === target.teamBId;
  if (!isValidParticipant) return cloned;
  if (!target.teamAId || !target.teamBId) return cloned;

  // Clicking the current winner toggles it off (undo)
  const nextWinnerId = target.winnerId === chosenTeamId ? null : chosenTeamId;
  if (target.winnerId === nextWinnerId) return cloned;

  target.winnerId = nextWinnerId;

  // Cascade forward into subsequent rounds
  let curRound = target.roundIndex;
  let curMatchIdx = target.matchIndex;
  let propagatedWinner: string | null = nextWinnerId;

  while (true) {
    const nextRound = curRound + 1;
    const nextMatchIdx = Math.floor(curMatchIdx / 2);
    const nextMatch = byKey.get(`${nextRound}-${nextMatchIdx}`);
    if (!nextMatch) break;

    const isSlotA = curMatchIdx % 2 === 0;
    const prevSlotTeam = isSlotA ? nextMatch.teamAId : nextMatch.teamBId;

    if (isSlotA) {
      nextMatch.teamAId = propagatedWinner;
    } else {
      nextMatch.teamBId = propagatedWinner;
    }

    // If the next match had already decided a winner that was the replaced/removed team
    // (or if one of the teams is now missing), clear that downstream winner and keep cascading.
    if (
      nextMatch.winnerId &&
      (nextMatch.winnerId === prevSlotTeam ||
        !nextMatch.teamAId ||
        !nextMatch.teamBId)
    ) {
      nextMatch.winnerId = null;
      curRound = nextRound;
      curMatchIdx = nextMatchIdx;
      propagatedWinner = null;
    } else {
      break;
    }
  }

  return cloned;
}

/**
 * Returns the tournament champion team ID if the Final match has a winner.
 */
export function getTournamentChampionId(matches: TournamentMatch[]): string | null {
  if (matches.length === 0) return null;
  const maxRound = Math.max(...matches.map((m) => m.roundIndex));
  const finalMatch = matches.find((m) => m.roundIndex === maxRound);
  return finalMatch?.winnerId ?? null;
}

/**
 * Groups matches into rounds ordered [Round 0, Round 1, ..., Final].
 */
export function groupMatchesByRound(matches: TournamentMatch[]): TournamentMatch[][] {
  if (matches.length === 0) return [];
  const maxRound = Math.max(...matches.map((m) => m.roundIndex));
  const rounds: TournamentMatch[][] = [];
  for (let r = 0; r <= maxRound; r++) {
    rounds.push(
      matches
        .filter((m) => m.roundIndex === r)
        .sort((a, b) => a.matchIndex - b.matchIndex)
    );
  }
  return rounds;
}

/**
 * Shuffles an array of teams (Fisher-Yates) and reassigns 1-based seeds.
 */
export function shuffleTeams(teams: TournamentTeam[]): TournamentTeam[] {
  const copy = teams.map((t) => ({ ...t }));
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.map((t, idx) => ({ ...t, seed: idx + 1 }));
}
