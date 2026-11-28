import { bands, type QuizDef } from './definition';

// Pitched at a pub quiz: a smart adult should get about five or six of eight.
export const MUSIC: QuizDef = {
  id: 'music', title: 'Sound Check', theme: 'studio', draw: 8,
  blurb: 'Instruments, notes and how music works.',
  rewardItem: 'record-player',
  bands: bands(60),
  questions: [
    { q: 'How many keys does a standard piano have?', options: ['76', '88', '92', '100'], answer: 1 },
    { q: 'Concert pitch tunes the A above middle C to how many hertz?', options: ['400', '432', '440', '512'], answer: 2 },
    { q: 'What does “pianissimo” mean?', options: ['Very quietly', 'Very slowly', 'Played on the piano', 'Very smoothly'], answer: 0 },
    { q: 'How many semitones are in an octave?', options: ['Seven', 'Eight', 'Ten', 'Twelve'], answer: 3 },
    { q: 'What does a luthier make?', options: ['Brass instruments', 'Stringed instruments', 'Drums', 'Organ pipes'], answer: 1 },
    { q: 'A vinyl LP usually plays at how many revolutions per minute?', options: ['33⅓', '45', '78', '100'], answer: 0 },
    { q: 'Which of these counts as a woodwind instrument, though it’s made of brass?', options: ['Trumpet', 'Saxophone', 'French horn', 'Tuba'], answer: 1 },
    { q: 'Which composer kept writing music after going almost completely deaf?', options: ['Mozart', 'Bach', 'Beethoven', 'Handel'], answer: 2 },
    { q: 'Which piano keys does a C major scale use?', options: ['Only white keys', 'Only black keys', 'Alternating white and black', 'Five white and two black'], answer: 0 },
    { q: 'How many lines are in a musical staff?', options: ['Four', 'Five', 'Six', 'Seven'], answer: 1 },
    { q: 'In do-re-mi, which syllable comes straight after “so”?', options: ['Fa', 'La', 'Ti', 'Mi'], answer: 1 },
    { q: 'What does “a cappella” mean?', options: ['Voices only, no instruments', 'Performed in a chapel', 'Very fast', 'Sung in a round'], answer: 0 },
    { q: 'What does the tempo marking “largo” ask for?', options: ['Slowly and broadly', 'Fast and lively', 'Gradually louder', 'Detached notes'], answer: 0 },
    { q: 'What is a chord of three notes stacked in thirds called?', options: ['A triad', 'An octave', 'An arpeggio', 'A cadence'], answer: 0 },
  ],
};
