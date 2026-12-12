// Twin of ../newEMApple/lib/cities.ts: keep the two lists identical (vendors.city must use these canonical names).
// City list for the location picker, shared by the app and the API routes.
// `aliases` cover old/alternate spellings found in vendor data and reverse-geocoding ("Bellary" -> Ballari).

export type City = {
  name: string;
  state: string;
  aliases?: string[];
  /** MaterialCommunityIcons name: neutral architecture/landmark shapes only (no religious symbols). */
  icon?: string;
  popular?: boolean;
};

export const CITIES: City[] = [
  // Popular (shown as a grid)
  { name: "Bengaluru", state: "Karnataka", aliases: ["bangalore"], icon: "office-building-outline", popular: true },
  { name: "Mumbai", state: "Maharashtra", aliases: ["bombay", "navi mumbai", "thane"], icon: "gate", popular: true },
  { name: "Delhi NCR", state: "Delhi", aliases: ["delhi", "new delhi", "gurugram", "gurgaon", "noida", "faridabad", "ghaziabad"], icon: "castle", popular: true },
  { name: "Hyderabad", state: "Telangana", aliases: ["secunderabad"], icon: "domain", popular: true },
  { name: "Chennai", state: "Tamil Nadu", aliases: ["madras"], icon: "tower-beach", popular: true },
  { name: "Kolkata", state: "West Bengal", aliases: ["calcutta", "howrah"], icon: "bridge", popular: true },
  { name: "Pune", state: "Maharashtra", aliases: ["pimpri-chinchwad"], icon: "home-city-outline", popular: true },
  { name: "Ahmedabad", state: "Gujarat", aliases: ["gandhinagar"], icon: "city-variant-outline", popular: true },
  { name: "Jaipur", state: "Rajasthan", icon: "chess-rook", popular: true },
  { name: "Kochi", state: "Kerala", aliases: ["cochin", "ernakulam"], icon: "palm-tree", popular: true },
  { name: "Chandigarh", state: "Chandigarh", aliases: ["mohali", "panchkula"], icon: "hand-back-left-outline", popular: true },
  { name: "Lucknow", state: "Uttar Pradesh", icon: "bank-outline", popular: true },
  // Everyone else (A–Z list)
  { name: "Agra", state: "Uttar Pradesh" },
  { name: "Amritsar", state: "Punjab" },
  { name: "Ballari", state: "Karnataka", aliases: ["bellary"] },
  { name: "Belagavi", state: "Karnataka", aliases: ["belgaum"] },
  { name: "Bhopal", state: "Madhya Pradesh" },
  { name: "Bhubaneswar", state: "Odisha" },
  { name: "Coimbatore", state: "Tamil Nadu" },
  { name: "Davanagere", state: "Karnataka", aliases: ["davangere"] },
  { name: "Dehradun", state: "Uttarakhand" },
  { name: "Goa", state: "Goa", aliases: ["panaji", "panjim", "margao", "vasco da gama"] },
  { name: "Guwahati", state: "Assam" },
  { name: "Hosapete", state: "Karnataka", aliases: ["hospet"] },
  { name: "Hubballi-Dharwad", state: "Karnataka", aliases: ["hubballi", "hubli", "dharwad"] },
  { name: "Indore", state: "Madhya Pradesh" },
  { name: "Jodhpur", state: "Rajasthan" },
  { name: "Kalaburagi", state: "Karnataka", aliases: ["gulbarga"] },
  { name: "Madurai", state: "Tamil Nadu" },
  { name: "Mangaluru", state: "Karnataka", aliases: ["mangalore"] },
  { name: "Mysuru", state: "Karnataka", aliases: ["mysore"] },
  { name: "Nagpur", state: "Maharashtra" },
  { name: "Nashik", state: "Maharashtra" },
  { name: "Patna", state: "Bihar" },
  { name: "Surat", state: "Gujarat" },
  { name: "Thiruvananthapuram", state: "Kerala", aliases: ["trivandrum"] },
  { name: "Udaipur", state: "Rajasthan" },
  { name: "Udupi", state: "Karnataka", aliases: ["manipal"] },
  { name: "Vadodara", state: "Gujarat", aliases: ["baroda"] },
  { name: "Varanasi", state: "Uttar Pradesh", aliases: ["banaras", "benares", "kashi"] },
  { name: "Vijayawada", state: "Andhra Pradesh" },
  { name: "Visakhapatnam", state: "Andhra Pradesh", aliases: ["vizag"] },
];

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** All spellings that identify a city (its name plus aliases), lower-case. */
export const cityKeys = (c: City) => [norm(c.name), ...(c.aliases ?? []).map(norm)];

/** Resolves any spelling ("Bellary", "bangalore", "Hubli") to a CITIES entry, or null. */
export function findCity(raw: string | null | undefined): City | null {
  if (!raw) return null;
  const key = norm(raw);
  return CITIES.find((c) => cityKeys(c).includes(key)) ?? null;
}

/** Exact (case-insensitive) ILIKE patterns for matching `vendors.city` against a city and its aliases. */
export const cityPatterns = (c: City) => cityKeys(c).map((k) => k.replace(/[\\%_]/g, (ch) => `\\${ch}`));

/** Case-insensitive search over name, aliases and state. */
export function matchesCityQuery(c: City, q: string) {
  const s = norm(q);
  return !s || cityKeys(c).some((k) => k.includes(s)) || norm(c.state).includes(s);
}
