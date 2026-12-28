// The old books on the flowing breath, and what is worth taking from each.
// Told as tradition. `readers` is what reviews say, only where reviews were
// found. Their promises about health, luck, children and war are left out on
// purpose. The last three are still in copyright: described, not quoted.
export interface OldBook {
  key: string;
  title: string;
  by: string;
  /** What it is, in a line. */
  what: string;
  /** The parts that matter to someone logging their breath. */
  key_points: string[];
  /** Pleasant to know, not needed. */
  nice: string;
  readers?: string;
  url: string;
  link: string;
}

/** What the books share, before the books one by one. */
export const COMMON = [
  "One side leads at a time, and the lead changes by itself.",
  "Left is the moon's side, for quiet and lasting things. Right is the sun's, for effort and heat.",
  "When both flow evenly, put worldly work down. That time is for sitting still.",
  "The day is read from sunrise, and the first side follows the moon.",
  "They do not agree with each other on the details. Some give each side an hour, others nearer two.",
];

export const OLD_BOOKS: OldBook[] = [
  {
    key: "svarodaya",
    title: "Shiva Svarodaya",
    by: "Author and date unknown. English by Ram Kumar Rai, 1980",
    what: "The root text. Shiva answers Parvati's questions about the breath in about 395 short verses.",
    key_points: [
      "Gives the side at sunrise for each day of the moon, then an hour for each side in turn.",
      "Sorts daily acts by side: settling, building and giving on the left, hard and physical work on the right.",
      "Inside each hour, five elements take their turn. They are read from the breath's length, direction and shape.",
    ],
    nice: "The translator says he broke the old secrecy so that scientists could \"validate or nullify\" it. That is close to what you do here with a log.",
    url: "https://archive.org/details/yshivasvarodayatextwithenglishtranslationramkumarrai",
    link: "Read the free scan",
  },
  {
    key: "rangacharya",
    title: "Swara Sastra: The Key to Correct Breathing",
    by: "A. S. Rangacharya, Eluru, 1965",
    what: "A pocket booklet, meant to be carried and used all day.",
    key_points: [
      "Two ways to find the open side: close one nostril and then the other, or feel the breath on the back of your hand. With practice, he says, you need neither.",
      "Twenty things to do on the left and twenty on the right, plus a chart for every hour of every lunar day.",
      "Start with the belly: ten slow breaths lying down, before anything else.",
      "Do not just believe it. He asks you to test its laws \"by the logic of your own experience\".",
    ],
    nice: "He wants it kept as close as your money purse. To change sides, he suggests lying down on the side that is open now.",
    url: "https://archive.org/details/swara-sastra-key-to-correct-breathing-1",
    link: "Read the free scan",
  },
  {
    key: "sivananda",
    title: "Svara Yoga",
    by: "Swami Sivananda, 1954",
    what: "A short guide by a doctor who became a monk. A good first read.",
    key_points: [
      "Ida and Pingala are channels of the subtle body. He says plainly that they are not the nerves.",
      "Tells two kinds of \"both\" apart: a restless one, flicking from side to side, and a calm, even one. Rest in the first, meditate in the second.",
      "Asks you to learn it from a qualified teacher.",
    ],
    nice: "He calls the moment of change a poor time to start anything. A sneeze, he adds, is often the new side clearing its way.",
    url: "https://archive.org/details/svara-yoga",
    link: "Read the free scan",
  },
  {
    key: "prasad",
    title: "Nature's Finer Forces",
    by: "Rama Prasad, 1890, revised 1894",
    what: "The book that carried the five elements to the West, with an English version of the verses.",
    key_points: [
      "Long essays on the five elements as five kinds of movement, each with a colour, a shape and a taste.",
      "Says much of it \"can only be shown to be true by long and diligent experiment\".",
    ],
    nice: "The Golden Dawn, a magical order in London, worked with the same five shapes on painted cards.",
    readers: "Tough to get through, but interesting. Even its own editor wrote that he did not admire all of the old text.",
    url: "https://archive.org/details/thescienceofbrea00raamuoft",
    link: "Read the free scan",
  },
  {
    key: "patra",
    title: "The Mysteries of Nature",
    by: "B. Patra, Calcutta, 1924",
    what: "A cheap, practical handbook written by a postal worker.",
    key_points: [
      "Clear steps for alternate nostril breathing, and lists of acts for left, right and both.",
      "Counts 24 changes of side in a day, one an hour.",
    ],
    nice: "His friend writes that the author later left the city to live in meditation, and willed all he had to the poor.",
    url: "https://archive.org/details/mysteriesofnatur00bpat",
    link: "Read the free scan",
  },
  {
    key: "muktibodhananda",
    title: "Swara Yoga: The Tantric Science of Brain Breathing",
    by: "Swami Muktibodhananda, Bihar School of Yoga",
    what: "The modern standard: the full Sanskrit text, a translation, and a long introduction that ties it to the brain.",
    key_points: [
      "The one to buy if you want the whole teaching in one place.",
      "To tell the open side: breathe out into your palm, or listen. The open side sounds deeper.",
      "The lines you see after a log take their verse numbers from this translation.",
    ],
    nice: "The publisher aims it at advanced students and yoga teachers.",
    readers: "Clear and to the point. They like that it sets the old ideas next to modern ones.",
    url: "https://www.exoticindiaart.com/book/details/swara-yoga-tantric-science-of-brain-breathing-ide882/",
    link: "See the book",
  },
  {
    key: "johari",
    title: "Breath, Mind, and Consciousness",
    by: "Harish Johari",
    what: "A practical book on nostril, elements, chakras and daily rhythm. Known from descriptions and reviews only.",
    key_points: ["Written so that you can try it on yourself, day by day."],
    nice: "It comes from the same teacher as the yearly breath calendar on the Sanatan Society site.",
    readers: "Mostly liked, and called easy to follow and test. Others find it technical, and one calls it pseudoscience.",
    url: "https://www.goodreads.com/book/show/154378",
    link: "See reader reviews",
  },
  {
    key: "sivapriyananda",
    title: "Secret Power of Tantrik Breathing",
    by: "Swami Sivapriyananda",
    what: "An illustrated introduction that compares the old sources with each other.",
    key_points: ["Lists four timetables that compete with one another. A good reason to trust your own log over any chart."],
    nice: "Its last chapters move on to meditation.",
    readers: "Good at the why as well as the how. One reviewer doubts its promises of power over the world; another finds it basic.",
    url: "https://www.curledup.com/tantrikb.htm",
    link: "Read a review",
  },
];

/** Beyond a log: what the tradition itself would call practice. */
export const PATH = {
  title: "A path of its own",
  lines: [
    "In the East, a practice with the word yoga in its name was meant as a complete path: a whole way of living, not one exercise among others. Swara Yoga is one of these. The people who practise it give it their days.",
    "AvirLog is not Swara Yoga. It is only inspired by it: a tool for noticing your breath, and nothing more.",
    "It goes much deeper. Practitioners tell of ashrams in India where the breath is checked and written down through the day with a small mirror. The old texts describe that mirror: breathe out onto it, and look at the shape of the mist.",
  ],
  after: [
    "Each shape is read as one of five elements passing through the cycle, and each is said to favour different things. We stop here on purpose.",
    "To go further takes something close to full time, and a living guru who knows the way. AvirLog does not teach it, and no app can.",
  ],
};

/** The mist on the mirror, and how long each element is said to last. */
export const ELEMENTS = [
  { name: "Earth", shape: "square", minutes: 20 },
  { name: "Water", shape: "half", minutes: 16 },
  { name: "Fire", shape: "triangle", minutes: 12 },
  { name: "Air", shape: "circle", minutes: 8 },
  { name: "Ether", shape: "dots", minutes: 4 },
] as const;
