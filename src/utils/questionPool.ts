import { AreaDef, LevelDef, LevelDifficulty, Question } from '../types/game';

const USED_QUESTIONS_KEY = 'bok_mma_used_questions_v2';
const LEGACY_USED_QUESTIONS_KEY = 'bok_mma_used_questions_v1';

interface ScopeQuestionTracker {
  /** Question IDs already completed in the current cycle for this scope (in completion order). */
  usedIds: string[];
  /** Established order for this scope so that once all questions are exhausted, playback loops back in order from question #1. */
  cycleOrder: string[];
}

interface UsedQuestionStore {
  byScope: Record<string, ScopeQuestionTracker>;
  /** Global ordered list of answered question IDs across all regions. */
  globalUsedIds: string[];
}

export function shuffleArray<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function isAllTopicFilter(filter?: string): boolean {
  if (!filter) return true;
  const normalized = filter.trim().toLowerCase();
  return (
    normalized === 'all' ||
    normalized === 'semua' ||
    normalized === 'semua topik' ||
    normalized.startsWith('campuran & pengayaan')
  );
}

export function isChallengeHotsQuestion(q: Question): boolean {
  return (
    q.difficulty === 'sulit' &&
    (q.id.startsWith('demo-tantangan-') ||
      Boolean(
        q.tags?.some((t) => {
          const lower = t.toLowerCase();
          return lower === 'dimensi tantangan' || lower === 'hots';
        })
      ))
  );
}

export function isFinalChallengeArea(area: AreaDef, allAreas?: AreaDef[]): boolean {
  if (area.id === 'dimensi_tantangan') return true;
  if (area.levels.some((l) => l.id === 'dimensi_lv1' || l.monsterId === 'raja_matematika')) {
    return true;
  }
  if (allAreas && allAreas.length > 0) {
    const sorted = [...allAreas].sort((a, b) => a.order - b.order);
    const lastArea = sorted[sorted.length - 1];
    if (lastArea && lastArea.id === area.id && isAllTopicFilter(area.mathTopic)) {
      return true;
    }
  }
  return false;
}

export function isFinalChallengeLevel(
  area: AreaDef,
  level: LevelDef,
  isChallengeStage?: boolean
): boolean {
  return Boolean(
    isChallengeStage ||
      area.id === 'dimensi_tantangan' ||
      level.id === 'dimensi_lv1' ||
      level.monsterId === 'raja_matematika'
  );
}

export function formatDifficultyLabel(
  difficulty: LevelDifficulty,
  isChallenge = false
): string {
  if (isChallenge || difficulty === 'sedang_sulit') {
    return isChallenge ? 'Sedang & Sulit (Semua Bank Soal)' : 'Sedang & Sulit';
  }
  switch (difficulty) {
    case 'mudah':
      return 'Mudah';
    case 'sedang':
      return 'Sedang';
    case 'sulit':
      return 'Sulit';
    case 'campuran':
    default:
      return 'Campuran';
  }
}

export function getAreaQuestionBreakdown(
  questions: Question[],
  area: AreaDef,
  allAreas?: AreaDef[]
): {
  total: number;
  demoCount: number;
  teacherCount: number;
  isFinalChallenge: boolean;
} {
  const isFinalChallenge = isFinalChallengeArea(area, allAreas);
  let matching = questions.filter((q) => {
    if (isFinalChallenge) {
      return q.difficulty === 'sedang' || q.difficulty === 'sulit';
    }
    return isAllTopicFilter(area.mathTopic) || q.topic.toLowerCase() === area.mathTopic.toLowerCase();
  });

  if (!isFinalChallenge) {
    const nonChallenge = matching.filter((q) => !isChallengeHotsQuestion(q));
    if (nonChallenge.length > 0) {
      matching = nonChallenge;
    }
  }

  const demoCount = matching.filter((q) => Boolean(q.isDemo) || q.id.startsWith('demo-')).length;
  const teacherCount = matching.length - demoCount;

  return {
    total: matching.length,
    demoCount,
    teacherCount,
    isFinalChallenge,
  };
}

export function getLevelQuestionPools(
  allQuestions: Question[],
  area: AreaDef,
  level: LevelDef,
  isChallengeStage?: boolean
): {
  primaryPool: Question[];
  fallbackPool: Question[];
  isFinalChallenge: boolean;
} {
  const isFinalChallenge = isFinalChallengeLevel(area, level, isChallengeStage);

  const filterByIndicator = (pool: Question[]): Question[] => {
    if (!level.indicatorFilter) return pool;
    const matched = pool.filter((q) =>
      q.indicator.toLowerCase().includes(level.indicatorFilter!.toLowerCase())
    );
    return matched.length > 0 ? matched : pool;
  };

  // Final stage / Dimensi Tantangan (Raja Matematika):
  // Uses ALL questions in the bank (demo + teacher-added across all topics) with difficulty 'sedang' or 'sulit'.
  if (isFinalChallenge) {
    const basePool = filterByIndicator(allQuestions);
    const mediumAndHard = basePool.filter(
      (q) => q.difficulty === 'sedang' || q.difficulty === 'sulit'
    );
    return {
      primaryPool: mediumAndHard.length > 0 ? mediumAndHard : basePool,
      fallbackPool: [],
      isFinalChallenge: true,
    };
  }

  const topicPool = filterByIndicator(
    isAllTopicFilter(level.topicFilter)
      ? allQuestions
      : allQuestions.filter((q) => q.topic.toLowerCase() === level.topicFilter.toLowerCase())
  );

  if (level.difficulty === 'sedang_sulit') {
    const mediumAndHard = topicPool.filter(
      (q) => q.difficulty === 'sedang' || q.difficulty === 'sulit'
    );
    return {
      primaryPool: mediumAndHard.length > 0 ? mediumAndHard : topicPool,
      fallbackPool: [],
      isFinalChallenge: false,
    };
  }

  if (level.difficulty === 'sulit') {
    const hardPool = topicPool.filter((q) => q.difficulty === 'sulit');
    const secondary = topicPool.filter((q) => q.difficulty !== 'sulit');
    return {
      primaryPool: hardPool.length > 0 ? hardPool : topicPool,
      fallbackPool: hardPool.length > 0 ? secondary : [],
      isFinalChallenge: false,
    };
  }

  // Standard earlier levels: reserve dedicated demo HOTS challenge questions for final stage unless pool is empty
  const standardTopicPool = topicPool.filter((q) => !isChallengeHotsQuestion(q));
  const workingPool = standardTopicPool.length > 0 ? standardTopicPool : topicPool;
  const diffFiltered =
    level.difficulty === 'campuran'
      ? workingPool
      : workingPool.filter((q) => q.difficulty === level.difficulty);
  const primaryPool = diffFiltered.length > 0 ? diffFiltered : workingPool;
  const primaryIds = new Set(primaryPool.map((q) => q.id));
  const fallbackPool = workingPool.filter((q) => !primaryIds.has(q.id));

  return {
    primaryPool,
    fallbackPool,
    isFinalChallenge: false,
  };
}

function createEmptyStore(): UsedQuestionStore {
  return { byScope: {}, globalUsedIds: [] };
}

function sanitizeIdArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && item.length > 0 && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

function loadUsedQuestionStore(): UsedQuestionStore {
  try {
    const raw = localStorage.getItem(USED_QUESTIONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<UsedQuestionStore>;
      const byScope: Record<string, ScopeQuestionTracker> = {};
      if (parsed.byScope && typeof parsed.byScope === 'object') {
        Object.entries(parsed.byScope).forEach(([scopeKey, tracker]) => {
          if (tracker && typeof tracker === 'object') {
            byScope[scopeKey] = {
              usedIds: sanitizeIdArray(tracker.usedIds),
              cycleOrder: sanitizeIdArray(tracker.cycleOrder),
            };
          }
        });
      }
      return {
        byScope,
        globalUsedIds: sanitizeIdArray(parsed.globalUsedIds),
      };
    }

    // Migrate legacy flat v1 list into globalUsedIds if present
    const legacyRaw = localStorage.getItem(LEGACY_USED_QUESTIONS_KEY);
    if (legacyRaw) {
      const legacyIds = sanitizeIdArray(JSON.parse(legacyRaw));
      const migrated: UsedQuestionStore = {
        byScope: {},
        globalUsedIds: legacyIds,
      };
      saveUsedQuestionStore(migrated);
      localStorage.removeItem(LEGACY_USED_QUESTIONS_KEY);
      return migrated;
    }
  } catch {
    // Ignore storage read/parse errors gracefully
  }
  return createEmptyStore();
}

function saveUsedQuestionStore(store: UsedQuestionStore): void {
  try {
    const hasScopes = Object.keys(store.byScope).length > 0;
    if (!hasScopes && store.globalUsedIds.length === 0) {
      localStorage.removeItem(USED_QUESTIONS_KEY);
    } else {
      localStorage.setItem(USED_QUESTIONS_KEY, JSON.stringify(store));
    }
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearUsedQuestionIds(): void {
  try {
    localStorage.removeItem(USED_QUESTIONS_KEY);
    localStorage.removeItem(LEGACY_USED_QUESTIONS_KEY);
  } catch {
    // Ignore storage errors gracefully
  }
}

export function markQuestionIdUsed(questionId: string, scopeId = 'global'): void {
  if (!questionId) return;
  const store = loadUsedQuestionStore();
  const tracker = store.byScope[scopeId] || { usedIds: [], cycleOrder: [] };

  const nextUsed = [...tracker.usedIds.filter((id) => id !== questionId), questionId];
  const nextCycleOrder = tracker.cycleOrder.includes(questionId)
    ? tracker.cycleOrder
    : [...tracker.cycleOrder, questionId];

  store.byScope[scopeId] = {
    usedIds: nextUsed,
    cycleOrder: nextCycleOrder,
  };
  store.globalUsedIds = [...store.globalUsedIds.filter((id) => id !== questionId), questionId];
  saveUsedQuestionStore(store);
}

export function markQuestionIdsUsed(questionIds: string[], scopeId = 'global'): void {
  for (const id of questionIds) {
    markQuestionIdUsed(id, scopeId);
  }
}

function deduplicateQuestions(list: Question[], seen = new Set<string>()): Question[] {
  const result: Question[] = [];
  for (const q of list) {
    if (!seen.has(q.id)) {
      seen.add(q.id);
      result.push(q);
    }
  }
  return result;
}

function avoidImmediateRepeat(deck: Question[], lastQuestionId?: string): Question[] {
  if (deck.length <= 1 || !lastQuestionId || deck[0].id !== lastQuestionId) {
    return deck;
  }
  const copy = [...deck];
  const swapIdx = copy.findIndex((q) => q.id !== lastQuestionId);
  if (swapIdx > 0) {
    [copy[0], copy[swapIdx]] = [copy[swapIdx], copy[0]];
  }
  return copy;
}

export function getLevelPoolProgress(
  allQuestions: Question[],
  area: AreaDef,
  level: LevelDef,
  isChallengeStage?: boolean
): {
  totalEligible: number;
  usedCount: number;
  remainingCount: number;
} {
  const { primaryPool, fallbackPool } = getLevelQuestionPools(
    allQuestions,
    area,
    level,
    isChallengeStage
  );
  const seen = new Set<string>();
  const eligible = deduplicateQuestions([...primaryPool, ...fallbackPool], seen);
  const totalEligible = eligible.length;
  if (totalEligible === 0) {
    return { totalEligible: 0, usedCount: 0, remainingCount: 0 };
  }

  const store = loadUsedQuestionStore();
  const usedInScope = new Set(store.byScope[area.id]?.usedIds || []);
  const usedCount = eligible.filter((q) => usedInScope.has(q.id)).length;
  return {
    totalEligible,
    usedCount,
    remainingCount: Math.max(0, totalEligible - usedCount),
  };
}

/**
 * Builds a non-repeating question deck scoped to a region/area (works across ALL regions & modes):
 * 1. Tracks every completed question per region so completed questions are NEVER repeated
 *    while any unused eligible question remains (within a battle, across levels in the same region,
 *    and across replays/retries).
 * 2. Remembers each region's established question sequence (`cycleOrder`).
 * 3. Only after ALL eligible questions in that region have been exhausted does it reset
 *    that region's used list (without touching other regions) and resume strictly in order
 *    starting from the first question ("berurutan dari soal pertama").
 */
export function buildNonRepeatingQuestionDeck(
  rawPrimaryPool: Question[],
  rawFallbackPool: Question[],
  scopeId = 'global',
  lastQuestionId?: string,
  options?: {
    preferGloballyUnseen?: boolean;
    extraExcludeIds?: Set<string>;
  }
): {
  deck: Question[];
  didResetPool: boolean;
  totalEligible: number;
  remainingUnused: number;
} {
  const seen = new Set<string>();
  const primaryPool = deduplicateQuestions(rawPrimaryPool, seen);
  const fallbackPool = deduplicateQuestions(rawFallbackPool, seen);
  const eligiblePool = [...primaryPool, ...fallbackPool];

  if (eligiblePool.length === 0) {
    return { deck: [], didResetPool: false, totalEligible: 0, remainingUnused: 0 };
  }

  const store = loadUsedQuestionStore();
  const tracker = store.byScope[scopeId] || { usedIds: [], cycleOrder: [] };
  const globalUsedSet = new Set<string>(store.globalUsedIds);
  const usedInScopeSet = new Set<string>(tracker.usedIds);
  if (options?.extraExcludeIds) {
    options.extraExcludeIds.forEach((id) => usedInScopeSet.add(id));
  }

  const cycleOrderIndex = new Map<string, number>();
  tracker.cycleOrder.forEach((id, idx) => cycleOrderIndex.set(id, idx));

  const orderBucket = (bucket: Question[]): Question[] => {
    const knownInCycle = bucket
      .filter((q) => cycleOrderIndex.has(q.id))
      .sort((a, b) => (cycleOrderIndex.get(a.id) ?? 0) - (cycleOrderIndex.get(b.id) ?? 0));
    const freshItems = bucket.filter((q) => !cycleOrderIndex.has(q.id));

    let orderedFresh: Question[];
    if (options?.preferGloballyUnseen && freshItems.length > 1) {
      const unseenGlobally = freshItems.filter((q) => !globalUsedSet.has(q.id));
      const seenInOtherRegions = freshItems.filter((q) => globalUsedSet.has(q.id));
      orderedFresh = [...shuffleArray(unseenGlobally), ...shuffleArray(seenInOtherRegions)];
    } else {
      orderedFresh = shuffleArray(freshItems);
    }

    // New/untracked questions (including newly added teacher questions) are served first,
    // followed by any remaining items in their established sequential cycle order.
    return [...orderedFresh, ...knownInCycle];
  };

  const unusedPrimary = primaryPool.filter((q) => !usedInScopeSet.has(q.id));
  const unusedFallback = fallbackPool.filter((q) => !usedInScopeSet.has(q.id));

  if (unusedPrimary.length > 0 || unusedFallback.length > 0) {
    const ordered = avoidImmediateRepeat(
      [...orderBucket(unusedPrimary), ...orderBucket(unusedFallback)],
      lastQuestionId
    );

    // Persist newly established order entries into cycleOrder so subsequent resets return from question #1
    const nextCycleOrder = [...tracker.cycleOrder];
    const existingCycleSet = new Set(nextCycleOrder);
    ordered.forEach((q) => {
      if (!existingCycleSet.has(q.id)) {
        existingCycleSet.add(q.id);
        nextCycleOrder.push(q.id);
      }
    });
    store.byScope[scopeId] = {
      usedIds: tracker.usedIds,
      cycleOrder: nextCycleOrder,
    };
    saveUsedQuestionStore(store);

    return {
      deck: ordered,
      didResetPool: false,
      totalEligible: eligiblePool.length,
      remainingUnused: ordered.length,
    };
  }

  // All eligible questions in this region/scope have been exhausted ->
  // Reset ONLY this scope's eligible IDs and cycle back strictly in order from question #1!
  const eligibleIdSet = new Set(eligiblePool.map((q) => q.id));

  const fallbackOrderMap = new Map<string, number>();
  tracker.usedIds.forEach((id, idx) => {
    if (!fallbackOrderMap.has(id)) fallbackOrderMap.set(id, idx);
  });

  const sortFromFirst = (list: Question[]): Question[] =>
    [...list].sort((a, b) => {
      const cA = cycleOrderIndex.get(a.id);
      const cB = cycleOrderIndex.get(b.id);
      if (cA !== undefined && cB !== undefined) return cA - cB;
      if (cA !== undefined) return -1;
      if (cB !== undefined) return 1;
      const uA = fallbackOrderMap.get(a.id) ?? Number.MAX_SAFE_INTEGER;
      const uB = fallbackOrderMap.get(b.id) ?? Number.MAX_SAFE_INTEGER;
      return uA - uB;
    });

  const recycled = avoidImmediateRepeat(
    [...sortFromFirst(primaryPool), ...sortFromFirst(fallbackPool)],
    lastQuestionId
  );

  const nextCycleOrder = [...tracker.cycleOrder];
  const existingCycleSet = new Set(nextCycleOrder);
  recycled.forEach((q) => {
    if (!existingCycleSet.has(q.id)) {
      existingCycleSet.add(q.id);
      nextCycleOrder.push(q.id);
    }
  });

  store.byScope[scopeId] = {
    usedIds: tracker.usedIds.filter((id) => !eligibleIdSet.has(id)),
    cycleOrder: nextCycleOrder,
  };
  saveUsedQuestionStore(store);

  return {
    deck: recycled,
    didResetPool: true,
    totalEligible: eligiblePool.length,
    remainingUnused: recycled.length,
  };
}
