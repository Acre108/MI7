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
    pick('In a meeting you’re most likely to…', ['Push for a decision', 'D'], ['Pitch a fun idea', 'I'], ['Make sure everyone’s heard', 'S'], ['Ask about the details', 'C']),
    pick('What frustrates you most?', ['Wasted time', 'D'], ['Being ignored', 'I'], ['Sudden change', 'S'], ['Sloppy work', 'C']),
    pick('Your email style is…', ['Two lines, done', 'D'], ['Exclamation marks!', 'I'], ['Warm and polite', 'S'], ['Bullet points with sources', 'C']),
    pick('You do your best work when…', ['There’s a challenge to win', 'D'], ['You’re with a lively team', 'I'], ['You know what’s expected', 'S'], ['You have time to get it right', 'C']),
    pick('Pick a motto.', ['“Just do it”', 'D'], ['“Let’s make it fun”', 'I'], ['“Slow and steady”', 'S'], ['“Measure twice, cut once”', 'C']),
    pick('Building flat-pack furniture, you…', ['Start immediately, no instructions', 'D'], ['Invite friends round to help', 'I'], ['Follow along at a calm pace', 'S'], ['Lay out and count every screw first', 'C']),
    pick('People come to you for…', ['A push', 'D'], ['A pep talk', 'I'], ['A listening ear', 'S'], ['The right answer', 'C']),
  ],
};
