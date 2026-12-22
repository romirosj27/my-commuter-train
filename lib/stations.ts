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

export const operators: Option[] = [
  { code: "TP", name: "TransPennine Express" },
  { code: "GR", name: "LNER" },
  { code: "XC", name: "CrossCountry" },
  { code: "NT", name: "Northern" },
  { code: "LD", name: "Lumo" },
  { code: "GC", name: "Grand Central" },
];

export const stationName = (code: string) =>
  stations.find((s) => s.code === code)?.name ?? code;
