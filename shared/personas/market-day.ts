import { pick, type PersonaQuiz } from './definition';

export const MARKET_DAY: PersonaQuiz = {
  id: 'market-day', title: 'Market Day', kind: 'top', colour: '#b97455',
  blurb: 'The square is filling up. Where will the stallholders find you?',
  basedOn: 'An original Willow Lane quiz',
  outcomes: {
    host: { name: 'The Long-Table Host', blurb: 'By the time the kettle boils, you have pulled up a chair for everyone.' },
    maker: { name: 'The Stall Maker', blurb: 'A broken hinge, a spare plank and half an afternoon are your idea of a good time.' },
    scout: { name: 'The Early Scout', blurb: 'You know who brought the first cherries and which crate still hides a treasure.' },
  },
  questions: [
    pick('The first cart arrives. What catches your eye?', ['A neighbour unloading alone', 'host'], ['The folding shelves on its sides', 'maker'], ['A crate marked odds and ends', 'scout']),
    pick('There is an hour before lunch. You could…', ['Ask the potter to show you a glaze', 'maker'], ['Look through the second-hand books', 'scout'], ['Set a table under the awning', 'host']),
    pick('Which souvenir goes home with you?', ['A map with a lane you have never walked', 'scout'], ['A recipe someone wrote out for you', 'host'], ['A little brass tool that needs a handle', 'maker']),
  ],
};
