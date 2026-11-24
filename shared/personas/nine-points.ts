import { type PersonaQuiz, pick } from './definition';

export const NINE_POINTS: PersonaQuiz = {
  id: 'nine-points', title: 'Nine Points', colour: '#d98b67', kind: 'top',
  blurb: 'Which of nine core motivations drives you? An enneagram-style sorter.',
  basedOn: 'Inspired by the nine-type enneagram of personality',
  outcomes: {
    '1': { name: 'Type 1 · The Straightener', blurb: 'Principled and conscientious. You want things done properly, and the world a bit better.' },
    '2': { name: 'Type 2 · The Kettle-On', blurb: 'Generous and warm. You notice what people need before they ask.' },
    '3': { name: 'Type 3 · The Go-Getter', blurb: 'Driven and adaptable. You set goals and love the feeling of reaching them.' },
    '4': { name: 'Type 4 · The Original', blurb: 'Expressive and sensitive. You want life to feel meaningful, and you, to feel like you.' },
    '5': { name: 'Type 5 · The Observer', blurb: 'Curious and private. You understand things deeply before you step in.' },
    '6': { name: 'Type 6 · The Steady Friend', blurb: 'Loyal and responsible. You think ahead so the people you love are safe.' },
    '7': { name: 'Type 7 · The Adventurer', blurb: 'Bright and spontaneous. There is always another good thing just around the corner.' },
    '8': { name: 'Type 8 · The Protector', blurb: 'Strong and straight-talking. You stand up for yourself and for anyone who can’t.' },
    '9': { name: 'Type 9 · The Calm Harbour', blurb: 'Easy-going and accepting. People feel at peace around you.' },
  },
  questions: [
    pick('What drives you most?', ['Doing things the right way', '1'], ['Being there for people', '2'], ['Getting somewhere in life', '3']),
    pick('Which compliment lands best?', ['“There’s nobody quite like you”', '4'], ['“You really know your stuff”', '5'], ['“I can always count on you”', '6']),
    pick('Your ideal Saturday…', ['Somewhere new with lots going on', '7'], ['Taking charge of a big project', '8'], ['No plans and no pressure', '9']),
    pick('What bothers you most?', ['Mistakes nobody bothers to fix', '1'], ['Feeling ordinary', '4'], ['Feeling trapped or bored', '7']),
    pick('In a group project you’re…', ['Checking everyone is all right', '2'], ['Doing the deep research', '5'], ['Stepping up to lead', '8']),
    pick('When stressed, you tend to…', ['Work harder so it looks like you’ve got it handled', '3'], ['Imagine everything that could go wrong', '6'], ['Go quiet and wait for it to pass', '9']),
    pick('Your home is…', ['Tidy, everything in its place', '1'], ['Full of things that mean something to you', '4'], ['Always ready for guests', '2']),
    pick('You’d love to be known as…', ['The expert', '5'], ['The loyal one', '6'], ['The fearless one', '8']),
    pick('Your gift to your friends is…', ['Making them laugh', '7'], ['Helping them reach their goals', '3'], ['Keeping the peace', '9']),
    pick('Deep down, you fear…', ['Being wrong or careless', '1'], ['Being unloved', '2'], ['Being useless', '3']),
    pick('Which would you rather have?', ['A life that feels true to you', '4'], ['Enough knowledge to understand anything', '5'], ['Somebody you can fully trust', '6']),
    pick('Which word fits best?', ['Free', '7'], ['Strong', '8'], ['Settled', '9']),
  ],
};
