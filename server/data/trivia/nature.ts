import { bands, type QuizDef } from './definition';

export const NATURE: QuizDef = {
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
};
