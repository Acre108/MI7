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
    pick('Pick a place to sit and think.', ['Under an old tree', 'earth'], ['By a river', 'water'], ['On a windy hilltop', 'air'], ['Beside a campfire', 'fire']),
    pick('Your friends rely on you for…', ['Sensible advice', 'earth'], ['Understanding', 'water'], ['New ideas', 'air'], ['Getting them excited', 'fire']),
    pick('Pick a hobby.', ['Gardening', 'earth'], ['Swimming', 'water'], ['Kite flying', 'air'], ['Cooking with lots of chilli', 'fire']),
    pick('In an argument you…', ['Hold your ground', 'earth'], ['Feel your way through', 'water'], ['Debate it logically', 'air'], ['Get heated', 'fire']),
    pick('Which colour palette?', ['Moss and clay', 'earth'], ['Sea blues', 'water'], ['Clouds and pale sky', 'air'], ['Sunset orange', 'fire']),
    pick('Your energy is…', ['Slow and steady', 'earth'], ['Ebbing and flowing', 'water'], ['Restless and changeable', 'air'], ['Big bursts', 'fire']),
    pick('A perfect gift for you…', ['A potted plant', 'earth'], ['A bath bomb', 'water'], ['A good book of ideas', 'air'], ['Concert tickets', 'fire']),
  ],
};
