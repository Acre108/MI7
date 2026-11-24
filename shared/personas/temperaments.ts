import { type PersonaQuiz, pick } from './definition';

export const TEMPERAMENTS: PersonaQuiz = {
  id: 'temperaments', title: 'Four Humours', colour: '#c97b6a', kind: 'top',
  blurb: 'The oldest personality test going: are you sanguine, choleric, melancholic or phlegmatic?',
  basedOn: 'Based on the classical four temperaments (Hippocrates and Galen)',
  outcomes: {
    sanguine: { name: 'Sanguine · The Sunbeam', blurb: 'Cheerful, chatty and optimistic. You bring the warmth to any room.' },
    choleric: { name: 'Choleric · The Firebrand', blurb: 'Driven and decisive. You see what needs doing and get on with it.' },
    melancholic: { name: 'Melancholic · The Poet', blurb: 'Thoughtful, careful and deep. You care about getting things exactly right.' },
    phlegmatic: { name: 'Phlegmatic · The Still Pond', blurb: 'Calm, patient and steady. Nothing much ruffles you.' },
  },
  questions: [
    pick('At a gathering you’re usually…', ['Telling stories and laughing', 'sanguine'], ['Organising the games', 'choleric'], ['Having one long, deep chat', 'melancholic'], ['Happily listening on the sofa', 'phlegmatic']),
    pick('When something goes wrong you…', ['Shrug and find the funny side', 'sanguine'], ['Fix it, fast', 'choleric'], ['Replay it in your head for a while', 'melancholic'], ['Stay calm and wait it out', 'phlegmatic']),
    pick('Your friends would call you…', ['Fun', 'sanguine'], ['Determined', 'choleric'], ['Thoughtful', 'melancholic'], ['Easy-going', 'phlegmatic']),
    pick('Pick a pace for your day.', ['Lots of little adventures', 'sanguine'], ['Full speed ahead', 'choleric'], ['Slow and considered', 'melancholic'], ['Gentle and unhurried', 'phlegmatic']),
    pick('Your desk looks like…', ['Covered in doodles and souvenirs', 'sanguine'], ['A command centre', 'choleric'], ['Neat, colour-coded, precise', 'melancholic'], ['Whatever, honestly, it’s fine', 'phlegmatic']),
    pick('The weakness you’d own up to…', ['Forgetting what I promised', 'sanguine'], ['Being a bit bossy', 'choleric'], ['Overthinking', 'melancholic'], ['Putting things off', 'phlegmatic']),
    pick('Your dream holiday…', ['A festival with friends', 'sanguine'], ['Climbing the biggest mountain', 'choleric'], ['A quiet museum town', 'melancholic'], ['A hammock and nowhere to be', 'phlegmatic']),
    pick('A friend is upset. You…', ['Cheer them up', 'sanguine'], ['Help them make a plan', 'choleric'], ['Feel it with them', 'melancholic'], ['Sit with them, no rush', 'phlegmatic']),
  ],
};
