// "Find your true cycle": how to read your own nose well. The two effects with
// a `source` were measured; the rest is plain method.
export interface Tip {
  head: string;
  text: string;
  source?: { label: string; url: string };
}

/** The two ways of A. S. Rangacharya's booklet, retold. Page 5 is the test by
 *  running short of air, page 6 the two methods. Drawn in HowToCheck.tsx. */
export const CHECK_LEAD =
  "If you feel it right away, there is nothing to test: tap and go on. If not, a small booklet from 1965 gives two ways.";

export const WAYS = [
  {
    head: "Close one side, then the other",
    text: "Use your right hand: the thumb closes the right nostril, then the middle finger closes the left. Breathe as you normally do. The side that breathes without effort is the open one. If both are easy, it is Both.",
    source: "Rangacharya, p. 5–6",
  },
  {
    head: "Feel it on the back of your hand",
    text: "Hold the back of your hand just under your nose and breathe out. The skin there is very sensitive. Tilt your head a little to one side, then to the other, until you can tell which stream is stronger.",
    source: "Rangacharya, p. 6",
  },
];

export const UNSURE: { head: string; text: string; from?: string }[] = [
  { head: "Still not sure? Listen", text: "Close one side and breathe out through the other, then change over. The open side sounds deeper, the tighter one higher.", from: "Muktibodhananda, p. 87" },
  { head: "Or use a cold mirror", text: "Hold it flat under your nose and breathe out once. The patch of mist that is bigger, or stays longer, is the open side." },
  { head: "Both is an answer too", text: "It means even, or hard to tell, and is often a change in progress. Look again in ten minutes." },
  { head: "It gets easier", text: "With practice you only have to ask yourself, and you know, without either test.", from: "Rangacharya, p. 6" },
];

export const CATCH: Tip[] = [
  { head: "Did it really switch?", text: "When you see a new side, check once more after ten minutes. If it holds, it was a real change. If not, log what you see now." },
  { head: "Think of a window, not a minute", text: "You logged Left at 2:00 and Right at 3:00. The change came somewhere between, so your answer is \"between two and three\"." },
  { head: "Give it one deep day", text: "Pick a calm day at home and check every 20 minutes for six hours. One day like that shows more than a month of two taps a day." },
  { head: "Then keep it light", text: "For two weeks, log at the hours you can keep. The deep day shows how long a side lasts. The light days show if it comes back at the same time." },
  { head: "Trust the middle number", text: "Insights shows an average and a median. One long gap pulls the average up. The median is closer to your usual." },
];

export const FOOLS: Tip[] = [
  {
    head: "Lying on one side",
    text: "The lower side tends to close and the upper one opens. That is your position, not your cycle. Log it all the same: it is true for this moment.",
    source: { label: "Posture and the nasal cycle, 1986", url: "https://pubmed.ncbi.nlm.nih.gov/3717848/" },
  },
  {
    head: "Exercise",
    text: "It opens the nose for a while. In one study it was nearly back to normal after 20 minutes, so wait that long.",
    source: { label: "Exercise and nasal volume, a study of 19 people", url: "https://pubmed.ncbi.nlm.nih.gov/16871927/" },
  },
  { head: "A cold or an allergy", text: "Swelling hides the cycle. Log if you like, and add a note, so that you can leave those days out when you look back." },
  { head: "A side that is always tighter", text: "Many noses are not even inside. Judge each side against its own usual, not against the other." },
];
