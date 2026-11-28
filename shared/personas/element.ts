import { type PersonaQuiz, pick } from './definition';

export const ELEMENT: PersonaQuiz = {
  id: 'element', title: 'Your Element', colour: '#e3a986', kind: 'top',
  blurb: 'Earth, water, air or fire. Which one are you made of?',
  basedOn: 'Based on the classical four elements',
  outcomes: {
    earth: { name: 'Earth', blurb: 'Grounded, patient and practical. People lean on you, and you don’t wobble.' },
    water: { name: 'Water', blurb: 'Intuitive and adaptable. You flow round obstacles and feel things deeply.' },
    air: { name: 'Air', blurb: 'Quick-witted and full of ideas. You bring fresh perspective wherever you go.' },
    fire: { name: 'Fire', blurb: 'Passionate and lively. You light things up, and occasionally singe them.' },
  },
  questions: [
    // Scored on temperament, never imagery: earth is steady, water reads people, air chases ideas, fire goes all in.
    pick('Friends ring you when they need…', ['Someone to actually help move the sofa', 'earth'], ['Someone who’ll know what’s wrong before they explain', 'water'], ['A completely different way of looking at it', 'air'], ['A push to just go for it', 'fire']),
    pick('Plans change at the last minute. You…', ['Stick to what you can still do, and do it well', 'earth'], ['Go with it. You’d half sensed it coming', 'water'], ['Already have three alternatives', 'air'], ['Grumble, then throw yourself into plan B', 'fire']),
    pick('How do you take up a new interest?', ['Slowly and properly. You’re still at it years later', 'earth'], ['Usually because someone you love does it', 'water'], ['Read everything about it in a week, then move on', 'air'], ['All in: kit bought and lessons booked by Friday', 'fire']),
    pick('In a disagreement, you…', ['Hold your position and don’t budge', 'earth'], ['Pick up on what’s really upsetting them', 'water'], ['Secretly enjoy the argument itself', 'air'], ['Flare up, then get over it quickly', 'fire']),
    pick('Which compliment means most?', ['“You’re the most reliable person I know”', 'earth'], ['“You always understand”', 'water'], ['“I’d never have thought of that”', 'air'], ['“You made it happen”', 'fire']),
    pick('Your energy over a week looks like…', ['Steady. Monday and Friday feel much the same', 'earth'], ['It rises and falls with the people around me', 'water'], ['All over the place, depending on what’s caught my interest', 'air'], ['Huge bursts, then a crash', 'fire']),
    pick('A long train journey. You spend it…', ['With the snacks you packed and the book you planned', 'earth'], ['Wondering about the lives of the people opposite', 'water'], ['Starting four podcasts and finishing none', 'air'], ['Restless, wishing you were already there', 'fire']),
  ],
};
