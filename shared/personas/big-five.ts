import { type PersonaQuiz, agree } from './definition';

export const BIG_FIVE: PersonaQuiz = {
  id: 'big-five', title: 'The Big Five', colour: '#86bccb', kind: 'top', showBars: true,
  blurb: 'Ten statements score you on the five broad traits psychologists use most.',
  basedOn: 'Inspired by the Five-Factor Model of personality',
  outcomes: {
    O: { name: 'Openness · The Curious One', blurb: 'Imaginative and adventurous. New ideas, foods and places pull you in.' },
    C: { name: 'Conscientiousness · The Reliable One', blurb: 'Organised and dependable. You finish what you start.' },
    E: { name: 'Extraversion · The Sociable One', blurb: 'Outgoing and energetic. Company recharges you.' },
    A: { name: 'Agreeableness · The Kind One', blurb: 'Warm, trusting and cooperative. People feel looked after around you.' },
    N: { name: 'Sensitivity · The Deep Feeler', blurb: 'You feel things strongly and notice the weather inside you. It makes you perceptive and caring.' },
  },
  questions: [
    agree('I love trying food I’ve never heard of.', 'O'),
    agree('I like things the way they’ve always been.', 'O', true),
    agree('I finish my chores before I relax.', 'C'),
    agree('My desk could politely be called “creative”.', 'C', true),
    agree('A busy room gives me energy.', 'E'),
    agree('I’d rather send a message than make a call.', 'E', true),
    agree('I’ll go out of my way to help a stranger.', 'A'),
    agree('I can be quick to lose patience with people.', 'A', true),
    agree('Little worries can keep me up at night.', 'N'),
    agree('I stay calm when plans fall apart.', 'N', true),
  ],
};
