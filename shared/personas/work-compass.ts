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
    pick('Which afternoon sounds best?', ['Rebuilding a bike from parts', 'R'], ['Falling down a research rabbit hole', 'I'], ['Painting a mural on a friend’s wall', 'A']),
    pick('And which of these?', ['Showing the new starter the ropes', 'S'], ['Pitching an idea to a room of strangers', 'E'], ['Untangling a shared spreadsheet everyone has broken', 'C']),
    pick('Pick an evening class.', ['Woodwork', 'R'], ['Life drawing', 'A'], ['Public speaking', 'E']),
    pick('And another.', ['Astronomy', 'I'], ['Sign language', 'S'], ['Spreadsheets, properly', 'C']),
    pick('A job to try for one day…', ['Tree surgeon', 'R'], ['Primary school teacher', 'S'], ['Air traffic controller', 'C']),
    pick('And another…', ['Forensic scientist', 'I'], ['Set designer', 'A'], ['Restaurant owner', 'E']),
    pick('You’re proudest when you…', ['Build something that works', 'R'], ['Solve a puzzle nobody else could', 'I'], ['Help someone through a bad day', 'S']),
    pick('Or when you…', ['Make something beautiful', 'A'], ['Talk people round', 'E'], ['Get everything perfectly in order', 'C']),
  ],
};
