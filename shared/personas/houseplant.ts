import { type PersonaQuiz, pick } from './definition';

export const HOUSEPLANT: PersonaQuiz = {
  id: 'houseplant', title: 'Which Houseplant?', colour: '#86b56f', kind: 'top',
  blurb: 'Every flat needs a plant. Which one are you?',
  basedOn: 'An original Pebble Court quiz',
  outcomes: {
    fern: { name: 'The Fern', blurb: 'Lush, soft and a little sensitive. Treat you right and you absolutely thrive.' },
    cactus: { name: 'The Cactus', blurb: 'Independent and resilient. Prickly to strangers, a softie to friends.' },
    monstera: { name: 'The Monstera', blurb: 'Big, bold and dramatic. You fill a room without trying.' },
    ivy: { name: 'The Trailing Ivy', blurb: 'Adaptable and sociable. You reach out and connect everyone together.' },
  },
  questions: [
    pick('How much attention do you need?', ['A fair bit, honestly', 'fern'], ['Leave me be', 'cactus'], ['Notice me!', 'monstera'], ['Some, but I’m flexible', 'ivy']),
    pick('Your ideal spot in the flat…', ['A shady corner with steam from the kettle', 'fern'], ['The sunniest windowsill', 'cactus'], ['Centre stage', 'monstera'], ['Somewhere up high, spilling over', 'ivy']),
    pick('When life gets tough you…', ['Wilt a bit, then bounce back', 'fern'], ['Barely notice', 'cactus'], ['Make it everyone’s business', 'monstera'], ['Find a way round it', 'ivy']),
    pick('Pick a word.', ['Gentle', 'fern'], ['Tough', 'cactus'], ['Fabulous', 'monstera'], ['Friendly', 'ivy']),
    pick('At a party you…', ['Stick near a close friend', 'fern'], ['Arrive late, leave early', 'cactus'], ['Are the main event', 'monstera'], ['Introduce everyone to everyone', 'ivy']),
    pick('Your style…', ['Soft knits', 'fern'], ['Minimal', 'cactus'], ['Statement pieces', 'monstera'], ['Mix and match', 'ivy']),
  ],
};
