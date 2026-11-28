import { type PersonaQuiz, pick } from './definition';

export const HOUSEPLANT: PersonaQuiz = {
  id: 'houseplant', title: 'Which Houseplant?', colour: '#86b56f', kind: 'top',
  blurb: 'Every flat needs a plant. Which one are you?',
  basedOn: 'An original Pebble Court quiz',
  outcomes: {
    fern: { name: 'The Fern', blurb: 'Lush, soft and a little sensitive. Treat you right and you absolutely thrive.' },
    cactus: { name: 'The Cactus', blurb: 'Independent and resilient. Prickly to strangers, a softie to friends.' },
    monstera: { name: 'The Monstera', blurb: 'Big, bold and dramatic. You fill a room without trying.' },
    ivy: { name: 'The Trailing Ivy', blurb: 'Adaptable and sociable. You reach out and connect everyone together.' },
  },
  questions: [
    pick('When you’re ill, you want…', ['Someone to bring soup and fuss a bit', 'fern'], ['To be left alone until it’s over', 'cactus'], ['Everyone to know exactly how ill you are', 'monstera'], ['Company on the sofa and the group chat going', 'ivy']),
    pick('First week at a new job. By Friday you’ve…', ['Found the one person you trust', 'fern'], ['Kept your head down and done good work', 'cactus'], ['Been noticed by everyone, the boss included', 'monstera'], ['Learned everyone’s name and who they know', 'ivy']),
    pick('When life gets tough you…', ['Need a quiet few days and a bit of looking after', 'fern'], ['Get on with it and tell people afterwards', 'cactus'], ['Talk it through, loudly, with anyone who’ll listen', 'monstera'], ['Lean on your people and find a way round', 'ivy']),
    pick('What do friends tease you about?', ['Being a bit sensitive', 'fern'], ['Taking three weeks to reply', 'cactus'], ['Your entrances', 'monstera'], ['Knowing someone everywhere you go', 'ivy']),
    pick('At a party you…', ['Stay close to the friend you came with', 'fern'], ['Arrive late and leave early, having had a lovely time', 'cactus'], ['End up telling the story everyone gathers round for', 'monstera'], ['Introduce two people who’ll be friends for years', 'ivy']),
    pick('Your style…', ['Soft knits', 'fern'], ['Minimal', 'cactus'], ['Statement pieces', 'monstera'], ['Mix and match', 'ivy']),
    pick('Your texting style…', ['Long and thoughtful, sometimes a voice note', 'fern'], ['“ok”', 'cactus'], ['Capitals, and a GIF to finish', 'monstera'], ['Six group chats on the go at once', 'ivy']),
  ],
};
