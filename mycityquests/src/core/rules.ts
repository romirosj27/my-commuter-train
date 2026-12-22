import type { Format, Interest, Kudos, Participation, Quest, ReportCategory, Squad, User } from './types';
import { currentPeriod, dayNumber, weekday, weekNumber } from './time';

/** Every product decision that has a number in it lives here. */
export const CONFIG = {
  dailyCount: 3,
  weeklyCount: 5,
  /** min = matched and able to start; max = no more joiners. */
  sizes: { pair: { min: 2, max: 2 }, squad: { min: 3, max: 4 } },
  matchHours: 24,
  chatHoursAfterQuest: 24,
  messageRetentionDays: 30,
  messageMaxLength: 500,
  /** Completions beyond this in one day wait for a person to check them. */
  autoAcceptPerDay: 5,
  /** Earliest a quest can be confirmed after joining. */
  minMinutes: 5,
  newAreaXp: 25,
  credThreshold: 3,
};
export type Config = typeof CONFIG;

export const LEVELS = [
  { xp: 0, title: 'New in Toon' },
  { xp: 100, title: 'Quayside Stroller' },
  { xp: 250, title: 'Chare Finder' },
  { xp: 500, title: 'Bridge Crosser' },
  { xp: 900, title: 'Ouseburn Regular' },
  { xp: 1500, title: 'City Guide' },
  { xp: 2500, title: 'Keeper of the Keep' },
];

export function levelFor(xp: number) {
  let i = 0;
  while (i + 1 < LEVELS.length && xp >= LEVELS[i + 1].xp) i++;
  const next = LEVELS[i + 1];
  return {
    level: i + 1,
    title: LEVELS[i].title,
    next,
    progress: next ? (xp - LEVELS[i].xp) / (next.xp - LEVELS[i].xp) : 1,
  };
}

/** A week counts once it has one accepted quest. Missing a whole week resets the streak. */
export function streakWeeks(user: Pick<User, 'streak'>, now: number): number {
  return weekNumber(now) - user.streak.lastWeek <= 1 ? user.streak.weeks : 0;
}

export function topCred(cred: User['cred']): Kudos | null {
  const best = (Object.entries(cred) as [Kudos, number][]).sort((a, b) => b[1] - a[1])[0];
  return best && best[1] >= CONFIG.credThreshold ? best[0] : null;
}

function rotate<T>(items: T[], turn: number, count: number): T[] {
  if (items.length <= count) return items;
  const start = (turn * count) % items.length;
  return Array.from({ length: count }, (_, i) => items[(start + i) % items.length]);
}

/** Which quests are running now. The same answer on every device for a given moment. */
export function liveQuests(quests: Quest[], now: number) {
  const day = dayNumber(now);
  const sorted = [...quests].sort((a, b) => (a.id < b.id ? -1 : 1));
  const daily = sorted.filter((q) => q.cadence === 'daily' && (!q.days || q.days.includes(weekday(day))));
  const weekly = sorted.filter((q) => q.cadence === 'weekly');
  return {
    daily: rotate(daily, day, CONFIG.dailyCount),
    weekly: rotate(weekly, weekNumber(now), CONFIG.weeklyCount),
  };
}

export type QuestState = 'available' | 'full' | 'expired' | 'unavailable';

export function questState(quest: Quest, quests: Quest[], taken: number, now: number): QuestState {
  if (quest.paused) return 'unavailable';
  const live = liveQuests(quests, now);
  if (![...live.daily, ...live.weekly].some((q) => q.id === quest.id)) return 'expired';
  return quest.capacity !== undefined && taken >= quest.capacity ? 'full' : 'available';
}

export type Progress = 'waiting' | 'unmatched' | 'active' | 'ended' | 'pending' | 'completed' | 'rejected' | 'left';

export function progressOf(p: Participation, squad: Squad | undefined, now: number): Progress {
  if (p.status !== 'joined') return p.status;
  if (now >= p.endsAt) return 'ended';
  if (p.format === 'solo' || !p.squadId || squad?.ready) return 'active';
  return squad && now >= squad.matchBy ? 'unmatched' : 'waiting';
}

export const participationId = (uid: string, questId: string, period: string) => `${uid}_${questId}_${period}`;
export const slotId = (questId: string, period: string) => `${questId}_${period}`;
export const periodOf = (quest: Quest, now: number) => currentPeriod(quest.cadence, now);

export const FORMATS: Record<Format, { label: string; blurb: string }> = {
  solo: { label: 'Solo', blurb: 'Go in your own time. Nobody else is involved.' },
  pair: { label: 'Pair', blurb: 'We match you with 1 other person.' },
  squad: { label: 'Squad', blurb: 'We match you into a group of 3 or 4.' },
};
export const INTERESTS: Record<Interest, string> = {
  history: 'History', art: 'Art and design', outdoors: 'Parks and outdoors',
  food: 'Food and markets', hidden: 'Hidden corners', views: 'Views and walks',
};
export const KUDOS: Record<Kudos, string> = {
  friendly: 'Good company', reliable: 'Turned up on time', navigator: 'Knew the way',
};
export const REPORT_CATEGORIES: Record<ReportCategory, string> = {
  harassment: 'Harassment or threats', unsafe: 'Made me feel unsafe', hate: 'Hateful language',
  spam: 'Spam or selling', underage: 'May be under 18', other: 'Something else',
};
