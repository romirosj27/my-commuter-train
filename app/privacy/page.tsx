import type { Metadata } from "next";
import Link from "next/link";
import { Nav } from "@/components/Nav";

export const metadata: Metadata = { title: "Privacy | My Commuter Train" };

/** Keep this in step with what the app really stores: see lib/accounts, lib/backup.ts and lib/push. */
export default function Privacy() {
  return (
    <>
      <main>
        <header className="front">
          <div className="journey">
            <h1>Privacy</h1>
          </div>
        </header>
        <div className="padded prose">
          <p className="muted">Last updated 29 December 2026</p>
          <p>
            My Commuter Train is a small, invite-only app run by one person, not a company. It
            isn&apos;t connected to any train company. It has no adverts or tracking, and your
            information is never sold.
          </p>

          <section aria-labelledby="without">
            <h2 id="without">Without signing in</h2>
            <p>
              You can check train times without an account. Your route, ticket price and trips stay on
              your phone.
            </p>
          </section>

          <section aria-labelledby="signed-in">
            <h2 id="signed-in">When you sign in</h2>
            <p>You sign in with Google, which gives the app your name and email address. The app keeps:</p>
            <ul>
              <li>your name, email address and Google account number, to know it&apos;s you</li>
              <li>the trains you want alerts for, any pause you set, and what you&apos;ve been told about them</li>
              <li>your trips, including delays, claims and refunds, so they can be restored</li>
              <li>your route, walking times, ticket type and price, and where you like to stand</li>
              <li>an address for sending notifications to your phone, if you turn them on</li>
            </ul>
            <p>
              This is only used to run the app for you. The app can&apos;t see your Google password,
              emails, contacts or calendar. A cookie keeps you signed in for up to 90 days after you
              last used it.
            </p>
          </section>

          <section aria-labelledby="who">
            <h2 id="who">Who can see it</h2>
            <p>
              The person who runs the app can see the email addresses they&apos;ve invited, and can get
              at the database. Other people using the app can&apos;t see your information. If you share
              a live journey, anyone with that link can follow that train.
            </p>
            <p>These services handle information to make the app work:</p>
            <ul>
              <li>Vercel runs the app, and keeps short-term technical logs</li>
              <li>MongoDB stores the database</li>
              <li>Google handles sign-in and delivers alert emails</li>
              <li>Apple, Google or your browser&apos;s maker delivers notifications</li>
              <li>Realtime Trains provides train times. It isn&apos;t told who is asking</li>
            </ul>
            <p>Some of them may store information outside the UK.</p>
          </section>

          <section aria-labelledby="delete">
            <h2 id="delete">Deleting it</h2>
            <p>
              Your information is kept until you delete it. Sign in, go to{" "}
              <Link href="/commute#account">Commute</Link> and tap <b>Delete my account</b>. That
              removes everything listed above straight away, except your place on the invite list,
              which the person who invited you can remove. They can also delete your account for you.
            </p>
            <p>
              Trips also stay on your phone until you remove them or delete the app. Emails already
              sent aren&apos;t affected.
            </p>
          </section>

          <section aria-labelledby="questions">
            <h2 id="questions">Questions</h2>
            <p>
              Ask the person who invited you, for example to see, correct or delete what&apos;s kept
              about you. If you&apos;re in the UK and unhappy with the answer, you can complain to the{" "}
              <a href="https://ico.org.uk/make-a-complaint/">Information Commissioner&apos;s Office</a>.
            </p>
          </section>
        </div>
      </main>
      <Nav />
    </>
  );
}
