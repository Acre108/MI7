import { type PersonaQuiz, pick } from './definition';

export const WORK_COMPASS: PersonaQuiz = {
  id: 'work-compass', title: 'Work Compass', colour: '#7fab68', kind: 'top', showBars: true,
  blurb: 'Six kinds of work people love. Which way does your compass point?',
  basedOn: 'Inspired by John Holland’s six interest types (RIASEC)',
  outcomes: {
    R: { name: 'Realistic · The Maker', blurb: 'You like working with your hands, tools, plants or animals. Real things, real results.' },
    I: { name: 'Investigative · The Investigator', blurb: 'You love questions, experiments and figuring out how things work.' },
    A: { name: 'Artistic · The Creator', blurb: 'You want room to imagine, design and express things your own way.' },
    S: { name: 'Social · The Helper', blurb: 'You light up teaching, caring for or supporting other people.' },
    E: { name: 'Enterprising · The Persuader', blurb: 'You like leading, selling ideas and making things happen.' },
    C: { name: 'Conventional · The Organiser', blurb: 'You enjoy order, systems and keeping things running smoothly.' },
  },
  questions: [
    pick('Which afternoon sounds best?', ['Fixing a bike', 'R'], ['Reading about black holes', 'I'], ['Painting a mural', 'A']),
    pick('And which of these?', ['Coaching a junior team', 'S'], ['Running a market stall', 'E'], ['Sorting a messy filing cabinet', 'C']),
    pick('Pick a school subject.', ['Design and technology', 'R'], ['Art or drama', 'A'], ['Business studies', 'E']),
    pick('Pick another.', ['Science', 'I'], ['Anything with group work', 'S'], ['Maths and spreadsheets', 'C']),
    pick('A dream job for a day…', ['Carpenter', 'R'], ['Nurse', 'S'], ['Librarian', 'C']),
    pick('And another…', ['Detective', 'I'], ['Illustrator', 'A'], ['Mayor', 'E']),
    pick('You’re proudest when you…', ['Build something that works', 'R'], ['Solve a puzzle nobody else could', 'I'], ['Help someone through a bad day', 'S']),
    pick('Or when you…', ['Make something beautiful', 'A'], ['Talk people round', 'E'], ['Get everything perfectly in order', 'C']),
  ],
};
