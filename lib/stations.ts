export interface Option {
  code: string;
  name: string;
}

/** National Rail CRS codes. Add any station you need. */
export const stations: Option[] = [
  { code: "ALM", name: "Alnmouth" },
  { code: "BWK", name: "Berwick-upon-Tweed" },
  { code: "BHM", name: "Birmingham New Street" },
  { code: "CLS", name: "Chester-le-Street" },
  { code: "DAR", name: "Darlington" },
  { code: "DON", name: "Doncaster" },
  { code: "DHM", name: "Durham" },
  { code: "EDB", name: "Edinburgh" },
  { code: "GLC", name: "Glasgow Central" },
  { code: "HUD", name: "Huddersfield" },
  { code: "HUL", name: "Hull" },
  { code: "LDS", name: "Leeds" },
  { code: "LIV", name: "Liverpool Lime Street" },
  { code: "KGX", name: "London Kings Cross" },
  { code: "MIA", name: "Manchester Airport" },
  { code: "MAN", name: "Manchester Piccadilly" },
  { code: "MCV", name: "Manchester Victoria" },
  { code: "MBR", name: "Middlesbrough" },
  { code: "MPT", name: "Morpeth" },
  { code: "NCL", name: "Newcastle" },
  { code: "NTR", name: "Northallerton" },
  { code: "PBO", name: "Peterborough" },
  { code: "SCA", name: "Scarborough" },
  { code: "SHF", name: "Sheffield" },
  { code: "SUN", name: "Sunderland" },
  { code: "THI", name: "Thirsk" },
  { code: "YRK", name: "York" },
];

export interface Operator extends Option {
  /** Delay Repay: minutes late on arrival before you can claim, and the claim page if confirmed. */
  claimFrom?: number;
  claimUrl?: string;
}

export const operators: Operator[] = [
  { code: "TP", name: "TransPennine Express", claimFrom: 15, claimUrl: "https://www.tpexpress.co.uk/help/delay-repay-compensation" },
  { code: "GR", name: "LNER", claimFrom: 30, claimUrl: "https://www.lner.co.uk/help-and-support/delay-repay/" },
  { code: "XC", name: "CrossCountry", claimFrom: 30, claimUrl: "https://www.crosscountrytrains.co.uk/delay-repay" },
  { code: "NT", name: "Northern", claimFrom: 15 },
  { code: "LD", name: "Lumo", claimFrom: 30 },
  { code: "GC", name: "Grand Central", claimFrom: 60 },
];

/** Unknown companies use 30 minutes, the national standard. */
export const claimFrom = (code: string) =>
  operators.find((o) => o.code === code)?.claimFrom ?? 30;

export const stationName = (code: string) =>
  stations.find((s) => s.code === code)?.name ?? code;
