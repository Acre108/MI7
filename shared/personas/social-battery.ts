import { type PersonaQuiz, pick } from './definition';

export const SOCIAL_BATTERY: PersonaQuiz = {
  id: 'social-battery', title: 'Social Battery', colour: '#b4e0cd', kind: 'top',
  blurb: 'Do people charge you up, wear you out, or a bit of both?',
  basedOn: 'Inspired by the introversion–extraversion spectrum',
  outcomes: {
    introvert: { name: 'The Introvert', blurb: 'Your battery charges in quiet. You love your people, in small doses and deep conversations.' },
    ambivert: { name: 'The Ambivert', blurb: 'You can be the life of the party or the one by the bookshelf, depending on the day.' },
    extrovert: { name: 'The Extrovert', blurb: 'Company charges you up. A quiet weekend alone? You’d start texting everyone by Saturday noon.' },
  },
  questions: [
    pick('Three social events in one weekend sounds…', ['Exhausting', 'introvert'], ['Fun, if I get Sunday off', 'ambivert'], ['Perfect', 'extrovert']),
    pick('At a party you know nobody at, you…', ['Find the cat', 'introvert'], ['Chat to one or two people', 'ambivert'], ['Know everyone by the end', 'extrovert']),
    pick('Your phone rings with an unknown number.', ['Let it ring', 'introvert'], ['Answer, a bit warily', 'ambivert'], ['Answer cheerfully. Who could it be?', 'extrovert']),
    pick('A perfect evening is…', ['A book and silence', 'introvert'], ['Dinner with a couple of close friends', 'ambivert'], ['A big noisy table', 'extrovert']),
    pick('Working in a busy café is…', ['Too distracting', 'introvert'], ['Nice now and then', 'ambivert'], ['How I work best', 'extrovert']),
    pick('After a day alone you feel…', ['Restored', 'introvert'], ['Ready to see people', 'ambivert'], ['Restless', 'extrovert']),
  ],
};
