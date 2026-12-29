import nodemailer from "nodemailer";

/** Goes to ALERT_EMAIL unless given an address. */
export async function sendEmail({ subject, text }: { subject: string; text: string }, to: string | null) {
  const { NOTIFY_EMAIL, NOTIFY_PASSWORD, ALERT_EMAIL, SMTP_URL } = process.env;
  if (!NOTIFY_EMAIL || !(NOTIFY_PASSWORD || SMTP_URL)) {
    throw new Error("NOTIFY_EMAIL and NOTIFY_PASSWORD are needed to send alerts.");
  }
  const transport = SMTP_URL
    ? nodemailer.createTransport(SMTP_URL)
    : nodemailer.createTransport({
        service: "gmail",
        auth: { user: NOTIFY_EMAIL, pass: NOTIFY_PASSWORD },
      });

  await transport.sendMail({
    from: { name: "My Commuter Train", address: NOTIFY_EMAIL },
    to: to || ALERT_EMAIL || NOTIFY_EMAIL,
    subject,
    text,
  });
}
