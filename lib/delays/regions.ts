/**
 * Where to look for delays. Realtime Trains can only be asked about one station at a time, so a few
 * busy ones stand in for each region. Each costs a request every time it's checked.
 */
export const REGIONS = [
  { name: "Scotland", stations: [["EDB", "Edinburgh"], ["GLC", "Glasgow Central"]] },
  { name: "North East", stations: [["NCL", "Newcastle"], ["DAR", "Darlington"]] },
  { name: "North West", stations: [["MAN", "Manchester Piccadilly"], ["PRE", "Preston"]] },
  { name: "Yorkshire and the Humber", stations: [["LDS", "Leeds"], ["SHF", "Sheffield"]] },
  { name: "East Midlands", stations: [["NOT", "Nottingham"], ["LEI", "Leicester"]] },
  { name: "West Midlands", stations: [["BHM", "Birmingham New Street"], ["WVH", "Wolverhampton"]] },
  { name: "Wales", stations: [["CDF", "Cardiff Central"], ["SWA", "Swansea"]] },
  { name: "East of England", stations: [["PBO", "Peterborough"], ["CBG", "Cambridge"]] },
  { name: "London", stations: [["KGX", "London Kings Cross"], ["EUS", "London Euston"], ["PAD", "London Paddington"], ["WAT", "London Waterloo"]] },
  { name: "South East", stations: [["RDG", "Reading"], ["BTN", "Brighton"]] },
  { name: "South West", stations: [["BRI", "Bristol Temple Meads"], ["EXD", "Exeter St Davids"]] },
] as const;

export const isWatched = (code: string) => WATCHED.includes(code);

export const WATCHED = REGIONS.flatMap((r) => r.stations.map(([code]) => code as string));

export const watchedName = (code: string): string =>
  REGIONS.flatMap((r) => r.stations.map((s) => s as readonly [string, string])).find(([c]) => c === code)?.[1] ?? code;
