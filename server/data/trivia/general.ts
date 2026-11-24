import { bands, type QuizDef } from './definition';

export const GENERAL: QuizDef = {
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
};
