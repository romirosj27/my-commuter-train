import type { Metadata } from "next";
import Link from "next/link";
import { JourneyView } from "@/components/JourneyView";
import { stationName, stations } from "@/lib/stations";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

async function read({ searchParams }: Props) {
  const { id, from, to, shared } = await searchParams;
  const station = (code: unknown) => stations.some((s) => s.code === code);
  return typeof id === "string" && typeof from === "string" && typeof to === "string" &&
    station(from) && station(to)
    ? { id, from, to, shared: shared === "1" }
    : null;
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const journey = await read(props);
  return journey
    ? {
        title: `${stationName(journey.from)} to ${stationName(journey.to)}, live`,
        description: "See where this train is and when it arrives.",
      }
    : {};
}

export default async function Page(props: Props) {
  const journey = await read(props);
  if (journey) return <JourneyView {...journey} />;
  return (
    <main className="padded">
      <p className="where">This journey link isn&apos;t complete. Ask for it to be sent again.</p>
      <Link href="/" className="text-button">See live trains</Link>
    </main>
  );
}
