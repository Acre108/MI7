// Trivia quizzes. The answers live only here on the server; the client is sent
// questions and options (reshuffled every run) and reports one choice at a time.

import type { QuizMeta } from '../../shared/types';

export interface QuizQuestion { q: string; options: string[]; answer: number }
export interface QuizDef extends Omit<QuizMeta, 'questionCount'> {
  /** Questions per run, drawn at random from `questions`. */
  draw: number;
  questions: QuizQuestion[];
}

/** Pebbles for 100%, 75%, 50% and below. Every band pays something. */
const bands = (top: number): QuizMeta['bands'] => [
  { min: 1, tokens: top, label: 'Perfect score' },
  { min: 0.75, tokens: Math.round(top * 0.65), label: 'Nicely done' },
  { min: 0.5, tokens: Math.round(top * 0.4), label: 'Not bad' },
  { min: 0, tokens: Math.round(top * 0.15), label: 'Thanks for playing' },
];

export const QUIZZES: QuizDef[] = [
  {
    id: 'general', title: 'Pub Quiz', theme: 'cabin', draw: 8,
    blurb: 'A bit of everything, best enjoyed by the fire.',
    rewardItem: 'wood-stove',
    bands: bands(60),
    questions: [
      { q: 'How many sides does a hexagon have?', options: ['Five', 'Six', 'Seven', 'Eight'], answer: 1 },
      { q: 'What is the largest ocean on Earth?', options: ['Atlantic', 'Indian', 'Pacific', 'Arctic'], answer: 2 },
      { q: 'Which planet is known as the Red Planet?', options: ['Venus', 'Mars', 'Jupiter', 'Mercury'], answer: 1 },
      { q: 'What is the capital city of Canada?', options: ['Toronto', 'Vancouver', 'Montreal', 'Ottawa'], answer: 3 },
      { q: 'How many minutes are there in a day?', options: ['1,440', '1,240', '2,400', '3,600'], answer: 0 },
      { q: 'Which gas do plants take in from the air to make food?', options: ['Oxygen', 'Nitrogen', 'Carbon dioxide', 'Helium'], answer: 2 },
      { q: 'What is the hardest natural substance?', options: ['Quartz', 'Diamond', 'Granite', 'Iron'], answer: 1 },
      { q: 'In which continent is the Sahara Desert?', options: ['Asia', 'Australia', 'South America', 'Africa'], answer: 3 },
      { q: 'How many players does a football (soccer) team have on the pitch?', options: ['Nine', 'Ten', 'Eleven', 'Twelve'], answer: 2 },
      { q: 'What is the freezing point of water in Celsius?', options: ['0°', '32°', '-10°', '100°'], answer: 0 },
      { q: 'Which is the longest bone in the human body?', options: ['Spine', 'Femur', 'Humerus', 'Tibia'], answer: 1 },
      { q: 'What do bees make?', options: ['Wax only', 'Silk', 'Honey', 'Nectar'], answer: 2 },
      { q: 'Which of these is a prime number?', options: ['21', '27', '29', '33'], answer: 2 },
      { q: 'What is the chemical symbol for gold?', options: ['Go', 'Gd', 'Au', 'Ag'], answer: 2 },
    ],
  },
  {
    id: 'nature', title: 'Field Notes', theme: 'garden', draw: 8,
    blurb: 'Plants, creatures and what grows where.',
    rewardItem: 'watering-can',
    bands: bands(60),
    questions: [
      { q: 'What is a baby frog called?', options: ['Cub', 'Tadpole', 'Kit', 'Fry'], answer: 1 },
      { q: 'Which part of a plant usually grows underground?', options: ['Petal', 'Leaf', 'Root', 'Stem'], answer: 2 },
      { q: 'What do caterpillars turn into?', options: ['Beetles', 'Butterflies or moths', 'Dragonflies', 'Bees'], answer: 1 },
      { q: 'Which of these trees keeps its needles all year?', options: ['Oak', 'Maple', 'Pine', 'Birch'], answer: 2 },
      { q: 'How many legs does a spider have?', options: ['Six', 'Eight', 'Ten', 'Twelve'], answer: 1 },
      { q: 'What is the green pigment in leaves called?', options: ['Chlorophyll', 'Carotene', 'Melanin', 'Keratin'], answer: 0 },
      { q: 'Which bird is famous for being unable to fly and living in Antarctica?', options: ['Puffin', 'Penguin', 'Albatross', 'Gull'], answer: 1 },
      { q: 'Sunflowers are known for turning to face what?', options: ['The moon', 'Water', 'The sun', 'North'], answer: 2 },
      { q: 'What does a cactus store in its thick stem?', options: ['Seeds', 'Water', 'Sugar', 'Air'], answer: 1 },
      { q: 'Which animal is the largest mammal?', options: ['Elephant', 'Blue whale', 'Giraffe', 'Hippo'], answer: 1 },
      { q: 'What do you call an animal that eats only plants?', options: ['Carnivore', 'Omnivore', 'Herbivore', 'Insectivore'], answer: 2 },
      { q: 'Moss, ferns and mushrooms all reproduce using what?', options: ['Seeds', 'Spores', 'Bulbs', 'Cones'], answer: 1 },
      { q: 'Which insect lives in a hive ruled by a queen?', options: ['Wasp', 'Ant', 'Honeybee', 'Termite'], answer: 2 },
      { q: 'What is the name for a group of crows?', options: ['A murder', 'A pride', 'A pod', 'A gaggle'], answer: 0 },
    ],
  },
  {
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
  },
  {
    id: 'design', title: 'Design Eye', theme: 'studio', draw: 8,
    blurb: 'Colour, shape and the rooms we live in.',
    rewardMaterial: 'terrazzo',
    bands: bands(60),
    questions: [
      { q: 'Which colour do you get by mixing blue and yellow paint?', options: ['Purple', 'Green', 'Orange', 'Brown'], answer: 1 },
      { q: 'What is the colour opposite red on a traditional colour wheel?', options: ['Blue', 'Yellow', 'Green', 'Purple'], answer: 2 },
      { q: 'Which of these is a primary colour in paint?', options: ['Green', 'Orange', 'Red', 'Pink'], answer: 2 },
      { q: 'Terrazzo is made by setting chips of stone or glass in what?', options: ['Resin or cement', 'Wood', 'Rubber', 'Wax'], answer: 0 },
      { q: 'What do you call a light or pale version of a colour?', options: ['Shade', 'Tint', 'Hue', 'Tone'], answer: 1 },
      { q: 'Which shape has all sides equal and four right angles?', options: ['Rhombus', 'Rectangle', 'Square', 'Trapezium'], answer: 2 },
      { q: 'Colours like orange and red are usually described as what?', options: ['Cool', 'Warm', 'Neutral', 'Muted'], answer: 1 },
      { q: 'A herringbone floor is laid in what kind of pattern?', options: ['Concentric circles', 'Zigzag', 'Random', 'Straight rows'], answer: 1 },
      { q: 'Which material is glass mostly made from?', options: ['Clay', 'Sand', 'Chalk', 'Salt'], answer: 1 },
      { q: 'What is the term for the empty space around objects in a design?', options: ['Negative space', 'Grid', 'Contrast', 'Texture'], answer: 0 },
      { q: 'Mixing a colour with black gives you a what?', options: ['Tint', 'Shade', 'Pastel', 'Highlight'], answer: 1 },
      { q: 'Which of these is a natural fibre often used in rugs?', options: ['Nylon', 'Polyester', 'Jute', 'Acrylic'], answer: 2 },
      { q: 'Wallpaper with a pattern that lines up across strips is said to have a what?', options: ['Repeat', 'Bleed', 'Grain', 'Bevel'], answer: 0 },
    ],
  },
];

export const QUIZ_BY_ID: Record<string, QuizDef> = Object.fromEntries(QUIZZES.map((q) => [q.id, q]));
