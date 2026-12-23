import { stations } from "@/lib/stations";
import { LiveError } from "./rtt";

export function readRouteParams(request: Request): [from: string, to: string] {
  const params = new URL(request.url).searchParams;
  const from = params.get("from");
  const to = params.get("to");
  const known = (code: string | null) => stations.some((s) => s.code === code);
  if (!from || !to || from === to || !known(from) || !known(to)) {
    throw new LiveError("bad_request", "Choose two different stations from the list.");
  }
  return [from, to];
}

export function readTrainId(request: Request): string {
  const id = new URL(request.url).searchParams.get("id") ?? "";
  if (!/^[A-Za-z0-9]{1,12}:\d{4}-\d{2}-\d{2}$/.test(id)) {
    throw new LiveError("bad_request", "That train reference isn't valid.");
  }
  return id;
}
