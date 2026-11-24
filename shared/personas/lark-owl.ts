import { type PersonaQuiz, pick } from './definition';

export const LARK_OWL: PersonaQuiz = {
  id: 'lark-owl', title: 'Lark or Owl', colour: '#f2c46b', kind: 'top',
  blurb: 'Is your body clock set for sunrise, midnight, or somewhere in between?',
  basedOn: 'Inspired by research on chronotypes (morningness and eveningness)',
  outcomes: {
    lark: { name: 'The Lark', blurb: 'Up with the sun and sharpest before lunch. You’ve done half your day while others hit snooze.' },
    hummingbird: { name: 'The Hummingbird', blurb: 'Flexible and fairly even through the day. You can bend either way when you need to.' },
    owl: { name: 'The Owl', blurb: 'You come alive after dark. Your best ideas arrive somewhere around 11pm.' },
  },
  questions: [
    pick('With no alarm, you’d wake up…', ['Before seven', 'lark'], ['Around eight or nine', 'hummingbird'], ['Somewhere near lunchtime', 'owl']),
    pick('Your brain works best…', ['First thing in the morning', 'lark'], ['Mid-afternoon', 'hummingbird'], ['Late at night', 'owl']),
    pick('Breakfast is…', ['The best meal of the day', 'lark'], ['Fine, a bit later', 'hummingbird'], ['Something that happens to other people', 'owl']),
    pick('Someone invites you out at 10pm.', ['Too late, I’m in my pyjamas', 'lark'], ['Maybe, if it’s close by', 'hummingbird'], ['The night is young!', 'owl']),
    pick('A 6am start feels…', ['Lovely', 'lark'], ['Doable with coffee', 'hummingbird'], ['Like a punishment', 'owl']),
    pick('Your energy dips…', ['In the evening', 'lark'], ['Just after lunch', 'hummingbird'], ['In the morning', 'owl']),
    pick('Your favourite sky is…', ['A pink sunrise', 'lark'], ['Bright blue midday', 'hummingbird'], ['A clear night full of stars', 'owl']),
  ],
};
