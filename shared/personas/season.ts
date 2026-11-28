import { type PersonaQuiz, pick } from './definition';

export const SEASON: PersonaQuiz = {
  id: 'season', title: 'Which Season?', colour: '#d9846b', kind: 'top',
  blurb: 'Fresh, bright, golden or snug: which time of year matches you?',
  basedOn: 'An original Pebble Court quiz',
  outcomes: {
    spring: { name: 'Spring', blurb: 'Hopeful and fresh. You’re always starting something new.' },
    summer: { name: 'Summer', blurb: 'Bright, warm and outgoing. Long evenings were made for you.' },
    autumn: { name: 'Autumn', blurb: 'Thoughtful and cosy, with a soft spot for crunchy leaves and new stationery.' },
    winter: { name: 'Winter', blurb: 'Calm and reflective. You love a quiet evening and a warm light in the window.' },
  },
  questions: [
    // Scored on each season's temperament, never its weather: spring starts things, summer gathers people,
    // autumn looks back fondly, winter goes still. No answer mentions a season's imagery.
    pick('Which page of a notebook is most you?', ['The first page of a new one', 'spring'], ['A page of plans with friends’ names all over it', 'summer'], ['A page from years ago you still reread', 'autumn'], ['A blank page you’re in no hurry to fill', 'winter']),
    pick('A free Saturday, nothing booked. By noon you’ve…', ['Signed up for something you’ve never tried', 'spring'], ['Rounded up whoever’s free', 'summer'], ['Reorganised a shelf and enjoyed every minute', 'autumn'], ['Barely moved, happily', 'winter']),
    pick('Your camera roll is mostly…', ['Things you want to try or make', 'spring'], ['Other people, mid-laugh', 'summer'], ['Small things you wanted to remember', 'autumn'], ['Not much. You’d rather just look', 'winter']),
    pick('Someone suggests a big change at work. Your first thought…', ['Brilliant, when do we start?', 'spring'], ['Who else is in on it?', 'summer'], ['What do we lose from the old way?', 'autumn'], ['Let me sit with it for a day', 'winter']),
    pick('The best part of a holiday is…', ['Planning it', 'spring'], ['The middle, when you’ve stopped checking the time', 'summer'], ['Looking back on it afterwards', 'autumn'], ['Getting home to your own bed', 'winter']),
    pick('In a group of friends, you’re the one who…', ['Suggests the new place', 'spring'], ['Keeps the evening going', 'summer'], ['Remembers what everyone said last time', 'autumn'], ['Stays calm when things go wrong', 'winter']),
    pick('Which feels most like a treat?', ['A new hobby kit, still unopened', 'spring'], ['A last-minute invitation', 'summer'], ['A long phone call with an old friend', 'autumn'], ['A cancelled plan', 'winter']),
  ],
};
