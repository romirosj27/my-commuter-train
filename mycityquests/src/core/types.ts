import type { Cadence } from './time';

export type Format = 'solo' | 'pair' | 'squad';
export type AreaId = 'quayside' | 'centre' | 'ouseburn' | 'jesmond' | 'moor' | 'gateshead' | 'coast';
export type Interest = 'history' | 'art' | 'outdoors' | 'food' | 'hidden' | 'views';
export type Kudos = 'friendly' | 'reliable' | 'navigator';
export type ReportCategory = 'harassment' | 'unsafe' | 'hate' | 'spam' | 'underage' | 'other';

export interface Quest {
  id: string;
  title: string;
  summary: string;
  steps: string[];
  area: AreaId;
  place: string;
  /** What to search for in a maps app when the place name alone is not enough. */
  mapQuery?: string;
  cadence: Cadence;
  formats: Format[];
  interests: Interest[];
  minutes: number;
  xp: number;
  access: string;
  safety: string;
  /** Shown when opening days matter, for example "Saturday and Sunday only". */
  when?: string;
  /** Weekdays a daily quest may appear on (0 = Sunday). */
  days?: number[];
  /** Places per day or week. No limit when absent. */
  capacity?: number;
  /** An operator can pull a quest without an app release. */
  paused?: boolean;
}

export interface User {
  name: string;
  interests: Interest[];
  xp: number;
  completed: number;
  streak: { weeks: number; lastWeek: number };
  areas: AreaId[];
  cred: Partial<Record<Kudos, number>>;
  /** uid -> name, so the person can recognise and unblock them. */
  blocked: Record<string, string>;
  today: { day: number; count: number };
  analytics: boolean;
  /** Random id used on analytics events in place of the uid. */
  analyticsId: string;
  suspended: boolean;
  lastMessageAt: number;
  createdAt: number;
}

export type ParticipationStatus = 'joined' | 'pending' | 'completed' | 'rejected' | 'left';

export interface Participation {
  id: string;
  uid: string;
  questId: string;
  title: string;
  area: AreaId;
  period: string;
  endsAt: number;
  format: Format;
  squadId: string | null;
  status: ParticipationStatus;
  joinedAt: number;
  submittedAt?: number;
  xp?: number;
  /** Why XP changed, line by line. */
  xpLines?: { label: string; xp: number }[];
  newArea?: boolean;
  feedbackGiven?: boolean;
}

export interface Member { name: string; level: number; cred: Kudos | null }

export interface Squad {
  key: string;
  questId: string;
  period: string;
  format: Format;
  memberIds: string[];
  everIds: string[];
  members: Record<string, Member>;
  ready: boolean;
  /** Accepting new members. Turns off for good once someone completes the quest. */
  open: boolean;
  finished: boolean;
  matchBy: number;
  chatClosesAt: number;
  createdAt: number;
}

export interface Message { uid: string; name: string; text: string; at: number; purgeAt: number }

export interface Report {
  from: string;
  target: string;
  squadId: string;
  category: ReportCategory;
  note: string;
  messages: Message[];
  status: 'open' | 'dismissed' | 'suspended';
  createdAt: number;
}
