import { bands, type QuizDef } from './definition';

export const MUSIC: QuizDef = {
  id: 'music', title: 'Sound Check', theme: 'studio', draw: 8,
  blurb: 'Instruments, notes and how music works.',
  rewardItem: 'record-player',
  bands: bands(60),
  questions: [
    { q: 'How many keys does a standard piano have?', options: ['76', '88', '92', '100'], answer: 1 },
    { q: 'How many strings does a standard guitar have?', options: ['Four', 'Five', 'Six', 'Seven'], answer: 2 },
    { q: 'Which instrument family does the trumpet belong to?', options: ['Woodwind', 'Brass', 'Strings', 'Percussion'], answer: 1 },
    { q: 'What does "forte" mean in music?', options: ['Slowly', 'Quietly', 'Loudly', 'Smoothly'], answer: 2 },
    { q: 'How many lines are in a musical staff?', options: ['Four', 'Five', 'Six', 'Seven'], answer: 1 },
    { q: 'Which of these is a woodwind instrument, even though it is often made of metal?', options: ['Flute', 'Tuba', 'Cello', 'Xylophone'], answer: 0 },
    { q: 'How many beats does a whole note last in 4/4 time?', options: ['One', 'Two', 'Three', 'Four'], answer: 3 },
    { q: 'Which is the largest instrument in the violin family?', options: ['Viola', 'Cello', 'Double bass', 'Violin'], answer: 2 },
    { q: 'What do you call a group of three notes played together?', options: ['A triad', 'A scale', 'An octave', 'A rest'], answer: 0 },
    { q: 'In music, what is a "rest"?', options: ['A silence', 'A held note', 'A repeat sign', 'A key change'], answer: 0 },
    { q: 'What does "tempo" describe?', options: ['Pitch', 'Speed', 'Volume', 'Key'], answer: 1 },
    { q: 'Which of these is a percussion instrument?', options: ['Oboe', 'Harp', 'Timpani', 'Clarinet'], answer: 2 },
    { q: 'A vinyl LP usually plays at how many revolutions per minute?', options: ['33⅓', '45', '78', '100'], answer: 0 },
  ],
};
