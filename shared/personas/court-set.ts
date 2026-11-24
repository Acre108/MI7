import { type PersonaQuiz, pick } from './definition';

export const COURT_SET: PersonaQuiz = {
  id: 'court-set', title: 'Which Set Are You?', colour: '#dca46a', kind: 'top',
  blurb: 'Cosy Cabin, Seaside, Greenhouse or Sunday Studio: which flat would be yours?',
  basedOn: 'An original Pebble Court quiz',
  outcomes: {
    cabin: { name: 'Cosy Cabin', blurb: 'Plaid blankets, a crackling stove and a mug that never goes cold. You’re a home-maker.' },
    seaside: { name: 'Seaside', blurb: 'Stripes, salt air and sand in your shoes. You’re breezy and easy to be around.' },
    garden: { name: 'Greenhouse', blurb: 'Leafy, warm and quietly growing. You tend to things and people.' },
    studio: { name: 'Sunday Studio', blurb: 'Soft curves, a record spinning, terrazzo underfoot. You’ve got an eye for style.' },
  },
  questions: [
    pick('Pick a drink.', ['Hot chocolate', 'cabin'], ['Lemonade', 'seaside'], ['Mint tea', 'garden'], ['A flat white', 'studio']),
    pick('Pick a sound.', ['Rain on the roof', 'cabin'], ['Waves', 'seaside'], ['Birdsong', 'garden'], ['A crackly vinyl record', 'studio']),
    pick('Your ideal Sunday…', ['Blanket, book, stove', 'cabin'], ['A long walk on the beach', 'seaside'], ['Repotting everything', 'garden'], ['Brunch and a gallery', 'studio']),
    pick('Pick a pattern.', ['Tartan', 'cabin'], ['Stripes', 'seaside'], ['Leaves', 'garden'], ['Squiggles', 'studio']),
    pick('What’s on your windowsill?', ['A candle', 'cabin'], ['Shells and sea glass', 'seaside'], ['Seedlings', 'garden'], ['A sculptural vase', 'studio']),
    pick('Your friends describe you as…', ['Cosy', 'cabin'], ['Breezy', 'seaside'], ['Nurturing', 'garden'], ['Stylish', 'studio']),
    pick('Pick a season to decorate for.', ['Deep winter', 'cabin'], ['High summer', 'seaside'], ['Spring', 'garden'], ['Any season, as long as it’s chic', 'studio']),
  ],
};
