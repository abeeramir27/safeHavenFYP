// /store/badgeStore.js
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useEffect, useState } from "react";
import { BADGES, ALL_BADGE_IDS, TASK_BADGE_IDS } from "../data/badges";

const STORAGE_KEY = "@safehaven_badges_v3";
const listeners = new Set();

const emptyState = () => ({
  badges: ALL_BADGE_IDS.reduce((acc, id) => {
    acc[id] = { id, unlocked: false, unlockedAt: null };
    return acc;
  }, {}),
  metrics: {
    lastOpenDate: null, // "YYYY-MM-DD"
    streakDays: 0,
  },
});

async function readStore() {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return emptyState();
    const parsed = JSON.parse(raw);
    if (!parsed.metrics) parsed.metrics = { lastOpenDate: null, streakDays: 0 };
    // backfill new badges
    for (const id of ALL_BADGE_IDS) {
      if (!parsed.badges[id])
        parsed.badges[id] = { id, unlocked: false, unlockedAt: null };
    }
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
    return parsed;
  } catch {
    return emptyState();
  }
}
async function writeStore(state) {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
function notify() {
  for (const cb of listeners)
    try {
      cb();
    } catch {}
}
export function subscribe(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
export async function getBadgesState() {
  return await readStore();
}

export async function awardBadge(id) {
  const state = await readStore();
  const entry = state.badges[id];
  if (!entry) return { awarded: false, reason: "unknown" };
  if (entry.unlocked) {
    notify();
    return { awarded: false, reason: "already_unlocked" };
  }
  state.badges[id] = {
    ...entry,
    unlocked: true,
    unlockedAt: new Date().toISOString(),
  };
  await writeStore(state);
  notify();
  return { awarded: true, reason: "fresh_unlock" };
}

export async function lockAllBadges() {
  const s = emptyState();
  await writeStore(s);
  notify();
}

// ---------- Derived rules engine ----------
function todayStr() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
    2,
    "0"
  )}-${String(d.getDate()).padStart(2, "0")}`;
}
function dayDiff(a, b) {
  return Math.round(
    (new Date(`${b}T00:00:00`) - new Date(`${a}T00:00:00`)) / 86400000
  );
}
function countTaskUnlocked(state) {
  return TASK_BADGE_IDS.filter((id) => state.badges[id]?.unlocked).length;
}

// Check all derived rules and unlock any newly satisfied ones.
// Returns array of *newly* unlocked derived badge IDs.
async function checkDerivedAndReturnFresh() {
  const fresh = [];
  const state = await readStore();
  const unlockedTasks = countTaskUnlocked(state);
  const streak = state.metrics.streakDays ?? 0;

  for (const meta of BADGES) {
    if (meta.category !== "derived") continue;
    const already = state.badges[meta.id]?.unlocked;
    if (already) continue;

    let shouldUnlock = false;
    const rule = meta.rule || {};
    if (rule.type === "minTaskBadges") {
      const need =
        rule.count === "ALL" ? TASK_BADGE_IDS.length : rule.count || 0;
      shouldUnlock = unlockedTasks >= need;
    } else if (rule.type === "streakDays") {
      shouldUnlock = streak >= (rule.count || 0);
    }

    if (shouldUnlock) {
      const r = await awardBadge(meta.id);
      if (r.awarded) fresh.push(meta.id);
    }
  }
  return fresh;
}

// Record daily open & check streak-based derived badges (call once on app start)
export async function recordDailyUseAndCheckBadges() {
  const state = await readStore();
  const today = todayStr();

  if (!state.metrics.lastOpenDate) {
    state.metrics.lastOpenDate = today;
    state.metrics.streakDays = 1;
  } else {
    const diff = dayDiff(state.metrics.lastOpenDate, today);
    if (diff === 1) {
      state.metrics.streakDays += 1;
      state.metrics.lastOpenDate = today;
    } else if (diff > 1) {
      state.metrics.streakDays = 1;
      state.metrics.lastOpenDate = today;
    }
  }
  await writeStore(state);
  notify();
  return await checkDerivedAndReturnFresh();
}

/**
 * Award the task badge (idempotent) and check derived.
 * Returns a structured payload for TaskResultModal to render.
 * {
 *   task: { id, isNew },          // show every time; isNew toggles the "New!" chip
 *   derivedFresh: [ids]           // show only if any newly unlocked this run
 * }
 */
export async function awardForTask(taskBadgeId) {
  const res = await awardBadge(taskBadgeId);
  const derivedFresh = await checkDerivedAndReturnFresh();
  return { task: { id: taskBadgeId, isNew: !!res.awarded }, derivedFresh };
}

// React hook for screens
export function useBadges() {
  const [state, setState] = useState(null);
  useEffect(() => {
    let mounted = true;
    (async () => {
      const s = await readStore();
      if (mounted) setState(s);
    })();
    const unsub = subscribe(async () => setState(await readStore()));
    return () => {
      mounted = false;
      unsub();
    };
  }, []);

  const items = state
    ? BADGES.map((meta) => ({ ...meta, ...state.badges[meta.id] }))
    : [];
  const unlockedCount = items.filter((b) => b.unlocked).length;
  return {
    ready: !!state,
    items, // full catalog merged with user state
    unlockedCount,
    total: BADGES.length,
    metrics: state?.metrics ?? { streakDays: 0 },
  };
}

export function getBadgeMeta(id) {
  return BADGES.find((b) => b.id === id);
}
