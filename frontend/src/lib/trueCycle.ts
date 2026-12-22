// "Find your true cycle": how to read your own nose well. The two effects with
// a `source` were measured; the rest is plain method.
export interface Tip {
  head: string;
  text: string;
  source?: { label: string; url: string };
}

export const CHECK: Tip[] = [
  { head: "If you feel it, log it", text: "You may notice right away which side is freer. Then there is nothing to test: tap and go on. The steps below are only for when you are unsure." },
  { head: "Not sure? Close one side, then the other", text: "Press one nostril shut with a finger and breathe gently in through the other. The easier side is open." },
  { head: "Still not sure? Use a cold mirror", text: "Hold it flat under your nose and breathe out once. The patch of mist that is bigger, or stays longer, is the open side." },
  { head: "Both means even, or hard to tell", text: "It is often a change in progress. Look again in ten minutes." },
  { head: "Just been lying down or moving?", text: "Both change the nose for a while. Your log is still right for this moment, but it may not be your own cycle." },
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
    text: "The lower side tends to close and the upper one opens. That is your position, not your cycle.",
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
