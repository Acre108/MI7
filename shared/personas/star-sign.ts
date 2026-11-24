import { type PersonaQuiz } from './definition';

export const STAR_SIGN: PersonaQuiz = {
  id: 'star-sign', title: 'Star Sign', colour: '#c8b5e6', kind: 'birthday',
  blurb: 'No questions, just your birthday. We keep your sign, never the date.',
  basedOn: 'Western tropical zodiac sun signs',
  outcomes: {
    aries: { name: '♈ Aries · The Ram', blurb: 'Fire sign. Bold, quick to start things, and first through any door.' },
    taurus: { name: '♉ Taurus · The Bull', blurb: 'Earth sign. Steady and loyal, with excellent taste in cushions.' },
    gemini: { name: '♊ Gemini · The Twins', blurb: 'Air sign. Curious, chatty and always halfway through two stories.' },
    cancer: { name: '♋ Cancer · The Crab', blurb: 'Water sign. Protective and caring. Home is where your heart lives.' },
    leo: { name: '♌ Leo · The Lion', blurb: 'Fire sign. Warm, generous and born to make an entrance.' },
    virgo: { name: '♍ Virgo · The Maiden', blurb: 'Earth sign. Thoughtful and precise. Your bookshelf is alphabetised.' },
    libra: { name: '♎ Libra · The Scales', blurb: 'Air sign. Charming and fair, and you can always see both sides.' },
    scorpio: { name: '♏ Scorpio · The Scorpion', blurb: 'Water sign. Intense, private and fiercely loyal.' },
    sagittarius: { name: '♐ Sagittarius · The Archer', blurb: 'Fire sign. Adventurous and optimistic, with one eye on the horizon.' },
    capricorn: { name: '♑ Capricorn · The Sea-goat', blurb: 'Earth sign. Patient and ambitious. You get there in the end.' },
    aquarius: { name: '♒ Aquarius · The Water-bearer', blurb: 'Air sign. Inventive and independent, a bit ahead of everyone.' },
    pisces: { name: '♓ Pisces · The Fish', blurb: 'Water sign. Dreamy and empathetic, with a rich imagination.' },
  },
  questions: [],
};
