export interface Alert {
  subject: string;
  text: string;
}

/** An alert as a notification: no repeated first line and no link, since tapping it opens the app. */
export function toMessage({ subject, text }: Alert) {
  const lines = text.split("\n").filter((line) => line && !line.startsWith("Live times: "));
  if (lines[0] === `${subject}.`) lines.shift();
  const body = lines.join("\n");
  return { title: subject, body: body.length > 600 ? `${body.slice(0, 599)}…` : body };
}
