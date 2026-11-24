import { bands, type QuizDef } from './definition';

export const DESIGN: QuizDef = {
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
};
