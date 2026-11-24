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
    pick('Pick a smell.', ['Cut grass', 'spring'], ['Suncream', 'summer'], ['Woodsmoke', 'autumn'], ['Pine needles', 'winter']),
    pick('Pick a treat.', ['Strawberries', 'spring'], ['Ice lolly', 'summer'], ['Apple crumble', 'autumn'], ['Hot soup', 'winter']),
    pick('Your energy right now…', ['Fresh and ready to grow', 'spring'], ['Sunny and social', 'summer'], ['Mellow and reflective', 'autumn'], ['Quiet and restful', 'winter']),
    pick('A perfect walk is…', ['Through blossom', 'spring'], ['Along the beach', 'summer'], ['Through crunchy leaves', 'autumn'], ['Through fresh snow', 'winter']),
    pick('Pick a colour.', ['Pale green', 'spring'], ['Sunshine yellow', 'summer'], ['Rust orange', 'autumn'], ['Frosty blue', 'winter']),
    pick('Your favourite thing about evenings…', ['They’re getting lighter', 'spring'], ['Eating outside', 'summer'], ['Lighting candles', 'autumn'], ['Getting cosy early', 'winter']),
  ],
};
