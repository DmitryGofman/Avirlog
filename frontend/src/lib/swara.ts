// Suggestions inspired by old books on Swara Yoga. AvirLog does not teach yoga:
// keep to everyday things, and never instruct yoga postures or breathing exercises.
// Maps each logged nostril state to its energetic meaning, recommended
// activities, and a set of short rotating recommendation lines shown after a
// log (per the module's "popup recommendation" UX copy).
import { NostrilState } from "@/src/theme/theme";

export interface SwaraActivity {
  label: string;
  text: string;
}

export interface SwaraInfo {
  sanskrit: string; // Ida / Pingala / Sushumna
  essence: string; // short qualifier line
  description: string;
  activities: SwaraActivity[];
  // What controlled studies add (see src/lib/research.ts for the papers and
  // how strong each one is). Worded as things to try, never as facts about
  // the side: the side-specific evidence is mixed.
  research: SwaraActivity[];
  messages: string[]; // rotating post-log recommendations
}

export const SWARA: Record<NostrilState, SwaraInfo> = {
  left: {
    sanskrit: "Ida",
    essence: "Cooling · restful · inward",
    description:
      "The moon’s side: cool, inward and receptive. Tradition calls it a time to rest, reflect, read and create. It is often linked with the “rest and digest” side of the nervous system; studies on that are mixed.",
    activities: [
      { label: "Physical", text: "Gentle movement: stretching, a slow walk" },
      { label: "Mental", text: "Reading, creative writing, meditation" },
      { label: "Social", text: "Quiet family time, journaling; avoid heated debate" },
      { label: "Breathing", text: "Slow, easy breaths through the nose" },
      { label: "Timing", text: "Evening or rest periods — to unwind" },
    ],
    research: [
      { label: "Well supported", text: "Slow breathing, about six breaths a minute for five minutes, reliably raises heart-rate variability" },
      { label: "Well supported", text: "Hum on the out-breath: humming sharply raises nasal nitric oxide" },
      { label: "Mixed evidence", text: "Some small studies link left-nostril breathing to calmer autonomic readings; others find no side effect at all" },
      { label: "Well supported", text: "Short breaks of up to ten minutes modestly reduce fatigue and lift energy on average" },
    ],
    messages: [
      "Calm mode: read, journal or meditate quietly.",
      "Creativity flows: write, draw, or envision ideas.",
      "A gentle stretch is ideal right now.",
      "Relax: take deep slow breaths or a warm bath.",
      "Quiet time: call a friend, listen to music, or rest.",
      "Unwind: put the phone away for ten minutes.",
      "The moon is with you — soften, slow down, receive.",
      "Cool and calm. Let the day settle into you.",
      "Rest is not idleness. Let your mind wander freely.",
      "A good hour to feel, imagine, and restore.",
      "Breathe long and low. Nothing to chase right now.",
      "Ida flows — nourish yourself and be gentle.",
      "Let go of the rush. This is a window for peace.",
      "Cool water over warm stone. Ease into stillness.",
      "Sip warm tea and watch the view outside.",
      "Sketch something small, just for yourself.",
      "Breathe slowly, about six a minute, for five minutes.",
      "Hum softly on a long out-breath.",
      "Put on slow music and let your shoulders drop.",
      "Read a few gentle pages of something you love.",
      "Write three lines about how today felt.",
      "Stroll with no destination and no pace to keep.",
      "Stretch your neck and shoulders, slowly.",
      "Dim the lights and tidy one small corner.",
      "Doodle or colour with no goal in mind.",
      "Send a friend a kind, unhurried message.",
      "Close your eyes and hear a favourite album.",
      "Jot down loose ideas without judging any.",
      "Water a plant and take your time.",
      "Let your shoulders drop as you breathe out.",
      "Unclench your hands and rest them in your lap.",
      "Let your jaw relax and your teeth drift apart.",
      "Stretch your fingers after a long spell of typing or scrolling.",
      "Take a short walk with your phone tucked away.",
      "Rest your eyes on something in the distance.",
      "Take a break from the screen for the length of one song.",
      "Play a familiar song and listen for the quietest instrument.",
      "Take a slow sip and notice the temperature.",
      "Give yourself two minutes with nothing playing in the background.",
      "Write down one thing that can wait until tomorrow.",
      "Send a short thank-you for something specific.",
      "Read a favourite poem aloud, slowly.",
      "Think of a small moment today you’d like to remember.",
      "Choose one small thing to leave out of your next hour.",
    ],
  },
  right: {
    sanskrit: "Pingala",
    essence: "Warming · active · outward",
    description:
      "The sun’s side: warm, outward and active. Tradition calls it a time to exercise, plan, decide and lead. It is often linked with the “fight or flight” side of the nervous system; studies on that are mixed.",
    activities: [
      { label: "Physical", text: "Intensive exercise — running, HIIT, sports" },
      { label: "Mental", text: "Analytical tasks, strategic planning, debate" },
      { label: "Social", text: "Active networking, competitive games" },
      { label: "Breathing", text: "Easy breaths through the nose while you move" },
      { label: "Timing", text: "Morning or midday — peak energy" },
    ],
    research: [
      { label: "Small studies", text: "Right-nostril breathing raised oxygen use in one trial; a brisk walk or a demanding task fits that picture" },
      { label: "Well supported", text: "If you would rather wind down, slow breathing calms whichever side is open" },
      { label: "Mixed evidence", text: "Controlled tests have also found no difference between the sides, so treat this as something to notice in yourself" },
      { label: "Small studies", text: "Walking helped people come up with more creative ideas in experiments" },
      { label: "Mixed evidence", text: "Among 289 volunteers, left- and right-dominant people did equally well on a letter-search task" },
    ],
    messages: [
      "Energy’s up — tackle a workout or active task now.",
      "Feeling energized: try a brisk run or cycling.",
      "Time to focus: solve a problem or plan your day.",
      "Get moving: do a quick workout or power walk.",
      "Engage with others: schedule a meeting or group activity.",
      "Boost your energy with a brisk walk or the stairs.",
      "The sun is with you — act, decide, and build.",
      "Momentum is on your side. Start the hard thing.",
      "Sharp and clear. Great time to think and do.",
      "Channel the heat: finish what the day began.",
      "Strike while it’s hot — one bold move now.",
      "Pingala flows — be direct, be strong, be swift.",
      "Fuel in the tank. Put it toward what matters.",
      "Fire in the mind. Solve, plan, and push forward.",
      "Walk briskly outside for ten minutes.",
      "Pick your hardest task and give it 25 minutes.",
      "Step into daylight and wake up your eyes.",
      "Write down today’s top three priorities.",
      "Do a set of squats or push-ups.",
      "Make the call you’ve been putting off.",
      "Take the stairs instead of the lift.",
      "Clear five messages from your inbox.",
      "Dive into a puzzle or a tricky spreadsheet.",
      "Settle the choice you’ve been weighing.",
      "Go for a short jog or bike ride.",
      "Take your next call while walking.",
      "Clear your desk, then start a focused sprint.",
      "Sketch tomorrow’s plan in five clear lines.",
      "Put on one song and move until it ends.",
      "Stand up and stretch before your next task.",
      "Walk a lap around the room while you think.",
      "Pick one task and give it ten uninterrupted minutes.",
      "Write the first sentence of something you’ve been putting off.",
      "Open the file you’ve been avoiding and make one small edit.",
      "Turn a vague goal into a specific next step.",
      "Break a big task into steps small enough to finish today.",
      "Write down the decision you’re trying to make in one sentence.",
      "Explain a tricky idea aloud in plain language.",
      "Take a short walk and come up with three ways to solve a problem.",
      "Invite someone to join you for a walk.",
      "Make a rough first version using what you have on hand.",
      "Finish a small task you can do in under two minutes.",
      "Check your energy before choosing how fast to move.",
    ],
  },
  both: {
    sanskrit: "Sushumna",
    essence: "Balanced · meditative · harmonious",
    description:
      "Both sides flow evenly, often for a short while as one side hands over to the other. Tradition keeps this time for meditation and stillness.",
    activities: [
      { label: "Physical", text: "Moderate exercise; flexibility work" },
      { label: "Mental", text: "Deep concentration, study, creative brainstorming" },
      { label: "Social", text: "Group meditation or calm conversation" },
      { label: "Breathing", text: "Quiet, even breaths through the nose" },
      { label: "Timing", text: "During equal flow — often around midday" },
    ],
    research: [
      { label: "Well supported", text: "Breathing through the nose rather than the mouth lowered blood pressure and raised vagal tone in a small trial" },
      { label: "Well supported", text: "A few minutes of slow, even breathing is a good use of a balanced moment" },
      { label: "Tradition", text: "The link between equal flow and meditation comes from tradition; it is not a measured finding" },
      { label: "Small studies", text: "Some beginners did better on attention tasks after a ten-minute guided meditation; they were not chosen for equal airflow" },
    ],
    messages: [
      "Balanced mind: perfect for meditation or study.",
      "Deep focus: try breathing exercises or creative work.",
      "Harmonious energy: great for mindful tasks.",
      "Social balance: have a calm discussion or family time.",
      "Sit a minute and notice both sides breathing.",
      "Enjoy this balanced state — maybe journal or rest.",
      "A rare and open door — sit quietly for a moment.",
      "Sun and moon in balance. The mind grows still.",
      "Perfect equilibrium. Meditate, or simply be.",
      "Neither pushing nor resting — just present.",
      "Sushumna flows — an auspicious time for quiet.",
      "Center found. Let awareness rest where it is.",
      "Both currents meet. Breathe, and notice.",
      "Stillness at the crossroads. Savor it.",
      "Sit for five quiet minutes and watch your breath.",
      "Notice three sounds around you.",
      "Scan your body slowly, head to toe.",
      "Look at one object for a full minute.",
      "Write what you notice, without fixing anything.",
      "Take a few easy, even breaths through the nose.",
      "Walk mindfully and feel each step land.",
      "Eat or drink something slowly, with full attention.",
      "Pause between tasks and check in with yourself.",
      "Move gently, and let your breath set the pace.",
      "Sit by a window and watch the light shift.",
      "Name how you feel in a single word.",
      "Rest your hands and let your jaw soften.",
      "Follow one natural breath from beginning to end.",
      "Feel the air at both nostrils without trying to even it out.",
      "When your mind wanders, gently return to the next breath.",
      "Notice the nearest sound, then the most distant one.",
      "Feel both feet against the floor.",
      "Notice the temperature of the air on your skin.",
      "Look at a familiar object and find a detail you’ve missed.",
      "Take ten steps and feel each foot meet the ground.",
      "Wash your hands and feel the water all the way to your fingertips.",
      "Give the first bite of your next meal your full attention.",
      "Sum up what you heard before sharing your own view.",
      "Pause between finishing one task and starting the next.",
      "Describe your energy separately from your mood.",
      "Notice one sensation without trying to change it.",
      "Check whether both sides feel equally open or equally blocked.",
    ],
  },
};

// Rotate through the messages, avoiding an immediate repeat per state.
const lastIndex: Partial<Record<NostrilState, number>> = {};

export function pickMessage(state: NostrilState): string {
  const messages = SWARA[state].messages;
  let i = Math.floor(Math.random() * messages.length);
  if (messages.length > 1 && i === lastIndex[state]) {
    i = (i + 1) % messages.length;
  }
  lastIndex[state] = i;
  return messages[i];
}
