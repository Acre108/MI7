import { bands, type QuizDef } from './definition';

// Pitched at a pub quiz: a smart adult should get about five or six of eight.
export const GENERAL: QuizDef = {
  id: 'general', title: 'Pub Quiz', theme: 'cabin', draw: 8,
  blurb: 'A bit of everything, best enjoyed by the fire.',
  rewardItem: 'wood-stove',
  bands: bands(60),
  questions: [
    { q: 'Which planet is, on average, closest to Earth?', options: ['Venus', 'Mars', 'Mercury', 'Jupiter'], answer: 2 },
    { q: 'Cleopatra lived closer in time to which of these?', options: ['The building of the Great Pyramid', 'The first Moon landing'], answer: 1 },
    { q: 'Counting its overseas territories, which country spans the most time zones?', options: ['Russia', 'The United States', 'France', 'The United Kingdom'], answer: 2 },
    { q: 'Which letter appears in no US state’s name?', options: ['J', 'Q', 'X', 'Z'], answer: 1 },
    { q: 'How many bones are in an adult human body?', options: ['186', '206', '226', '256'], answer: 1 },
    { q: 'What colour is a polar bear’s skin?', options: ['White', 'Pink', 'Black', 'Grey'], answer: 2 },
    { q: 'What colour was the Statue of Liberty when it was unveiled?', options: ['Green', 'Copper-brown', 'Gold', 'Silver-grey'], answer: 1 },
    { q: 'Which of these is the oldest?', options: ['The University of Oxford', 'The Aztec city of Tenochtitlan', 'Machu Picchu', 'Gutenberg’s printing press'], answer: 0 },
    { q: 'Which country has the most lakes?', options: ['Russia', 'Finland', 'Canada', 'The United States'], answer: 2 },
    { q: 'What is the chemical symbol for tungsten?', options: ['T', 'Tu', 'W', 'Tg'], answer: 2 },
    { q: 'Which city was Japan’s capital immediately before Tokyo?', options: ['Osaka', 'Kyoto', 'Nara', 'Hiroshima'], answer: 1 },
    { q: 'What is the # symbol’s proper name?', options: ['Pilcrow', 'Octothorpe', 'Interrobang', 'Asterism'], answer: 1 },
    { q: 'What is the longest river in Europe?', options: ['Danube', 'Rhine', 'Volga', 'Dnieper'], answer: 2 },
    { q: 'In which decade was the first text message sent?', options: ['1970s', '1980s', '1990s', '2000s'], answer: 2 },
  ],
};
