import { type PersonaQuiz, pick } from './definition';

export const CONFLICT: PersonaQuiz = {
  id: 'conflict', title: 'Conflict Style', colour: '#6884a3', kind: 'top',
  blurb: 'When people disagree, what do you reach for first?',
  basedOn: 'Inspired by Blake and Mouton’s conflict grid and its five modes',
  outcomes: {
    compete: { name: 'The Advocate', blurb: 'You stand firm for what you believe. Useful when something really matters.' },
    collaborate: { name: 'The Bridge-builder', blurb: 'You look for the answer that works for everyone, even if it takes longer.' },
    compromise: { name: 'The Fair Splitter', blurb: 'Meet in the middle and move on. You keep things practical.' },
    avoid: { name: 'The Cooler-offer', blurb: 'You step back until heads are calmer. Sometimes that’s exactly right.' },
    accommodate: { name: 'The Peacekeeper', blurb: 'You’ll often let others have their way to keep the relationship sweet.' },
  },
  questions: [
    pick('Two friends want different films. You…', ['Argue for the one you know is better', 'compete'], ['Find a third film everyone loves', 'collaborate'], ['Suggest one tonight, one next week', 'compromise'], ['Say you’re not bothered and get snacks', 'avoid'], ['Go with whatever they prefer', 'accommodate']),
    pick('Your neighbour’s music is too loud. You…', ['Knock and ask them to turn it down now', 'compete'], ['Chat about what times work for both of you', 'collaborate'], ['Agree on quiet after ten', 'compromise'], ['Put headphones on', 'avoid'], ['Decide it’s fine, they’re enjoying themselves', 'accommodate']),
    pick('In an argument, the most important thing is…', ['Making sure the truth comes out', 'compete'], ['Understanding each other', 'collaborate'], ['Ending it fairly', 'compromise'], ['Not making it worse', 'avoid'], ['Staying friends', 'accommodate']),
    pick('Someone takes credit for your idea. You…', ['Say so, clearly', 'compete'], ['Suggest you both present it together', 'collaborate'], ['Let it go this time but mention it later', 'compromise'], ['Let it go entirely', 'avoid'], ['Feel glad the idea is out there', 'accommodate']),
    pick('Your housemate never does the dishes. You…', ['Call a house meeting', 'compete'], ['Draw up a rota together', 'collaborate'], ['Offer to swap: you wash, they dry', 'compromise'], ['Buy more plates', 'avoid'], ['Just do them yourself', 'accommodate']),
    pick('After a disagreement you usually feel…', ['Glad I said my piece', 'compete'], ['Closer, if we worked it out', 'collaborate'], ['Fine, it’s sorted', 'compromise'], ['Relieved it’s over', 'avoid'], ['Worried they’re still upset', 'accommodate']),
  ],
};
