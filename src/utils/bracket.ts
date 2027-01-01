import type {
  TournamentMatch,
  TournamentMatchFeedTarget,
  TournamentTeam,
} from '../types';

export const MAX_TOURNAMENT_TEAMS = 64;

/**
 * Smallest power of 2 >= max(2, teamCount), capped at 64 (used for classic 1v1 brackets).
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
 * Backward-compatible accessor for all team slots in a match (2, 3, or 4 slots).
 */
export function getMatchTeamIds(match: TournamentMatch): (string | null)[] {
  if (Array.isArray(match.teamIds) && match.teamIds.length > 0) {
    return match.teamIds;
  }
  return [match.teamAId, match.teamBId];
}

/**
 * Backward-compatible accessor for all winning team IDs in a match.
 */
export function getMatchWinnerIds(match: TournamentMatch): string[] {
  if (Array.isArray(match.winnerIds)) {
    return match.winnerIds;
  }
  return match.winnerId ? [match.winnerId] : [];
}

/**
 * Number of teams advancing from this match (1 default, or 2 for Top-2 multi-team games).
 */
export function getMatchAdvancersCount(match: TournamentMatch): number {
  return typeof match.advancersCount === 'number' && match.advancersCount >= 1
    ? match.advancersCount
    : 1;
}

/**
 * Number of teams to rank/select in this match:
 * - Non-final matches: advancersCount (1 default, or 2 for Top-2 multi-team games)
 * - Multi-team Final (3 or 4 teams): all slots (so 1st, 2nd, 3rd, 4th place can all be picked)
 */
export function getMatchSelectionLimit(
  match: TournamentMatch,
  isFinalRound: boolean
): number {
  const slotCount = getMatchTeamIds(match).length;
  if (isFinalRound && slotCount > 2) {
    return slotCount;
  }
  return getMatchAdvancersCount(match);
}

/**
 * Formats 1 -> "1st", 2 -> "2nd", 3 -> "3rd", 4 -> "4th".
 */
export function formatOrdinalPlace(rank: number): string {
  if (rank === 1) return '1st';
  if (rank === 2) return '2nd';
  if (rank === 3) return '3rd';
  return `${rank}th`;
}

/**
 * True when all required winners/placements for this match have been selected (or it's a BYE).
 */
export function isMatchComplete(
  match: TournamentMatch,
  isFinalRound = false
): boolean {
  if (match.isBye) return true;
  const limit = getMatchSelectionLimit(match, isFinalRound);
  return getMatchWinnerIds(match).length >= limit;
}

function syncLegacyMatchFields(match: TournamentMatch, isFinalRound = false): void {
  const teamIds = getMatchTeamIds(match);
  const winnerIds = getMatchWinnerIds(match);
  match.teamIds = teamIds;
  match.winnerIds = winnerIds;
  match.teamAId = teamIds[0] ?? null;
  match.teamBId = teamIds[1] ?? null;
  // For multi-team Finals, picks go from last place up to 1st (4th -> 3rd -> 2nd -> 1st),
  // so the 1st-place champion is the final pick (index teamIds.length - 1).
  if (isFinalRound && teamIds.length > 2) {
    match.winnerId =
      winnerIds.length >= teamIds.length ? winnerIds[teamIds.length - 1] ?? null : null;
  } else {
    match.winnerId = winnerIds[0] ?? null;
  }
}

/**
 * Human-friendly label for each round column.
 */
export function getRoundLabel(
  roundIndex: number,
  totalRounds: number,
  teamsPerMatch = 2
): string {
  const fromEnd = totalRounds - roundIndex;
  if (fromEnd === 1) return 'Final';
  if (fromEnd === 2) return 'Semifinals';
  if (fromEnd === 3) return 'Quarterfinals';
  if (teamsPerMatch === 2) {
    if (fromEnd === 4) return 'Round of 16';
    if (fromEnd === 5) return 'Round of 32';
    if (fromEnd === 6) return 'Round of 64';
  }
  return `Round ${roundIndex + 1}`;
}

export function getRoundSubtitle(
  roundIndex: number,
  totalRounds: number,
  teamsPerMatch = 2,
  roundMatches?: TournamentMatch[]
): string {
  const fromEnd = totalRounds - roundIndex;
  if (fromEnd === 1) {
    if (teamsPerMatch > 2 && roundMatches?.[0]) {
      const slots = getMatchTeamIds(roundMatches[0]).length;
      return `${slots}-Team Final`;
    }
    return 'Championship';
  }
  if (teamsPerMatch === 2) {
    if (fromEnd === 2) return 'Round of 4';
    if (fromEnd === 3) return 'Round of 8';
    const teamsInRound = Math.pow(2, fromEnd);
    return `${teamsInRound} Teams`;
  }
  const gameCount = roundMatches?.length ?? 0;
  return `${gameCount} ${gameCount === 1 ? 'Game' : 'Games'}`;
}

/**
 * Distributes `totalItems` evenly across `bucketCount` buckets (each bucket differs by at most 1).
 */
function buildBalancedCounts(totalItems: number, bucketCount: number): number[] {
  const base = Math.floor(totalItems / bucketCount);
  const remainder = totalItems % bucketCount;
  return Array.from({ length: bucketCount }, (_, i) => base + (i < remainder ? 1 : 0));
}

/**
 * Generates a single-elimination bracket for 2..64 teams supporting:
 * - 2 teams per match (classic seeded power-of-2 bracket with automatic BYEs)
 * - 3 or 4 teams per game (balanced multi-team tables with Top 1 or Top 2 advancing)
 */
export function generateBracketMatches(
  teams: TournamentTeam[],
  teamsPerMatch = 2,
  advancersPerMatch = 1
): TournamentMatch[] {
  if (teams.length < 2) return [];

  const k = [2, 3, 4].includes(teamsPerMatch) ? teamsPerMatch : 2;
  const adv = advancersPerMatch >= 1 && advancersPerMatch < k ? advancersPerMatch : 1;

  const sortedTeams = [...teams]
    .slice(0, MAX_TOURNAMENT_TEAMS)
    .sort((a, b) => a.seed - b.seed);

  // Classic 2-team power-of-2 bracket with standard seeding & automatic BYEs
  if (k === 2) {
    const bracketSize = getBracketSize(sortedTeams.length);
    const totalRounds = Math.log2(bracketSize);
    const seedOrder = buildSeedOrder(bracketSize);

    const matches: TournamentMatch[] = [];

    for (let r = 0; r < totalRounds; r++) {
      const matchCount = bracketSize / Math.pow(2, r + 1);
      for (let m = 0; m < matchCount; m++) {
        const feedsTo: TournamentMatchFeedTarget[] =
          r < totalRounds - 1
            ? [{ matchId: `r${r + 1}-m${Math.floor(m / 2)}`, slotIndex: m % 2 }]
            : [];
        matches.push({
          id: `r${r}-m${m}`,
          roundIndex: r,
          matchIndex: m,
          teamAId: null,
          teamBId: null,
          winnerId: null,
          teamIds: [null, null],
          winnerIds: [],
          advancersCount: 1,
          feedsTo,
        });
      }
    }

    const byKey = new Map<string, TournamentMatch>(
      matches.map((match) => [`${match.roundIndex}-${match.matchIndex}`, match])
    );

    const firstRoundMatchCount = bracketSize / 2;
    for (let m = 0; m < firstRoundMatchCount; m++) {
      const seedA = seedOrder[m * 2];
      const seedB = seedOrder[m * 2 + 1];
      const teamA = sortedTeams[seedA - 1] ?? null;
      const teamB = sortedTeams[seedB - 1] ?? null;
      const match = byKey.get(`0-${m}`)!;
      match.teamIds = [teamA?.id ?? null, teamB?.id ?? null];

      // Auto-advance BYEs into Round 1
      if (Boolean(teamA) !== Boolean(teamB)) {
        const autoWinner = teamA?.id ?? teamB?.id ?? null;
        if (autoWinner) {
          match.winnerIds = [autoWinner];
          match.isBye = true;

          if (totalRounds > 1) {
            const nextMatch = byKey.get(`1-${Math.floor(m / 2)}`);
            if (nextMatch) {
              const nextSlots = getMatchTeamIds(nextMatch);
              nextSlots[m % 2] = autoWinner;
              nextMatch.teamIds = nextSlots;
              syncLegacyMatchFields(nextMatch);
            }
          }
        }
      }
      syncLegacyMatchFields(match);
    }

    return matches;
  }

  // Multi-team game bracket (3 or 4 teams competing in one game, Top 1 or Top 2 advancing)
  const rounds: TournamentMatch[][] = [];

  // Round 0: distribute teams evenly using snake seeding so top seeds are spread across tables
  const totalTeams = sortedTeams.length;
  const round0GameCount = totalTeams <= k ? 1 : Math.ceil(totalTeams / k);
  const round0Buckets: string[][] = Array.from({ length: round0GameCount }, () => []);

  sortedTeams.forEach((team, index) => {
    const pass = Math.floor(index / round0GameCount);
    const posInPass = index % round0GameCount;
    const bucketIdx = pass % 2 === 0 ? posInPass : round0GameCount - 1 - posInPass;
    round0Buckets[bucketIdx].push(team.id);
  });

  const round0Matches: TournamentMatch[] = round0Buckets.map((teamIds, mIdx) => {
    const isFinal = round0GameCount === 1;
    const matchAdvancers = isFinal
      ? teamIds.length > 2
        ? teamIds.length
        : 1
      : Math.min(adv, Math.max(1, teamIds.length - 1));
    const match: TournamentMatch = {
      id: `r0-m${mIdx}`,
      roundIndex: 0,
      matchIndex: mIdx,
      teamAId: teamIds[0] ?? null,
      teamBId: teamIds[1] ?? null,
      winnerId: null,
      teamIds: [...teamIds],
      winnerIds: [],
      advancersCount: matchAdvancers,
      feedsTo: [],
    };
    syncLegacyMatchFields(match);
    return match;
  });

  rounds.push(round0Matches);

  // Build subsequent rounds until we reach a single Final match
  let roundIdx = 0;
  while (rounds[roundIdx].length > 1) {
    const prevRound = rounds[roundIdx];
    const totalAdvancing = prevRound.reduce(
      (sum, m) => sum + getMatchAdvancersCount(m),
      0
    );

    const nextRoundIdx = roundIdx + 1;
    const nextGameCount = totalAdvancing <= k ? 1 : Math.ceil(totalAdvancing / k);
    const nextSlotCounts = buildBalancedCounts(totalAdvancing, nextGameCount);

    const nextMatches: TournamentMatch[] = nextSlotCounts.map((slotCount, mIdx) => {
      const isFinal = nextGameCount === 1;
      const matchAdvancers = isFinal
        ? slotCount > 2
          ? slotCount
          : 1
        : Math.min(adv, Math.max(1, slotCount - 1));
      const match: TournamentMatch = {
        id: `r${nextRoundIdx}-m${mIdx}`,
        roundIndex: nextRoundIdx,
        matchIndex: mIdx,
        teamAId: null,
        teamBId: null,
        winnerId: null,
        teamIds: Array.from({ length: slotCount }, () => null),
        winnerIds: [],
        advancersCount: matchAdvancers,
        feedsTo: [],
      };
      syncLegacyMatchFields(match);
      return match;
    });

    // Wire feedsTo from prevRound -> nextMatches
    const nextFilledCounts = Array.from({ length: nextGameCount }, () => 0);

    const allocateSlot = (preferredGameIdx: number): TournamentMatchFeedTarget => {
      for (let offset = 0; offset < nextGameCount; offset++) {
        const candidateIdx = (preferredGameIdx + offset) % nextGameCount;
        if (nextFilledCounts[candidateIdx] < nextSlotCounts[candidateIdx]) {
          const slotIndex = nextFilledCounts[candidateIdx];
          nextFilledCounts[candidateIdx] += 1;
          return {
            matchId: nextMatches[candidateIdx].id,
            slotIndex,
          };
        }
      }
      // Fallback (should never happen since sum(nextSlotCounts) === totalAdvancing)
      return { matchId: nextMatches[0].id, slotIndex: 0 };
    };

    const maxAdvInPrev = Math.max(...prevRound.map((m) => getMatchAdvancersCount(m)));
    if (maxAdvInPrev === 1) {
      // Group adjacent games together into the next-round game
      prevRound.forEach((prevMatch, gIdx) => {
        const targetGameIdx = Math.min(
          nextGameCount - 1,
          Math.floor((gIdx * nextGameCount) / prevRound.length)
        );
        prevMatch.feedsTo = [allocateSlot(targetGameIdx)];
      });
    } else {
      // Criss-cross 1st and 2nd place advancers when 2+ next-round tables exist
      // so teams from the same table don't immediately rematch in the next round
      prevRound.forEach((prevMatch) => {
        prevMatch.feedsTo = [];
      });
      for (let rank = 0; rank < maxAdvInPrev; rank++) {
        prevRound.forEach((prevMatch, gIdx) => {
          if (rank < getMatchAdvancersCount(prevMatch)) {
            const preferredGameIdx =
              nextGameCount > 1
                ? (gIdx + rank) % nextGameCount
                : 0;
            prevMatch.feedsTo!.push(allocateSlot(preferredGameIdx));
          }
        });
      }
    }

    rounds.push(nextMatches);
    roundIdx = nextRoundIdx;
  }

  return rounds.flat();
}

function getFeedTargets(
  match: TournamentMatch,
  byKey: Map<string, TournamentMatch>
): TournamentMatchFeedTarget[] {
  if (Array.isArray(match.feedsTo)) {
    return match.feedsTo;
  }
  // Legacy 2-team fallback for tournaments saved before feedsTo existed
  const nextMatch = byKey.get(`${match.roundIndex + 1}-${Math.floor(match.matchIndex / 2)}`);
  if (!nextMatch) return [];
  return [{ matchId: nextMatch.id, slotIndex: match.matchIndex % 2 }];
}

/**
 * Selects (or toggles off) a winner in a match (2, 3, or 4 teams; 1 or 2 advancers)
 * and safely cascades updates into all downstream rounds.
 */
export function selectMatchWinner(
  matches: TournamentMatch[],
  matchId: string,
  chosenTeamId: string
): TournamentMatch[] {
  const cloned = matches.map((m) => ({
    ...m,
    teamIds: [...getMatchTeamIds(m)],
    winnerIds: [...getMatchWinnerIds(m)],
    feedsTo: Array.isArray(m.feedsTo) ? m.feedsTo.map((f) => ({ ...f })) : undefined,
  }));

  const byId = new Map<string, TournamentMatch>(cloned.map((m) => [m.id, m]));
  const byKey = new Map<string, TournamentMatch>(
    cloned.map((m) => [`${m.roundIndex}-${m.matchIndex}`, m])
  );

  const target = byId.get(matchId);
  if (!target || target.isBye) return cloned;

  const teamIds = getMatchTeamIds(target);
  if (!teamIds.includes(chosenTeamId)) return cloned;
  // Require every slot in the game to be filled before recording winners
  if (teamIds.some((id) => !id)) return cloned;

  const maxRound = Math.max(...cloned.map((m) => m.roundIndex));
  const isFinalRound = target.roundIndex === maxRound;
  const selectionLimit = getMatchSelectionLimit(target, isFinalRound);
  const currentWinners = getMatchWinnerIds(target);
  let nextWinners: string[];

  if (selectionLimit === 1) {
    // Clicking the current winner undoes it; clicking another team switches winner immediately
    nextWinners = currentWinners[0] === chosenTeamId ? [] : [chosenTeamId];
  } else {
    if (currentWinners.includes(chosenTeamId)) {
      // Undo this team's placement
      nextWinners = currentWinners.filter((id) => id !== chosenTeamId);
    } else if (currentWinners.length < selectionLimit) {
      nextWinners = [...currentWinners, chosenTeamId];
    } else {
      // Already at max selections: require clicking an existing ranked team to undo first
      return cloned;
    }
  }

  target.winnerIds = nextWinners;
  syncLegacyMatchFields(target, isFinalRound);

  // Cascade updates breadth-first into all downstream matches
  const queue: TournamentMatch[] = [target];
  while (queue.length > 0) {
    const src = queue.shift()!;
    const srcWinners = getMatchWinnerIds(src);
    const targets = getFeedTargets(src, byKey);

    targets.forEach((feed, rankIdx) => {
      const dest = byId.get(feed.matchId);
      if (!dest) return;

      const destSlots = getMatchTeamIds(dest);
      const prevTeam = destSlots[feed.slotIndex] ?? null;
      const nextTeam = srcWinners[rankIdx] ?? null;

      if (prevTeam === nextTeam) return;

      destSlots[feed.slotIndex] = nextTeam;
      dest.teamIds = destSlots;

      const destWinners = getMatchWinnerIds(dest);
      let destWinnersChanged = false;

      if (destSlots.some((id) => !id)) {
        if (destWinners.length > 0) {
          dest.winnerIds = [];
          destWinnersChanged = true;
        }
      } else if (prevTeam && destWinners.includes(prevTeam)) {
        dest.winnerIds = destWinners.filter((id) => id !== prevTeam);
        destWinnersChanged = true;
      }

      syncLegacyMatchFields(dest);
      if (destWinnersChanged) {
        queue.push(dest);
      }
    });
  }

  return cloned;
}

/**
 * Returns fixed-length Final placements ordered [1st, 2nd, 3rd, 4th] (with nulls for unpicked places).
 * - Multi-team Final (3 or 4 teams): selections are recorded from last place up (4th -> 3rd -> 2nd -> 1st).
 * - Classic 2-team Final: picking 1st automatically places the other finalist as 2nd.
 */
export function getFinalStandingsIds(matches: TournamentMatch[]): (string | null)[] {
  if (matches.length === 0) return [];
  const maxRound = Math.max(...matches.map((m) => m.roundIndex));
  const finalMatch = matches.find((m) => m.roundIndex === maxRound);
  if (!finalMatch) return [];
  const ranked = getMatchWinnerIds(finalMatch);
  const slots = getMatchTeamIds(finalMatch);

  if (slots.length > 2) {
    const standings: (string | null)[] = Array.from({ length: slots.length }, () => null);
    ranked.forEach((teamId, pickIdx) => {
      // pickIdx 0 -> last place (index slots.length - 1), ..., last pick -> 1st place (index 0)
      const placeIdx = slots.length - 1 - pickIdx;
      if (placeIdx >= 0 && placeIdx < slots.length) {
        standings[placeIdx] = teamId;
      }
    });
    return standings;
  }

  if (slots.length === 2 && ranked.length === 1) {
    const runnerUp = slots.find((id) => id && id !== ranked[0]) ?? null;
    return [ranked[0], runnerUp];
  }

  return [ranked[0] ?? null, null];
}

/**
 * Returns the tournament champion (1st place) team ID once decided.
 */
export function getTournamentChampionId(matches: TournamentMatch[]): string | null {
  return getFinalStandingsIds(matches)[0] ?? null;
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

/**
 * Human-readable bracket structure summary for the Create/Edit preview badge.
 */
export function describeBracketStructure(
  teamCount: number,
  teamsPerMatch = 2,
  advancersPerMatch = 1
): string | null {
  if (teamCount < 2) return null;

  if (teamsPerMatch === 2) {
    const size = getBracketSize(teamCount);
    const byes = size - teamCount;
    const firstRound = getRoundLabel(0, Math.log2(size), 2);
    return `${firstRound} (${size} slots${byes > 0 ? ` · ${byes} BYE${byes === 1 ? '' : 's'}` : ''})`;
  }

  const previewTeams: TournamentTeam[] = Array.from({ length: teamCount }, (_, i) => ({
    id: `p-${i}`,
    name: `T${i + 1}`,
    seed: i + 1,
  }));
  const previewMatches = generateBracketMatches(previewTeams, teamsPerMatch, advancersPerMatch);
  const rounds = groupMatchesByRound(previewMatches);

  const parts = rounds.map((roundMatches, idx) => {
    const isFinal = idx === rounds.length - 1;
    if (isFinal) {
      const slots = getMatchTeamIds(roundMatches[0]).length;
      return `${slots}-Team Final`;
    }
    return `${roundMatches.length} ${roundMatches.length === 1 ? 'Game' : 'Games'}`;
  });

  return parts.join(' → ');
}
