import { type PersonaQuiz, agree } from './definition';

export const BIG_FIVE: PersonaQuiz = {
  id: 'big-five', title: 'The Big Five', colour: '#86bccb', kind: 'top', showBars: true,
  // Everyone has all five traits; the result is the one that scored highest, and the bars show the rest.
  resultIntro: 'Your strongest trait is…',
  blurb: 'Fifteen statements score you on the five broad traits psychologists use most.',
  basedOn: 'Inspired by the Five-Factor Model of personality',
  outcomes: {
    O: { name: 'Openness · The Curious One', blurb: 'Imaginative and adventurous. New ideas, foods and places pull you in.' },
    C: { name: 'Conscientiousness · The Reliable One', blurb: 'Organised and dependable. You finish what you start.' },
    E: { name: 'Extraversion · The Sociable One', blurb: 'Outgoing and energetic. Company recharges you.' },
    A: { name: 'Agreeableness · The Kind One', blurb: 'Warm, trusting and cooperative. People feel looked after around you.' },
    N: { name: 'Sensitivity · The Deep Feeler', blurb: 'You feel things strongly and notice the weather inside you. It makes you perceptive and caring.' },
  },
  questions: [
    // Three statements per trait, at least one reversed, so agreeing with everything doesn't win.
    agree('I love trying food I’ve never heard of.', 'O'),
    agree('If I say I’ll do something, it’s in my calendar within the hour.', 'C'),
    agree('A busy room gives me energy.', 'E'),
    agree('I give people the benefit of the doubt.', 'A'),
    agree('Little worries can keep me up at night.', 'N'),
    agree('I like things the way they’ve always been.', 'O', true),
    agree('I have at least one “I’ll sort it later” pile.', 'C', true),
    agree('I’d rather hear a story than tell one.', 'E', true),
    agree('I can be quick to lose patience with people.', 'A', true),
    agree('I stay calm when plans fall apart.', 'N', true),
    agree('I’ll happily read about something I’ll never use.', 'O'),
    agree('I finish my chores before I relax.', 'C'),
    agree('I’m happy to speak first in a room full of strangers.', 'E'),
    agree('I’ll go out of my way to help a stranger.', 'A'),
    agree('An unanswered message can bother me for hours.', 'N'),
  ],
};
