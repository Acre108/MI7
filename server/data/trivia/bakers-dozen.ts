import { bands, type QuizDef } from './definition';

export const BAKERS_DOZEN: QuizDef = {
  id: 'bakers-dozen', title: "Baker's Dozen", theme: 'cabin', draw: 4,
  blurb: 'While the next batch cools at Hearth Bakery, try four questions from the kitchen.',
  bands: bands(45),
  questions: [
    { q: "How many rolls are in a baker's dozen?", options: ['Twelve', 'Thirteen', 'Fourteen'], answer: 1 },
    { q: 'Which dough gets its flaky layers from folding butter between sheets of dough?', options: ['Puff pastry', 'Gingerbread', 'Pizza dough'], answer: 0 },
    { q: 'Which part of an egg is whipped to make a classic meringue?', options: ['The yolk', 'The shell', 'The white'], answer: 2 },
    { q: 'What gives a traditional pretzel its familiar shape?', options: ['A braid of three strands', 'A knot in a rope of dough', 'A spiral cut from a loaf'], answer: 1 },
    { q: 'Which tool lets a baker pipe a rosette?', options: ['A star nozzle', 'A rolling pin', 'A pastry wheel'], answer: 0 },
    { q: 'Which gas makes yeasted bread dough rise?', options: ['Oxygen', 'Nitrogen', 'Carbon dioxide'], answer: 2 },
  ],
};
