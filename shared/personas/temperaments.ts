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
    pick('At a wedding, you’re the one…', ['Giving a speech nobody scheduled', 'sanguine'], ['Making sure the timings don’t slip', 'choleric'], ['Quietly undone by the vows', 'melancholic'], ['Happy at the same table all evening', 'phlegmatic']),
    pick('Your train is cancelled. You…', ['Get chatting to the stranger next to you', 'sanguine'], ['Are already booking a car', 'choleric'], ['Wonder if you should have caught the earlier one', 'melancholic'], ['Get a coffee and wait for the next one', 'phlegmatic']),
    pick('Your phone’s notes app is mostly…', ['Funny things people said', 'sanguine'], ['To-do lists with deadlines', 'choleric'], ['Half-finished thoughts and drafts', 'melancholic'], ['Empty, apart from a shopping list from 2022', 'phlegmatic']),
    pick('A group trip needs planning. You…', ['Start the group chat and give it a silly name', 'sanguine'], ['Book everything before anyone can dither', 'choleric'], ['Make a spreadsheet comparing every option', 'melancholic'], ['Go wherever. Just tell me when to be there', 'phlegmatic']),
    pick('Choosing a restaurant, you go for…', ['Whichever looks busiest and most fun', 'sanguine'], ['The one I’ve already booked', 'choleric'], ['The best reviewed, after reading all the reviews', 'melancholic'], ['Wherever everyone else fancies', 'phlegmatic']),
    pick('The weakness you’d own up to…', ['Forgetting what I promised', 'sanguine'], ['Being a bit bossy', 'choleric'], ['Overthinking', 'melancholic'], ['Putting things off', 'phlegmatic']),
    pick('Your dream holiday…', ['A festival with friends', 'sanguine'], ['Climbing the biggest mountain', 'choleric'], ['A quiet museum town', 'melancholic'], ['A hammock and nowhere to be', 'phlegmatic']),
    pick('A friend is upset. You…', ['Get them laughing, even a little', 'sanguine'], ['Help them make a plan', 'choleric'], ['Feel it right alongside them', 'melancholic'], ['Sit with them, no rush', 'phlegmatic']),
  ],
};
