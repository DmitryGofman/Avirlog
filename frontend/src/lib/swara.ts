// Suggestions inspired by old books on Swara Yoga. AvirLog does not teach yoga:
// keep to everyday things, and never instruct yoga postures or breathing exercises.
// Every activity and every line after a log names the acts it comes from in
// swaraActs.ts, where the books are quoted by verse and page. Left out of the
// app on purpose: medicine, sex, war, magic, gambling, drink and fortune-telling.
import { act, cite, GROUPS, verdict, type SourceKey } from "./swaraActs.ts";
import type { NostrilState } from "../theme/theme.ts";

export interface Tip {
  text: string;
  /** Keys in swaraActs.ts. */
  acts: string[];
  /** Set when the wording follows one book in particular. */
  from?: SourceKey;
  /** The books name the kind of thing, not this one: "In line with ...". */
  near?: boolean;
}

export interface SwaraActivity extends Tip {
  label: string;
}

/** A claim from a study, not from a book. */
export interface SwaraStudy {
  label: string;
  text: string;
}

export interface SwaraInfo {
  sanskrit: string; // Ida / Pingala / Sushumna
  essence: string; // short qualifier line
  /** Finishes "A time for ...": the welcome pages and the table of the two sides. */
  brief: Tip;
  description: string;
  activities: SwaraActivity[];
  // What controlled studies add (see src/lib/research.ts for the papers and
  // how strong each one is). Worded as things to try, never as facts about
  // the side: the side-specific evidence is mixed.
  research: SwaraStudy[];
  tips: Tip[]; // rotating lines after a log
}

const NEAR = "In line with ";

export const SWARA: Record<NostrilState, SwaraInfo> = {
  left: {
    sanskrit: "Ida",
    essence: "Cooling · restful · inward",
    brief: { text: "friends, calm work and long journeys", acts: ["friends", "calm", "journey"] },
    description:
      "The moon’s side: cool, inward and receptive. The old books give it calm work and things meant to last: friendships, long journeys, a new start. It is often linked with the “rest and digest” side of the nervous system; studies on that are mixed.",
    activities: [
      { label: "Work", text: "Start something meant to last; calm or creative work", acts: ["lasting", "calm", "creative"] },
      { label: "People", text: "Friends, family, your boss; settle a disagreement", acts: ["friends", "family", "boss", "peace"] },
      { label: "Going", text: "Set out on a long journey; move into a new home", acts: ["journey", "move"] },
      { label: "Money", text: "Buy something to keep, save, give", acts: ["keep", "save", "give"] },
      { label: "Body", text: "Drink water; a hot bath", acts: ["drink", "hotbath"] },
    ],
    research: [
      { label: "Well supported", text: "Slow breathing, about six breaths a minute for five minutes, reliably raises heart-rate variability" },
      { label: "Well supported", text: "Hum on the out-breath: humming sharply raises nasal nitric oxide" },
      { label: "Mixed evidence", text: "Some small studies link left-nostril breathing to calmer autonomic readings; others find no side effect at all" },
      { label: "Well supported", text: "Short breaks of up to ten minutes modestly reduce fatigue and lift energy on average" },
    ],
    tips: [
      { text: "See a friend, or call one.", acts: ["friends"] },
      { text: "Settle a disagreement.", acts: ["peace"] },
      { text: "Start the thing you want to last.", acts: ["lasting"] },
      { text: "Ask your boss, or someone you look up to.", acts: ["boss"] },
      { text: "Set out now if the road is long.", acts: ["journey"] },
      { text: "Sign up for the course, or open page one.", acts: ["begin"] },
      { text: "Lend someone a hand.", acts: ["help"] },
      { text: "Give something away.", acts: ["give"] },
      { text: "Buy the thing you mean to keep for years.", acts: ["keep"] },
      { text: "Put some money aside.", acts: ["save"] },
      { text: "Spend an unhurried hour with family.", acts: ["family"] },
      { text: "Do quiet work. Save heavy work for the right.", acts: ["calm"] },
      { text: "Make something: draw it, design it, compose it.", acts: ["creative"] },
      { text: "Wear something new, or dress up a little.", acts: ["wear"] },
      { text: "Drink a glass of water.", acts: ["drink"] },
      { text: "Plant something, or tend the garden.", acts: ["garden"] },
      { text: "Have a hot bath. A cold one suits the right.", acts: ["hotbath"] },
      { text: "Stock up the kitchen.", acts: ["stock"] },
      { text: "Give up one small habit, starting today.", acts: ["habit"] },
      { text: "Going out? This is the side to leave on.", acts: ["leave"] },
      { text: "Creativity flows: draw, or envision ideas.", acts: ["creative"] },
      { text: "Sketch something small, just for yourself.", acts: ["creative"] },
      { text: "Doodle or colour with no goal in mind.", acts: ["creative"] },
      { text: "Jot down loose ideas without judging any.", acts: ["creative"] },
      { text: "Quiet time: call a friend, or rest.", acts: ["friends", "calm"] },
      { text: "Send a friend a kind, unhurried message.", acts: ["friends"] },
      { text: "Send a short thank-you for something specific.", acts: ["friends"], near: true },
      { text: "Water a plant and take your time.", acts: ["garden"] },
      { text: "Take a slow sip and notice the temperature.", acts: ["drink"] },
      { text: "Sip warm tea and watch the view outside.", acts: ["calm"], near: true },
      { text: "Unwind: put the phone away for ten minutes.", acts: ["calm"], near: true },
      { text: "The moon is with you — soften, slow down, receive.", acts: ["calm"], near: true },
      { text: "Cool and calm. Let the day settle into you.", acts: ["calm"], near: true },
      { text: "Rest is not idleness. Let your mind wander freely.", acts: ["calm"], near: true },
      { text: "A good hour to feel, imagine, and restore.", acts: ["calm"], near: true },
      { text: "Let go of the rush. This is a window for peace.", acts: ["calm"], near: true },
      { text: "Dim the lights and tidy one small corner.", acts: ["calm"], near: true },
      { text: "Take a screen break, one song long.", acts: ["calm"], near: true },
      { text: "Take two minutes with nothing playing.", acts: ["calm"], near: true },
    ],
  },
  right: {
    sanskrit: "Pingala",
    essence: "Warming · active · outward",
    brief: { text: "exercise, hard work and a meal", acts: ["exercise", "hard", "eat"] },
    description:
      "The sun’s side: warm, outward and active. The old books give it hard, hot and quick things: exercise, a meal, trade, difficult study. It is often linked with the “fight or flight” side of the nervous system; studies on that are mixed.",
    activities: [
      { label: "Work", text: "Hard or physical work, technical study, letters, giving a talk", acts: ["hard", "study", "write", "teach"] },
      { label: "People", text: "Argue a point", acts: ["argue"] },
      { label: "Going", text: "Somewhere near; climb, ride, come home", acts: ["near", "climb", "drive", "home"] },
      { label: "Money", text: "Everyday buying and selling", acts: ["trade"] },
      { label: "Body", text: "Exercise, a meal, a bath, bed", acts: ["exercise", "eat", "bath", "bed"] },
    ],
    research: [
      { label: "Small studies", text: "Right-nostril breathing raised oxygen use in one trial; a brisk walk or a demanding task fits that picture" },
      { label: "Well supported", text: "If you would rather wind down, slow breathing calms whichever side is open" },
      { label: "Mixed evidence", text: "Controlled tests have also found no difference between the sides, so treat this as something to notice in yourself" },
      { label: "Small studies", text: "Walking helped people come up with more creative ideas in experiments" },
      { label: "Mixed evidence", text: "Among 289 volunteers, left- and right-dominant people did equally well on a letter-search task" },
    ],
    tips: [
      { text: "Eat now. This is the side for a meal.", acts: ["eat"] },
      { text: "Go for a run, or train hard.", acts: ["exercise"] },
      { text: "Open the hard problem: maths, code, a hard text.", acts: ["study"] },
      { text: "Write the letter or the email you owe.", acts: ["write"] },
      { text: "Do the shopping, or sell what you no longer need.", acts: ["trade"] },
      { text: "Do the hardest job on your list.", acts: ["hard"] },
      { text: "Explain it to someone, or give the talk.", acts: ["teach"] },
      { text: "Take the stairs, or a hill.", acts: ["climb"] },
      { text: "Head home. This is the side to arrive on.", acts: ["home"] },
      { text: "Go somewhere near. Save long trips for the left.", acts: ["near"] },
      { text: "Set up the new machine.", acts: ["machine"] },
      { text: "Have a bath or a shower.", acts: ["bath"] },
      { text: "Take a cold shower. A hot one suits the left.", acts: ["coldbath"] },
      { text: "Go to bed, if it is late.", acts: ["bed"] },
      { text: "Make your case. Argue the point.", acts: ["argue"] },
      { text: "Try the thing that takes some courage.", acts: ["bold"] },
      { text: "Swim a few lengths.", acts: ["swim"] },
      { text: "Work with your hands: wood, stone, tools.", acts: ["craft"] },
      { text: "Take the bike out.", acts: ["drive"] },
      { text: "Celebrate something.", acts: ["party"] },
      { text: "Energy’s up — do a workout or an active task.", acts: ["exercise", "hard"] },
      { text: "Feeling energized: try a brisk run or cycling.", acts: ["exercise", "drive"] },
      { text: "Go for a short jog or bike ride.", acts: ["exercise", "drive"] },
      { text: "Get moving: do a quick workout or power walk.", acts: ["exercise"] },
      { text: "Walk briskly outside for ten minutes.", acts: ["exercise"] },
      { text: "Do a set of squats or push-ups.", acts: ["exercise"] },
      { text: "Put on one song and move until it ends.", acts: ["exercise"], near: true },
      { text: "Stand up and stretch before your next task.", acts: ["exercise"], near: true },
      { text: "Walk a lap around the room while you think.", acts: ["exercise"], near: true },
      { text: "Boost your energy with a brisk walk or the stairs.", acts: ["exercise", "climb"] },
      { text: "Take the stairs instead of the lift.", acts: ["climb"] },
      { text: "Time to focus: solve a hard problem.", acts: ["study"] },
      { text: "Dive into a puzzle or a tricky spreadsheet.", acts: ["study"] },
      { text: "Take a short walk and solve a problem on the way.", acts: ["study", "exercise"] },
      { text: "Sharp and clear. Great time to think and do.", acts: ["study"], near: true },
      { text: "Fire in the mind. Solve, and push forward.", acts: ["study", "hard"], near: true },
      { text: "Explain a tricky idea aloud in plain language.", acts: ["teach"] },
      { text: "Clear five messages from your inbox.", acts: ["write"] },
      { text: "Write the first line of what you’ve put off.", acts: ["write"] },
      { text: "Pick your hardest task and give it 25 minutes.", acts: ["hard"] },
      { text: "Momentum is on your side. Start the hard thing.", acts: ["hard"] },
      { text: "Open the file you’ve been avoiding. Make one edit.", acts: ["hard"], near: true },
      { text: "Clear your desk, then start a focused sprint.", acts: ["hard"], near: true },
      { text: "Channel the heat: finish what the day began.", acts: ["hard"], near: true },
      { text: "Fuel in the tank. Put it toward what matters.", acts: ["hard"], near: true },
      { text: "Strike while it’s hot — one bold move now.", acts: ["bold"] },
      { text: "Pingala flows — be direct, be strong, be swift.", acts: ["hard", "bold"], near: true },
    ],
  },
  both: {
    sanskrit: "Sushumna",
    essence: "Balanced · still · in between",
    brief: { text: "sitting still", acts: ["sit"] },
    description:
      "Both sides flow evenly, often for a short while as one side hands over to the other. The old books keep this time for stillness, and ask you to leave everything else for later.",
    activities: [
      { label: "Work", text: "Put it down, or take what needs least effort", acts: ["stop"] },
      { label: "Deciding", text: "Leave it for later", acts: ["decide"] },
      { label: "Going", text: "Wait before you set off", acts: ["journey"] },
      { label: "Food", text: "Very little, or wait", acts: ["eat"] },
      { label: "Quiet", text: "Sit still, or pray if you pray", acts: ["sit", "pray"] },
    ],
    research: [
      { label: "Well supported", text: "Breathing through the nose rather than the mouth lowered blood pressure and raised vagal tone in a small trial" },
      { label: "Well supported", text: "A few minutes of slow, even breathing is a good use of a balanced moment" },
      { label: "Tradition", text: "The link between equal flow and meditation comes from tradition; it is not a measured finding" },
      { label: "Small studies", text: "Some beginners did better on attention tasks after a ten-minute guided meditation; they were not chosen for equal airflow" },
    ],
    tips: [
      { text: "Put work down until one side takes the lead.", acts: ["stop"] },
      { text: "Sit still for a few minutes.", acts: ["sit"] },
      { text: "Leave the big decision for later.", acts: ["decide"] },
      { text: "Wait a little before you set off.", acts: ["journey"] },
      { text: "Say a prayer, if you pray.", acts: ["pray"] },
      { text: "Let the meal wait, or eat very little.", acts: ["eat"] },
      { text: "If you must work, take the easiest job.", acts: ["stop"], from: "MB" },
      { text: "Start nothing new just now.", acts: ["lasting"] },
      { text: "Flicking side to side? Rest. Steady? Sit quietly.", acts: ["stop"], from: "SV" },
      { text: "Do nothing for a moment. One side will open soon.", acts: ["stop"] },
      { text: "Balanced mind: perfect for meditation.", acts: ["sit"] },
      { text: "Perfect equilibrium. Meditate, or simply be.", acts: ["sit"] },
      { text: "A rare and open door — sit quietly for a moment.", acts: ["sit"] },
      { text: "Sit for five quiet minutes and watch your breath.", acts: ["sit"] },
      { text: "Sit a minute and notice both sides breathing.", acts: ["sit"] },
      { text: "Sushumna flows — an auspicious time for quiet.", acts: ["sit"] },
      { text: "Sun and moon in balance. The mind grows still.", acts: ["sit"], near: true },
      { text: "Center found. Let awareness rest where it is.", acts: ["sit"], near: true },
      { text: "Both currents meet. Breathe, and notice.", acts: ["sit"], near: true },
      { text: "Stillness at the crossroads. Savor it.", acts: ["sit"], near: true },
      { text: "Follow one natural breath from beginning to end.", acts: ["sit"], near: true },
      { text: "Feel the air at both nostrils. Change nothing.", acts: ["sit"], near: true },
      { text: "If your mind wanders, come back to the breath.", acts: ["sit"], near: true },
      { text: "Notice three sounds around you.", acts: ["sit"], near: true },
      { text: "Notice the nearest sound, then the farthest.", acts: ["sit"], near: true },
      { text: "Notice one sensation without trying to change it.", acts: ["sit"], near: true },
      { text: "Notice the temperature of the air on your skin.", acts: ["sit"], near: true },
      { text: "Scan your body slowly, head to toe.", acts: ["sit"], near: true },
      { text: "Rest your hands and let your jaw soften.", acts: ["sit"], near: true },
      { text: "Feel both feet against the floor.", acts: ["sit"], near: true },
      { text: "Look at one object for a full minute.", acts: ["sit"], near: true },
      { text: "Find a new detail in a familiar object.", acts: ["sit"], near: true },
      { text: "Sit by a window and watch the light shift.", acts: ["sit"], near: true },
      { text: "Name how you feel in a single word.", acts: ["sit"], near: true },
      { text: "Enjoy this balanced state — rest a little.", acts: ["stop"] },
      { text: "Pause between tasks and check in with yourself.", acts: ["stop"] },
      { text: "Pause before you start the next task.", acts: ["stop"] },
      { text: "Neither pushing nor resting — just present.", acts: ["stop"], near: true },
    ],
  },
};

/**
 * Where a tip comes from: the first two books that say so, by verse or page (one,
 * for a line that is only near what it says), and a word if another differs.
 */
export function tipSource(tip: Tip, state: NostrilState): string {
  const named = (tip.near ? NEAR : "") + cite(tip.acts, state, tip.from).split(" · ").slice(0, tip.near ? 1 : 2).join(" · ");
  const differ = tip.acts.some((k) => ["most", "split", "few"].includes(verdict(act(k), state)));
  return differ ? `${named} · books differ` : named;
}

/** One entry of the Tips tab: lines that share their books, and any against. */
export interface MapLine {
  texts: string[];
  source: string;
  /** "Right instead: Shiva Swarodaya v. 120", where a book says otherwise. */
  other: string[];
}

const SIDES: NostrilState[] = ["left", "both", "right"];
const LABEL = { left: "Left", both: "Both", right: "Right" };
const says = (keys: string[], side: NostrilState) => keys.some((k) => act(k).says.some((s) => s[1] === side));
const line = (tip: Tip, side: NostrilState): MapLine => ({
  texts: [tip.text],
  source: (tip.near ? NEAR : "") + cite(tip.acts, side, tip.from),
  other: says(tip.acts, side)
    ? SIDES.filter((s) => s !== side && says(tip.acts, s)).map((s) => `${LABEL[s]} instead: ${cite(tip.acts, s)}`)
    : [],
});

/** All the lines that can follow a log on this side, by topic. */
export function tipTopics(side: NostrilState): { name: string; lines: MapLine[] }[] {
  // Lines about calm itself are not work. An act that is only ever advised
  // against has no group; it is about work.
  const topicOf = (tip: Tip) =>
    tip.near && tip.acts[0] === "calm"
      ? GROUPS[GROUPS.length - 1]
      : (GROUPS.find((g) => g.acts.some((a) => a.key === tip.acts[0])) ?? GROUPS[0]);
  return GROUPS.map((g) => {
    const lines: MapLine[] = [];
    for (const tip of SWARA[side].tips.filter((t) => topicOf(t) === g)) {
      const next = line(tip, side);
      const same = lines.find((l) => l.source === next.source);
      if (same) same.texts.push(tip.text);
      else lines.push(next);
    }
    return { name: g.name, lines };
  }).filter((g) => g.lines.length);
}

/** Acts the app does not bring up: health, sex, gambling, drink, and yoga itself. */
export const LEFT_OUT = ["medicine", "sex", "gamble", "alcohol", "bowels", "pee", "yoga"];

/** What else the books put on this side, though it never shows as a tip. */
export function alsoSaid(side: NostrilState): MapLine[] {
  const told = new Set(SWARA[side].tips.flatMap((t) => t.acts));
  return GROUPS.flatMap((g) => g.acts)
    .filter((a) => !told.has(a.key) && !LEFT_OUT.includes(a.key) && ["yes", "most", "split"].includes(verdict(a, side)))
    .map((a) => line({ text: a.name, acts: [a.key] }, side));
}

// Rotate through the tips, avoiding an immediate repeat per state.
const lastIndex: Partial<Record<NostrilState, number>> = {};

export function pickTip(state: NostrilState): Tip {
  const tips = SWARA[state].tips;
  let i = Math.floor(Math.random() * tips.length);
  if (tips.length > 1 && i === lastIndex[state]) {
    i = (i + 1) % tips.length;
  }
  lastIndex[state] = i;
  return tips[i];
}
