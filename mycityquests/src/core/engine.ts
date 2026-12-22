import type { Tx } from './db';
import {
  type Config, CONFIG, KUDOS, INTERESTS, REPORT_CATEGORIES, levelFor, participationId, periodOf,
  questState, slotId, streakWeeks, topCred,
} from './rules';
import { DAY, dayNumber, weekNumber } from './time';
import type {
  Format, Interest, Kudos, Message, Participation, Quest, Report, ReportCategory, Squad, User,
} from './types';

/** A refusal the person can act on. The message is shown as written. */
export class QuestError extends Error {}

export interface Ctx {
  uid: string;
  now: number;
  newId: () => string;
  moderator?: boolean;
  config?: Config;
}

const HOUR = 3_600_000;
const fail = (message: string): never => {
  throw new QuestError(message);
};
const without = <T,>(list: T[], item: T) => list.filter((x) => x !== item);
const cfg = (ctx: Ctx) => ctx.config ?? CONFIG;

function str(value: unknown, field: string, max: number, min = 1): string {
  const text = typeof value === 'string' ? value.trim() : '';
  if (text.length < min) fail(`${field} can't be empty.`);
  if (text.length > max) fail(`${field} can be up to ${max} characters.`);
  return text;
}
/** Ids become part of a document path, so they must not contain a slash. */
function id(value: unknown): string {
  return typeof value === 'string' && /^[\w-]{1,200}$/.test(value) ? value : fail('That link is not valid.');
}
function pick<K extends string>(value: unknown, options: Record<K, unknown>, message: string): K {
  return typeof value === 'string' && Object.hasOwn(options, value) ? (value as K) : fail(message);
}
function cleanInterests(value: unknown): Interest[] {
  const list = Array.isArray(value) ? [...new Set(value)].filter((i) => typeof i === 'string' && Object.hasOwn(INTERESTS, i)) : [];
  return list.length ? (list as Interest[]) : fail('Pick at least one interest.');
}

async function me(tx: Tx, ctx: Ctx): Promise<User> {
  const user = (await tx.get<User>(`users/${ctx.uid}`)) ?? fail('Finish setting up your profile first.');
  if (user.suspended) fail('This account is suspended. Contact support from the Safety page.');
  return user;
}

function log(tx: Tx, ctx: Ctx, user: User, event: string, props: object = {}) {
  if (user.analytics) tx.set(`events/${ctx.newId()}`, { event, who: user.analyticsId, at: ctx.now, ...props });
}

const memberOf = (user: User) => ({ name: user.name, level: levelFor(user.xp).level, cred: topCred(user.cred) });

function withoutMember(squad: Squad, uid: string, config: Config): Squad {
  const memberIds = without(squad.memberIds, uid);
  const size = config.sizes[squad.format as 'pair' | 'squad'];
  return {
    ...squad,
    memberIds,
    ready: squad.finished || memberIds.length >= size.min,
    open: !squad.finished && memberIds.length > 0 && memberIds.length < size.max,
  };
}

async function myParticipation(tx: Tx, ctx: Ctx, raw: unknown): Promise<Participation> {
  const p = await tx.get<Participation>(`participations/${id(raw)}`);
  return p && p.uid === ctx.uid ? p : fail("We couldn't find that quest in your list.");
}
const squadOf = (tx: Tx, p: Participation) =>
  p.squadId ? tx.get<Squad>(`squads/${p.squadId}`) : Promise.resolve(undefined);

function award(user: User, p: Participation, quest: Quest, config: Config): { user: User; p: Participation } {
  const at = p.submittedAt!;
  const newArea = !user.areas.includes(quest.area);
  const xpLines = [{ label: quest.title, xp: quest.xp }];
  if (newArea) xpLines.push({ label: 'First quest in a new area', xp: config.newAreaXp });
  const xp = xpLines.reduce((sum, line) => sum + line.xp, 0);
  const week = weekNumber(at);
  const { streak } = user;
  return {
    user: {
      ...user,
      xp: user.xp + xp,
      completed: user.completed + 1,
      areas: newArea ? [...user.areas, quest.area] : user.areas,
      // A late review of an older week must not disturb a newer streak.
      streak: week <= streak.lastWeek ? streak : { weeks: streakWeeks(user, at) + 1, lastWeek: week },
    },
    p: { ...p, status: 'completed', xp, xpLines, newArea },
  };
}

type Payload = Record<string, unknown>;
type Action = (tx: Tx, ctx: Ctx, input: Payload) => Promise<unknown>;

export const actions = {
  async createProfile(tx, ctx, input) {
    if (await tx.get(`users/${ctx.uid}`)) return;
    const name = str(input.name, 'Your name', 24, 2);
    const interests = cleanInterests(input.interests);
    if (input.adult !== true) fail('MyCityQuests is for people aged 18 and over.');
    const user: User = {
      name, interests, xp: 0, completed: 0, streak: { weeks: 0, lastWeek: 0 }, areas: [], cred: {}, blocked: {},
      today: { day: 0, count: 0 }, analytics: input.analytics === true, analyticsId: ctx.newId(),
      suspended: false, lastMessageAt: 0, createdAt: ctx.now,
    };
    tx.set(`users/${ctx.uid}`, user);
    log(tx, ctx, user, 'onboarding_completed');
  },

  async updateProfile(tx, ctx, input) {
    const user = await me(tx, ctx);
    if (input.name !== undefined) user.name = str(input.name, 'Your name', 24, 2);
    if (input.interests !== undefined) user.interests = cleanInterests(input.interests);
    if (input.analytics !== undefined) user.analytics = input.analytics === true;
    tx.set(`users/${ctx.uid}`, user);
    log(tx, ctx, user, 'preferences_updated');
  },

  async join(tx, ctx, input) {
    const config = cfg(ctx);
    const user = await me(tx, ctx);
    const questId = id(input.questId);
    const quests = (await tx.find<Quest>('quests', [])).map((r) => r.data);
    const quest = quests.find((q) => q.id === questId) ?? fail('That quest no longer exists.');
    const format = pick(input.format, { solo: 1, pair: 1, squad: 1 }, 'Choose solo, pair or squad.') as Format;
    if (!quest.formats.includes(format)) fail(`This quest can't be done as a ${format}.`);

    const period = periodOf(quest, ctx.now);
    const slotPath = `slots/${slotId(questId, period.key)}`;
    const taken = (await tx.get<{ taken: number }>(slotPath))?.taken ?? 0;
    const pid = participationId(ctx.uid, questId, period.key);
    const existing = await tx.get<Participation>(`participations/${pid}`);
    if (existing && existing.status !== 'left') fail("You've already joined this quest.");

    const state = questState(quest, quests, taken, ctx.now);
    if (state === 'full') fail('This quest is full. Pick another, or check back in case someone leaves.');
    if (state === 'expired') fail("This quest isn't running right now.");
    if (state === 'unavailable') fail('This quest is paused for the moment.');

    let squadId: string | null = null;
    if (format !== 'solo') {
      const size = config.sizes[format];
      const key = `${questId}_${period.key}_${format}`;
      const candidates = await tx.find<Squad>('squads', [['key', '==', key], ['open', '==', true]]);
      let match: { id: string; data: Squad } | undefined;
      // Fullest first, so groups reach their minimum size sooner.
      candidates.sort((a, b) => b.data.memberIds.length - a.data.memberIds.length || a.data.createdAt - b.data.createdAt);
      for (const c of candidates) {
        if (!c.data.ready && ctx.now >= c.data.matchBy) continue;
        const others = await Promise.all(c.data.memberIds.map((m) => tx.get<User>(`users/${m}`)));
        const blocked = c.data.memberIds.some((m) => user.blocked[m]) || others.some((o) => o?.blocked[ctx.uid]);
        if (!blocked) {
          match = c;
          break;
        }
      }
      squadId = match?.id ?? ctx.newId();
      const base: Squad = match?.data ?? {
        key, questId, period: period.key, format, memberIds: [], everIds: [], members: {}, ready: false, open: true,
        finished: false, matchBy: Math.min(ctx.now + config.matchHours * HOUR, period.endsAt),
        chatClosesAt: period.endsAt + config.chatHoursAfterQuest * HOUR, createdAt: ctx.now,
      };
      const memberIds = [...base.memberIds, ctx.uid];
      const ready = memberIds.length >= size.min;
      tx.set(`squads/${squadId}`, {
        ...base, memberIds, ready, open: memberIds.length < size.max,
        everIds: [...without(base.everIds, ctx.uid), ctx.uid],
        members: { ...base.members, [ctx.uid]: memberOf(user) },
      });
      log(tx, ctx, user, 'match_requested', { questId, format });
      if (ready && !base.ready) log(tx, ctx, user, 'match_completed', { questId, format, waitedMs: ctx.now - base.createdAt });
    }
    const p: Participation = {
      id: pid, uid: ctx.uid, questId, title: quest.title, area: quest.area, period: period.key, endsAt: period.endsAt,
      format, squadId, status: 'joined', joinedAt: ctx.now,
    };
    tx.set(`participations/${pid}`, p);
    if (quest.capacity !== undefined) tx.set(slotPath, { taken: taken + 1 });
    log(tx, ctx, user, 'participation_selected', { questId, format });
    return { participationId: pid };
  },

  async leave(tx, ctx, input) {
    const user = await me(tx, ctx);
    const p = await myParticipation(tx, ctx, input.participationId);
    if (p.status !== 'joined') fail('This quest is already finished.');
    const squad = await squadOf(tx, p);
    const slotPath = `slots/${slotId(p.questId, p.period)}`;
    const slot = await tx.get<{ taken: number }>(slotPath);
    tx.set(`participations/${p.id}`, { ...p, status: 'left', squadId: null });
    if (squad) {
      tx.set(`squads/${p.squadId}`, withoutMember(squad, ctx.uid, cfg(ctx)));
      log(tx, ctx, user, 'squad_left', { questId: p.questId });
    }
    if (slot) tx.set(slotPath, { taken: Math.max(0, slot.taken - 1) });
  },

  /** Keep the quest but drop the group: used when no match arrives. */
  async goSolo(tx, ctx, input) {
    const user = await me(tx, ctx);
    const p = await myParticipation(tx, ctx, input.participationId);
    if (p.status !== 'joined') fail('This quest is already finished.');
    const squad = await squadOf(tx, p);
    tx.set(`participations/${p.id}`, { ...p, format: 'solo', squadId: null });
    if (squad) tx.set(`squads/${p.squadId}`, withoutMember(squad, ctx.uid, cfg(ctx)));
    log(tx, ctx, user, 'participation_selected', { questId: p.questId, format: 'solo' });
  },

  async keepWaiting(tx, ctx, input) {
    await me(tx, ctx);
    const p = await myParticipation(tx, ctx, input.participationId);
    const squad = (await squadOf(tx, p)) ?? fail('You are not waiting for a match.');
    const matchBy = Math.min(ctx.now + cfg(ctx).matchHours * HOUR, p.endsAt);
    tx.set(`squads/${p.squadId}`, { ...squad, matchBy });
  },

  async sendMessage(tx, ctx, input) {
    const config = cfg(ctx);
    const user = await me(tx, ctx);
    const text = str(input.text, 'Your message', config.messageMaxLength);
    const squadId = id(input.squadId);
    const squad = await tx.get<Squad>(`squads/${squadId}`);
    if (!squad?.memberIds.includes(ctx.uid)) fail("You're no longer in this squad.");
    if (!squad!.ready) fail('Chat opens when your squad is matched.');
    if (ctx.now >= squad!.chatClosesAt) fail('This chat has closed.');
    if (ctx.now - user.lastMessageAt < 500) fail('Slow down a little, then try again.');
    const message: Message = {
      uid: ctx.uid, name: user.name, text, at: ctx.now, purgeAt: ctx.now + config.messageRetentionDays * DAY,
    };
    tx.set(`squads/${squadId}/messages/${ctx.newId()}`, message);
    tx.set(`users/${ctx.uid}`, { ...user, lastMessageAt: ctx.now });
    log(tx, ctx, user, 'chat_message_sent');
  },

  async complete(tx, ctx, input) {
    const config = cfg(ctx);
    const user = await me(tx, ctx);
    const p = await myParticipation(tx, ctx, input.participationId);
    // Sending twice is harmless: the first result stands and XP is never added again.
    if (p.status === 'completed' || p.status === 'pending') return { status: p.status };
    if (p.status !== 'joined') fail('This quest is no longer in progress.');
    if (ctx.now >= p.endsAt) fail('This quest ended before it was confirmed.');
    const squad = await squadOf(tx, p);
    if (squad && !squad.ready) fail("Your group isn't matched yet. Wait for a match, or switch to solo.");
    const wait = p.joinedAt + config.minMinutes * 60_000 - ctx.now;
    if (wait > 0) fail(`You only just joined. You can confirm in ${Math.ceil(wait / 60_000)} min.`);
    const quest = (await tx.get<Quest>(`quests/${p.questId}`)) ?? fail('That quest no longer exists.');

    const day = dayNumber(ctx.now);
    const count = (user.today.day === day ? user.today.count : 0) + 1;
    const counted = { ...user, today: { day, count } };
    const submitted = { ...p, submittedAt: ctx.now };
    log(tx, ctx, user, 'quest_completion_submitted', { questId: p.questId, format: p.format });
    if (squad) tx.set(`squads/${p.squadId}`, { ...squad, finished: true, open: false });
    if (count > config.autoAcceptPerDay) {
      tx.set(`users/${ctx.uid}`, counted);
      tx.set(`participations/${p.id}`, { ...submitted, status: 'pending' });
      return { status: 'pending' };
    }
    const done = award(counted, submitted, quest, config);
    tx.set(`users/${ctx.uid}`, done.user);
    tx.set(`participations/${p.id}`, done.p);
    log(tx, ctx, user, 'quest_completion_accepted', { questId: p.questId, format: p.format });
    return { status: 'completed' };
  },

  async feedback(tx, ctx, input) {
    const user = await me(tx, ctx);
    const p = await myParticipation(tx, ctx, input.participationId);
    if (p.status !== 'completed') fail('You can leave feedback once the quest is complete.');
    if (p.feedbackGiven) return;
    const rating = [1, 2, 3].includes(input.rating as number) ? (input.rating as number) : fail('Choose how it went.');
    const squad = await squadOf(tx, p);
    const given: [string, Kudos][] = Object.entries((input.kudos ?? {}) as Record<string, unknown>)
      .filter(([uid]) => uid !== ctx.uid && squad?.everIds.includes(uid))
      .map(([uid, k]) => [uid, pick(k, KUDOS, 'Pick one of the thank-yous.')]);
    const targets = await Promise.all(given.map(([uid]) => tx.get<User>(`users/${uid}`)));
    tx.set(`feedback/${p.id}`, { from: ctx.uid, questId: p.questId, rating, at: ctx.now });
    tx.set(`participations/${p.id}`, { ...p, feedbackGiven: true });
    given.forEach(([uid, k], i) => {
      const t = targets[i];
      if (t) tx.set(`users/${uid}`, { ...t, cred: { ...t.cred, [k]: (t.cred[k] ?? 0) + 1 } });
    });
    log(tx, ctx, user, 'feedback_submitted', { questId: p.questId, rating });
  },

  async report(tx, ctx, input) {
    const user = await me(tx, ctx);
    const squadId = id(input.squadId);
    const target = id(input.target);
    const category: ReportCategory = pick(input.category, REPORT_CATEGORIES, 'Choose what happened.');
    const note = typeof input.note === 'string' ? input.note.trim().slice(0, 1000) : '';
    const squad = await tx.get<Squad>(`squads/${squadId}`);
    if (target === ctx.uid || !squad?.everIds.includes(ctx.uid) || !squad.everIds.includes(target)) {
      fail('You can report people you have been in a squad with.');
    }
    const messages = (await tx.find<Message>(`squads/${squadId}/messages`, []))
      .map((r) => r.data).sort((a, b) => a.at - b.at).slice(-20);
    const reportId = ctx.newId();
    const report: Report = {
      from: ctx.uid, target, squadId, category, note, messages, status: 'open', createdAt: ctx.now,
    };
    tx.set(`reports/${reportId}`, report);
    log(tx, ctx, user, 'user_report_submitted', { category });
    return { reportId };
  },

  /** Ends all contact at once: the blocker leaves every shared squad but keeps the quest as solo. */
  async block(tx, ctx, input) {
    const user = await me(tx, ctx);
    const target = id(input.target);
    const squads = await tx.find<Squad>('squads', [['everIds', 'array-contains', ctx.uid]]);
    const met = squads.filter((s) => s.data.everIds.includes(target));
    if (target === ctx.uid || !met.length) fail('You can block people you have been in a squad with.');
    const shared = met.filter((s) => s.data.memberIds.includes(ctx.uid) && s.data.memberIds.includes(target));
    const mine = await Promise.all(shared.map((s) =>
      tx.get<Participation>(`participations/${participationId(ctx.uid, s.data.questId, s.data.period)}`)));
    const name = met[met.length - 1].data.members[target]?.name ?? 'Someone';
    tx.set(`users/${ctx.uid}`, { ...user, blocked: { ...user.blocked, [target]: name } });
    shared.forEach((s, i) => {
      tx.set(`squads/${s.id}`, withoutMember(s.data, ctx.uid, cfg(ctx)));
      const p = mine[i];
      if (p?.status === 'joined') tx.set(`participations/${p.id}`, { ...p, format: 'solo', squadId: null });
    });
    log(tx, ctx, user, 'user_blocked');
  },

  async unblock(tx, ctx, input) {
    const user = await me(tx, ctx);
    const blocked = { ...user.blocked };
    delete blocked[id(input.target)];
    tx.set(`users/${ctx.uid}`, { ...user, blocked });
  },

  async track(tx, ctx, input) {
    const user = await me(tx, ctx);
    if (input.event === 'quest_viewed') log(tx, ctx, user, 'quest_viewed', { questId: id(input.questId) });
  },

  /** Removes everything about the person except reports, which are kept for safety review. */
  async deleteAccount(tx, ctx) {
    const user = await tx.get<User>(`users/${ctx.uid}`);
    const [parts, squads, feedback, events] = await Promise.all([
      tx.find<Participation>('participations', [['uid', '==', ctx.uid]]),
      tx.find<Squad>('squads', [['everIds', 'array-contains', ctx.uid]]),
      tx.find('feedback', [['from', '==', ctx.uid]]),
      user ? tx.find('events', [['who', '==', user.analyticsId]]) : [],
    ]);
    const messages = await Promise.all(squads.map((s) =>
      tx.find<Message>(`squads/${s.id}/messages`, [['uid', '==', ctx.uid]])));
    squads.forEach((s, i) => {
      const next = withoutMember(s.data, ctx.uid, cfg(ctx));
      const members = { ...next.members };
      delete members[ctx.uid];
      tx.set(`squads/${s.id}`, { ...next, members, everIds: without(next.everIds, ctx.uid) });
      messages[i].forEach((m) => tx.del(`squads/${s.id}/messages/${m.id}`));
    });
    parts.forEach((r) => tx.del(`participations/${r.id}`));
    feedback.forEach((r) => tx.del(`feedback/${r.id}`));
    events.forEach((r) => tx.del(`events/${r.id}`));
    tx.del(`users/${ctx.uid}`);
  },

  async reviewCompletion(tx, ctx, input) {
    if (!ctx.moderator) fail('Moderators only.');
    const p = (await tx.get<Participation>(`participations/${id(input.participationId)}`)) ?? fail('Not found.');
    if (p.status !== 'pending') fail('Already reviewed.');
    if (input.accept !== true) return tx.set(`participations/${p.id}`, { ...p, status: 'rejected' });
    const user = (await tx.get<User>(`users/${p.uid}`)) ?? fail('Not found.');
    const quest = (await tx.get<Quest>(`quests/${p.questId}`)) ?? fail('Not found.');
    const done = award(user, p, quest, cfg(ctx));
    tx.set(`users/${p.uid}`, done.user);
    tx.set(`participations/${p.id}`, done.p);
  },

  async resolveReport(tx, ctx, input) {
    if (!ctx.moderator) fail('Moderators only.');
    const reportId = id(input.reportId);
    const report = (await tx.get<Report>(`reports/${reportId}`)) ?? fail('Not found.');
    const suspend = input.suspend === true;
    const target = suspend ? await tx.get<User>(`users/${report.target}`) : undefined;
    const squads = suspend ? await tx.find<Squad>('squads', [['memberIds', 'array-contains', report.target]]) : [];
    tx.set(`reports/${reportId}`, { ...report, status: suspend ? 'suspended' : 'dismissed' });
    if (target) tx.set(`users/${report.target}`, { ...target, suspended: true });
    squads.forEach((s) => tx.set(`squads/${s.id}`, withoutMember(s.data, report.target, cfg(ctx))));
  },
} satisfies Record<string, Action>;

export type ActionName = keyof typeof actions;

export function runAction(tx: Tx, ctx: Ctx, name: string, input: unknown): Promise<unknown> {
  if (!Object.hasOwn(actions, name)) fail('Unknown action.');
  return (actions[name as ActionName] as Action)(tx, ctx, (input ?? {}) as Payload);
}
