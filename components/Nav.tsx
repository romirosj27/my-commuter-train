"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { BsBarChart, BsBroadcast, BsClockHistory, BsTicketPerforated, BsTrainFront } from "react-icons/bs";
import { currentJourney } from "@/lib/journeys";
import { journeyPath } from "./share";

/** Bottom tabs. "On board" appears only while the user has a trip under way. */
export function Nav() {
  const path = usePathname();
  const [onBoard, setOnBoard] = useState<string | null>(null);

  useEffect(() => {
    const look = () => {
      const trip = currentJourney(Date.now());
      setOnBoard(trip ? journeyPath(trip.id, trip.from, trip.to) : null);
    };
    look();
    const timer = setInterval(look, 30_000);
    return () => clearInterval(timer);
  }, [path]);

  const tabs = [
    { href: "/", at: "/", name: "Trains", Icon: BsTrainFront },
    ...(onBoard ? [{ href: onBoard, at: "/journey", name: "On board", Icon: BsBroadcast }] : []),
    { href: "/delays", at: "/delays", name: "Delays", Icon: BsClockHistory },
    { href: "/trips", at: "/trips", name: "My trips", Icon: BsTicketPerforated },
    { href: "/commute", at: "/commute", name: "Commute", Icon: BsBarChart },
  ];
  return (
    <nav className="tabs" aria-label="Main">
      {tabs.map(({ href, at, name, Icon }) => (
        <Link key={at} href={href} aria-current={path === at ? "page" : undefined}>
          <Icon aria-hidden />
          {name}
        </Link>
      ))}
    </nav>
  );
}
