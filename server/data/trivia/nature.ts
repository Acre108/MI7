import { bands, type QuizDef } from './definition';

// Pitched at a pub quiz: a smart adult should get about five or six of eight.
export const NATURE: QuizDef = {
  id: 'nature', title: 'Field Notes', theme: 'garden', draw: 8,
  blurb: 'Plants, creatures and what grows where.',
  rewardItem: 'watering-can',
  bands: bands(60),
  questions: [
    { q: 'Botanically, which of these is a berry?', options: ['Strawberry', 'Raspberry', 'Banana', 'Cherry'], answer: 2 },
    { q: 'How many hearts does an octopus have?', options: ['One', 'Two', 'Three', 'Eight'], answer: 2 },
    { q: 'What shape are a wombat’s droppings?', options: ['Round', 'Cube-shaped', 'Flat discs', 'Spirals'], answer: 1 },
    { q: 'Botanically, the little “seeds” on the outside of a strawberry are…', options: ['Seeds', 'Tiny fruits', 'Hairs', 'Pores'], answer: 1 },
    { q: 'Which bird lays the largest egg for the size of its body?', options: ['Ostrich', 'Kiwi', 'Emu', 'Albatross'], answer: 1 },
    { q: 'Which is the fastest animal on Earth?', options: ['Cheetah', 'Sailfish', 'Peregrine falcon', 'Pronghorn'], answer: 2 },
    { q: 'Which is the only mammal capable of true flight?', options: ['Flying squirrel', 'Sugar glider', 'Colugo', 'Bat'], answer: 3 },
    { q: 'What is a group of crows called?', options: ['A murder', 'A parliament', 'A charm', 'A murmuration'], answer: 0 },
    { q: 'What colour is a flamingo chick when it hatches?', options: ['Pink', 'Grey and white', 'Orange', 'Black'], answer: 1 },
    { q: 'Moss, ferns and mushrooms all reproduce using what?', options: ['Seeds', 'Spores', 'Bulbs', 'Runners'], answer: 1 },
    { q: 'Which part of a stinging nettle does the stinging?', options: ['Its leaf edges', 'Tiny hollow hairs', 'Thorns on the stem', 'Its sap'], answer: 1 },
    { q: 'How does a honeybee tell the hive where to find flowers?', options: ['A scent trail', 'A waggle dance', 'The pitch of its buzz', 'Tapping antennae'], answer: 1 },
    { q: 'Which species includes the tallest living tree?', options: ['Giant sequoia', 'Coast redwood', 'Douglas fir', 'Mountain ash'], answer: 1 },
    { q: 'Young sunflowers follow the sun. Which way do fully grown flower heads face?', options: ['East', 'West', 'South', 'They keep following the sun'], answer: 0 },
  ],
};
