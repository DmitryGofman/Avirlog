// What the old books say to do on each side, act by act, with the place in the
// book. Read from the books themselves on 2026-12-28 and put in our own words.
// The one source for the line after a log and the Tips tab (swara.ts), and
// for the written map: run `node docs/swara-activities.build.ts` after a change.
// Tradition, not a measured effect.
type Side = "left" | "right" | "both";

export type SourceKey = "SS" | "MB" | "RA" | "SV";
export const SOURCES: Record<SourceKey, { short: string; full: string; unit: string }> = {
  SS: { short: "Shiva Swarodaya", full: "Shiva Swarodaya, the Sanskrit text as translated in Swami Muktibodhananda, Swara Yoga (Bihar School of Yoga, 1984)", unit: "v." },
  RA: { short: "Rangacharya", full: "A. S. Rangacharya, Swara Sastra: The Key to Correct Breathing (Eluru, 1965)", unit: "p." },
  SV: { short: "Sivananda", full: "Swami Sivananda, Svara Yoga (Divine Life Society, 1954; 2011 printing)", unit: "p." },
  MB: { short: "Muktibodhananda", full: "Swami Muktibodhananda, Swara Yoga, the commentary in chapters 18 and 19", unit: "p." },
};

/** Source, side, verse or page, and what it says where that needs saying. */
export type Say = [SourceKey, Side, string, string?];
export interface Act {
  key: string;
  name: string;
  says: Say[];
  /** Books that name it as a thing not to do while both sides flow. */
  notBoth?: [SourceKey, string][];
}
export interface Group {
  name: string;
  acts: Act[];
}

export const GROUPS: Group[] = [
  {
    name: "Work and making",
    acts: [
      { key: "lasting", name: "Start something meant to last", says: [["SS", "left", "102"], ["RA", "left", "8"], ["SV", "left", "32"], ["MB", "left", "101", "start work on the left"]], notBoth: [["SS", "124"], ["SV", "24"]] },
      { key: "calm", name: "Calm, quiet work", says: [["SS", "left", "60, 104"], ["SV", "left", "45"], ["MB", "left", "99"]] },
      { key: "creative", name: "Creative work", says: [["MB", "left", "99"]] },
      { key: "hard", name: "Hard, forceful work", says: [["SS", "right", "61, 123"], ["RA", "right", "11"], ["SV", "right", "45"], ["MB", "right", "99"]] },
      { key: "bold", name: "A bold or risky challenge", says: [["SS", "right", "121, 123"], ["MB", "right", "99"]] },
      { key: "newjob", name: "Take up a new job or role", says: [["SV", "left", "32"]] },
      { key: "hire", name: "Hire someone", says: [["SV", "left", "51"]] },
      { key: "build", name: "Build a house or a wall", says: [["SS", "left", "102, 103"], ["RA", "left", "9"], ["SV", "left", "32, 48"]] },
      { key: "craft", name: "Cut wood, break stone, polish", says: [["SS", "right", "116"]] },
      { key: "machine", name: "Set up a machine", says: [["RA", "right", "11"]] },
      { key: "garden", name: "Garden, sow, farm", says: [["SS", "left", "105"], ["SS", "right", "120", "cultivating"], ["RA", "left", "10", "laying out parks and gardens"], ["SV", "left", "32, 48"], ["SV", "right", "51", "sowing seeds"], ["MB", "left", "99", "sowing seeds"], ["MB", "right", "100", "agriculture"]] },
    ],
  },
  {
    name: "Study, words and music",
    acts: [
      { key: "begin", name: "Begin a course or a new subject", says: [["SS", "left", "106"], ["SV", "left", "32, 48, 51"]] },
      { key: "study", name: "Hard study: science, maths, difficult texts", says: [["SS", "right", "114, 116"], ["RA", "right", "11, 12"], ["SV", "right", "51"], ["SV", "left", "48", "study, in a general list"], ["MB", "right", "100"]] },
      { key: "write", name: "Write letters or articles", says: [["SS", "right", "119"], ["RA", "right", "12"], ["SV", "right", "51"]] },
      { key: "teach", name: "Teach, or give a talk", says: [["SS", "right", "114", "difficult subjects"], ["RA", "right", "12"], ["SV", "right", "51"], ["MB", "right", "97", "listeners were more attentive"]] },
      { key: "music", name: "Sing, play or listen to music, dance", says: [["SS", "left", "109"], ["MB", "left", "99"], ["RA", "right", "11", "practising music"], ["SV", "right", "51", "performing music"]] },
    ],
  },
  {
    name: "People",
    acts: [
      { key: "friends", name: "Meet friends", says: [["SS", "left", "104, 106"], ["RA", "left", "10"], ["SV", "left", "32, 48"]] },
      { key: "family", name: "Spend time with family", says: [["SS", "left", "106, 110"], ["SV", "left", "32"]] },
      { key: "boss", name: "See your boss, a teacher or an elder", says: [["SS", "left", "104, 107, 110"], ["SS", "right", "121", "an audience with the king"], ["RA", "left", "10"], ["SV", "left", "32, 51"], ["MB", "left", "99"]] },
      { key: "peace", name: "Settle a disagreement, negotiate, agree", says: [["SS", "left", "105"], ["RA", "left", "10"], ["SV", "left", "51"], ["MB", "left", "99"]] },
      { key: "argue", name: "Argue a point, oppose, confront", says: [["SS", "right", "121"], ["RA", "right", "11, 12"], ["SV", "right", "51"], ["MB", "right", "100"]] },
      { key: "help", name: "Help someone, serve, volunteer", says: [["SS", "left", "105, 108, 110"], ["RA", "left", "10, 11"], ["MB", "left", "99"]] },
      { key: "give", name: "Give to charity, give a gift", says: [["SS", "left", "103, 108"], ["SS", "right", "120", "donating"], ["RA", "left", "10", "charity"], ["RA", "right", "12", "making a gift"], ["SV", "left", "51"], ["MB", "left", "99"]], notBoth: [["SS", "132"]] },
      { key: "marry", name: "Marry", says: [["SS", "left", "103, 231"], ["RA", "left", "10"], ["SV", "left", "32, 48, 51"], ["MB", "left", "99"]] },
      { key: "sex", name: "Sex", says: [["SS", "right", "121, 122", "written for a man"], ["RA", "right", "11", "the man on the right, the woman on the left"], ["MB", "right", "100", "for a man"], ["MB", "left", "99", "for a woman"]] },
    ],
  },
  {
    name: "Going places",
    acts: [
      { key: "journey", name: "Set out on a long journey", says: [["SS", "left", "94, 98, 102"], ["SS", "right", "116", "\u201ctravelling\u201d, in a list"], ["RA", "left", "9"], ["SV", "left", "32, 48, 51"], ["MB", "left", "99"], ["MB", "right", "100", "\u201ctravel\u201d, in a list"]], notBoth: [["SS", "133"]] },
      { key: "near", name: "Go somewhere near", says: [["SS", "right", "94"]], notBoth: [["SS", "133"]] },
      { key: "leave", name: "Leave the house", says: [["SS", "left", "59, 105"]], notBoth: [["SS", "133"]] },
      { key: "home", name: "Come home", says: [["SS", "right", "59, 98"], ["RA", "right", "11"], ["SV", "right", "51"]] },
      { key: "move", name: "Move into a new home", says: [["SS", "left", "105"], ["SV", "left", "48, 51"]] },
      { key: "drive", name: "Drive or ride", says: [["SS", "right", "117, 119"], ["SS", "left", "108", "mounting an elephant or horse"], ["SV", "right", "51"], ["MB", "right", "100"]] },
      { key: "climb", name: "Climb: a mountain, or the stairs", says: [["SS", "right", "117"], ["RA", "right", "11", "even the upper floors of a building"]] },
      { key: "sail", name: "Go by sea", says: [["SS", "right", "114"], ["RA", "right", "11"]] },
    ],
  },
  {
    name: "Money and things",
    acts: [
      { key: "trade", name: "Everyday buying and selling", says: [["SS", "right", "120"], ["SS", "left", "104", "doing commercial business"], ["RA", "right", "12"], ["SV", "right", "51"], ["SV", "left", "51", "selling a commodity"], ["MB", "right", "100"]] },
      { key: "keep", name: "Buy something to keep: jewellery, land, a house", says: [["SS", "left", "102, 103, 109"], ["SV", "left", "51"], ["MB", "left", "99"]] },
      { key: "save", name: "Put money away, invest", says: [["SS", "left", "108"], ["SV", "left", "51"]] },
      { key: "stock", name: "Stock up on food or firewood", says: [["SS", "left", "102, 104, 110"], ["SV", "left", "51"]] },
      { key: "wear", name: "Wear something new, dress up", says: [["SS", "left", "103, 109"], ["RA", "left", "8, 10"], ["SV", "left", "32, 51"]] },
      { key: "gamble", name: "Gamble", says: [["SS", "right", "117"], ["SV", "right", "51"]] },
    ],
  },
  {
    name: "Body and home",
    acts: [
      { key: "eat", name: "Eat a meal", says: [["SS", "right", "121, 122"], ["RA", "right", "12"], ["SV", "right", "32, 48, 51"], ["SV", "left", "42, 43", "\u201ceat well\u201d on the left, moderately on the right"], ["MB", "right", "99"]], notBoth: [["SV", "42"]] },
      { key: "hotfood", name: "Eat hot, spicy or oily food", says: [["MB", "left", "101"]] },
      { key: "coldfood", name: "Eat ice, yoghurt or cold food", says: [["MB", "right", "101"]] },
      { key: "drink", name: "Drink water", says: [["MB", "left", "99"]] },
      { key: "alcohol", name: "Drink alcohol", says: [["SS", "right", "115", "listed among \u201cthe worst and meanest actions\u201d"], ["MB", "right", "99"]] },
      { key: "exercise", name: "Exercise", says: [["SS", "right", "118"], ["RA", "right", "12"], ["SV", "right", "48"], ["MB", "right", "99"]] },
      { key: "swim", name: "Swim", says: [["SS", "right", "119"], ["SV", "right", "43", "bathing in a river or tank"]] },
      { key: "bath", name: "Bathe", says: [["SS", "right", "121"], ["RA", "right", "12"], ["SV", "right", "32, 43, 51"]] },
      { key: "coldbath", name: "A cold bath or shower", says: [["MB", "right", "101"]] },
      { key: "hotbath", name: "A hot bath", says: [["MB", "left", "101"]] },
      { key: "bed", name: "Go to bed", says: [["SS", "right", "122"], ["SV", "right", "31, 51"]] },
      { key: "getup", name: "Get out of bed", says: [["MB", "left", "99"]] },
      { key: "pee", name: "Pass water", says: [["MB", "left", "99, 101"]] },
      { key: "bowels", name: "Move the bowels", says: [["MB", "right", "96, 99"]] },
      { key: "medicine", name: "Take medicine", says: [["SS", "left", "104, 107"], ["SS", "right", "119", "healing and using medicines"], ["RA", "left", "10"], ["SV", "left", "48"], ["SV", "right", "51", "beginning treatment"], ["MB", "left", "99"]] },
      { key: "habit", name: "Give up a bad habit", says: [["SV", "left", "51"]] },
      { key: "party", name: "Enjoy yourself, celebrate", says: [["SS", "right", "121, 122"], ["RA", "right", "12"]] },
      { key: "pet", name: "Bring an animal home", says: [["SS", "left", "107"]] },
    ],
  },
  {
    name: "Quiet and spirit",
    acts: [
      { key: "sit", name: "Meditate, sit still", says: [["SS", "both", "130, 136"], ["RA", "both", "13"], ["SV", "both", "24, 32, 45, 51"], ["MB", "both", "100"]] },
      { key: "yoga", name: "Practise yoga", says: [["SS", "both", "130"], ["SS", "left", "112"], ["RA", "both", "13"], ["MB", "both", "100"]] },
      { key: "pray", name: "Pray", says: [["SS", "both", "129"], ["RA", "both", "13"]] },
      { key: "mantra", name: "Repeat a mantra", says: [["SS", "left", "106"], ["MB", "left", "99"], ["RA", "both", "13"]] },
      { key: "holy", name: "Enter a holy place, hold a ceremony", says: [["SS", "left", "103, 106"], ["RA", "left", "9, 10"], ["SV", "left", "48, 51"], ["MB", "left", "99"]] },
      { key: "stop", name: "Put work down", says: [["SS", "both", "124, 128"], ["RA", "both", "13"], ["SV", "both", "24"], ["MB", "both", "100", "only what needs least effort"]] },
    ],
  },
];

/** Things only said against, while both sides flow. */
const DECIDE: Act = { key: "decide", name: "Make a decision", says: [], notBoth: [["SV", "24"], ["SS", "128"]] };

export const ACTS: Act[] = [...GROUPS.flatMap((g) => g.acts), DECIDE];
const BY_KEY = new Map(ACTS.map((a) => [a.key, a]));
export const act = (key: string): Act => {
  const found = BY_KEY.get(key);
  if (!found) throw new Error(`No act called ${key}`);
  return found;
};

/**
 * yes: every book that names it puts it on this side. most / split / few: the
 * books disagree, and more, as many or fewer of them put it here. no: it
 * belongs to another side. unsaid: no book gives it a side.
 */
export type Verdict = "yes" | "most" | "split" | "few" | "no" | "unsaid";
const books = (a: Act, test: (side: Side) => boolean) => new Set(a.says.filter((s) => test(s[1])).map((s) => s[0]));

export function verdict(a: Act, side: Side): Verdict {
  const here = books(a, (s) => s === side).size;
  const there = books(a, (s) => s !== side).size;
  if (side === "both" && !here) return "no";
  if (!here && !there) return "unsaid";
  if (!here) return "no";
  if (!there) return "yes";
  return here > there ? "most" : here === there ? "split" : "few";
}

/** The side most books give it, or null when they are even or silent. */
export function bestSide(a: Act): Side | null {
  const [first, second] = (["left", "right", "both"] as Side[])
    .map((s) => ({ s, n: books(a, (x) => x === s).size }))
    .sort((x, y) => y.n - x.n);
  return first.n > second.n ? first.s : null;
}

/** "Shiva Swarodaya v. 102 · Rangacharya p. 9": who puts these acts on this side. */
export function cite(keys: string[], side: Side, only?: SourceKey): string {
  const refs = new Map<SourceKey, Set<string>>();
  const add = (k: SourceKey, ref: string) => {
    const set = refs.get(k) ?? new Set<string>();
    ref.split(", ").forEach((r) => set.add(r));
    refs.set(k, set);
  };
  for (const a of keys.map(act)) {
    for (const [k, s, ref] of a.says) if (s === side) add(k, ref);
    if (side === "both") for (const [k, ref] of a.notBoth ?? []) add(k, ref);
  }
  return (Object.keys(SOURCES) as SourceKey[])
    .filter((k) => refs.has(k) && (!only || k === only))
    .map((k) => `${SOURCES[k].short} ${SOURCES[k].unit} ${[...refs.get(k)!].sort((a, b) => +a - +b).join(", ")}`)
    .join(" · ");
}
