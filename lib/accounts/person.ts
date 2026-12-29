export interface Person {
  /** What their saved data is filed under. */
  key: string;
  /** Null for the owner, whose alerts go to ALERT_EMAIL. */
  email: string | null;
  owner: boolean;
}

export const OWNER: Person = { key: "owner", email: null, owner: true };
