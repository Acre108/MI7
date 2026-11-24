import { type PersonaQuiz, pick } from './definition';

export const GUEST: PersonaQuiz = {
  id: 'guest', title: 'What Kind of Guest?', colour: '#f2bcc4', kind: 'top',
  blurb: 'Everyone’s a different sort of visitor. Find out which you are.',
  basedOn: 'An original Pebble Court quiz',
  outcomes: {
    early: { name: 'The Early Bird', blurb: 'You arrive before the host is dressed, and happily help put the bunting up.' },
    snacks: { name: 'The Bringer of Snacks', blurb: 'You never arrive empty-handed. Everyone is secretly glad you came.' },
    corner: { name: 'The Corner Philosopher', blurb: 'You find one person and talk about the meaning of life until midnight.' },
    dancer: { name: 'The Dancefloor Starter', blurb: 'Somebody has to go first, and it’s always you.' },
    last: { name: 'The Last to Leave', blurb: 'You stay to help with the washing-up and one more cup of tea.' },
  },
  questions: [
    pick('You arrive…', ['Fifteen minutes early', 'early'], ['Right on time, arms full of crisps', 'snacks'], ['Quietly, and find a comfy spot', 'corner'], ['Making an entrance', 'dancer'], ['Late-ish, but planning to stay', 'last']),
    pick('Your party trick is…', ['Setting things up', 'early'], ['Excellent homemade dip', 'snacks'], ['Asking the big questions', 'corner'], ['Getting everyone moving', 'dancer'], ['Making the host laugh at the end', 'last']),
    pick('You’re most often found…', ['In the kitchen, helping', 'early'], ['By the food table', 'snacks'], ['On the stairs, deep in conversation', 'corner'], ['In the middle of the room', 'dancer'], ['On the sofa, settled in', 'last']),
    pick('Your host thanks you for…', ['Helping set up', 'early'], ['The brownies', 'snacks'], ['A brilliant chat', 'corner'], ['The atmosphere', 'dancer'], ['Doing the dishes', 'last']),
    pick('Leaving, you say…', ['“Let me know if you need help next time!”', 'early'], ['“Keep the leftovers!”', 'snacks'], ['“We must finish that conversation”', 'corner'], ['“Same time next week?”', 'dancer'], ['“Oh, is it really two o’clock?”', 'last']),
    pick('Which do you leave in the guestbook?', ['A helpful tip', 'early'], ['A recipe', 'snacks'], ['A quote', 'corner'], ['Lots of exclamation marks', 'dancer'], ['A long thank-you', 'last']),
  ],
};
