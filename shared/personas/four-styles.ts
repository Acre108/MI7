import { type PersonaQuiz, pick } from './definition';

export const FOUR_STYLES: PersonaQuiz = {
  id: 'four-styles', title: 'Four Styles', colour: '#ec9a86', kind: 'top', showBars: true,
  blurb: 'How you act around other people: direct, inspiring, steady or careful?',
  basedOn: 'Inspired by William Moulton Marston’s four behavioural styles (1928)',
  outcomes: {
    D: { name: 'Direct · The Trailblazer', blurb: 'Confident and results-focused. You like a challenge and a quick decision.' },
    I: { name: 'Inspiring · The Cheerleader', blurb: 'Enthusiastic and persuasive. You get people excited about the plan.' },
    S: { name: 'Steady · The Anchor', blurb: 'Patient, loyal and supportive. You keep the team together.' },
    C: { name: 'Careful · The Fine-tuner', blurb: 'Accurate and analytical. You check the details so nobody else has to.' },
  },
  questions: [
    pick('In a meeting you’re most likely to…', ['Ask what we’re actually deciding today', 'D'], ['Get the room laughing before the hard bit', 'I'], ['Check in with whoever hasn’t spoken yet', 'S'], ['Spot the number that doesn’t add up', 'C']),
    pick('What frustrates you most?', ['A meeting that could have been an email', 'D'], ['A room with no energy in it', 'I'], ['Plans changing for the third time this week', 'S'], ['A typo in something important', 'C']),
    pick('Your email style is…', ['Two lines, done', 'D'], ['Exclamation marks!', 'I'], ['Warm and polite', 'S'], ['Bullet points with sources', 'C']),
    pick('You do your best work when…', ['There’s a challenge to win', 'D'], ['You’re with a lively team', 'I'], ['You know what’s expected', 'S'], ['You have time to get it right', 'C']),
    pick('Pick a motto.', ['“Done is better than perfect”', 'D'], ['“Let’s make it fun”', 'I'], ['“Slow and steady”', 'S'], ['“Measure twice, cut once”', 'C']),
    pick('Building flat-pack furniture, you…', ['Start immediately, no instructions', 'D'], ['Invite friends round to help', 'I'], ['Follow along at a calm pace', 'S'], ['Lay out and count every screw first', 'C']),
    pick('A friend is moving flat. You turn up with…', ['A plan for who carries what, and a finish time', 'D'], ['Pizza, a playlist and two extra helpers', 'I'], ['Your car for the whole weekend, if they need it', 'S'], ['Labelled boxes and a floor plan of the new place', 'C']),
  ],
};
