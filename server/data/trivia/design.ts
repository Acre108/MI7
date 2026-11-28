import { bands, type QuizDef } from './definition';

// Pitched at a pub quiz: a smart adult should get about five or six of eight.
export const DESIGN: QuizDef = {
  id: 'design', title: 'Design Eye', theme: 'studio', draw: 8,
  blurb: 'Colour, shape and the rooms we live in.',
  rewardMaterial: 'terrazzo',
  bands: bands(60),
  questions: [
    { q: 'In which country was the typeface Helvetica designed?', options: ['Germany', 'Switzerland', 'The Netherlands', 'Italy'], answer: 1 },
    { q: 'On a painter’s traditional colour wheel, what is the complementary colour of orange?', options: ['Green', 'Purple', 'Blue', 'Red'], answer: 2 },
    { q: 'Terrazzo is made by setting chips of stone or glass in what?', options: ['Resin or cement', 'Wood', 'Rubber', 'Wax'], answer: 0 },
    { q: 'Mixing a colour with grey gives you a…', options: ['Tint', 'Shade', 'Tone', 'Hue'], answer: 2 },
    { q: 'In a chevron floor, unlike herringbone, the ends of each block are…', options: ['Cut at an angle so they meet in a point', 'Square, and overlap in a staggered zigzag', 'Curved', 'Laid in alternating squares'], answer: 0 },
    { q: 'Which architect is best known for the phrase “less is more”?', options: ['Le Corbusier', 'Ludwig Mies van der Rohe', 'Frank Lloyd Wright', 'Walter Gropius'], answer: 1 },
    { q: 'In which country was the Bauhaus school founded?', options: ['Austria', 'Germany', 'Switzerland', 'The Netherlands'], answer: 1 },
    { q: 'Roughly what is the golden ratio?', options: ['1.414', '1.618', '1.732', '3.142'], answer: 1 },
    { q: 'What is the empty space around and between the objects in a design called?', options: ['Negative space', 'The grid', 'Leading', 'Bleed'], answer: 0 },
    { q: 'Linen is woven from which plant?', options: ['Cotton', 'Flax', 'Hemp', 'Jute'], answer: 1 },
    { q: 'Wallpaper whose pattern lines up at the same height on every strip is called a…', options: ['Straight match', 'Drop match', 'Half-drop', 'Free match'], answer: 0 },
    { q: 'Which of these typefaces has serifs?', options: ['Helvetica', 'Futura', 'Times New Roman', 'Arial'], answer: 2 },
    { q: 'In CMYK printing, what does the K stand for?', options: ['Key', 'Kelvin', 'Contrast', 'Kodak'], answer: 0 },
    { q: 'Charles and Ray Eames, Arne Jacobsen and Eero Saarinen are all famous for designing what?', options: ['Chairs', 'Typefaces', 'Cars', 'Teapots'], answer: 0 },
  ],
};
