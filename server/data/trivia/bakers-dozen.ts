import { bands, type QuizDef } from './definition';

export const BAKERS_DOZEN: QuizDef = {
  id: 'bakers-dozen', title: 'Baker’s Dozen', theme: 'cabin', draw: 8,
  blurb: 'Eight questions from Hearth Bakery, from flaky pastry to the science of a good crust.',
  rewardItem: 'hearth-bread-cart',
  bands: bands(60),
  questions: [
    // https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX%3A52014XC0626%2804%29
    { q: 'Which grain gives traditional Westphalian pumpernickel its dense crumb?', options: ['Wheat', 'Barley', 'Rye', 'Oats'], answer: 2 },
    // https://www.kingarthurbaking.com/recipes/pate-a-choux-recipe
    { q: 'Which pastry starts in a saucepan, with the eggs beaten in after the flour mixture is cooked?', options: ['Choux', 'Rough puff', 'Filo', 'Sweet shortcrust'], answer: 0 },
    // https://www.kingarthurbaking.com/pro/reference/bakers-percentage
    { q: 'A bread dough uses 500 g of flour and 350 g of water. What hydration would a baker call that?', options: ['41%', '57%', '65%', '70%'], answer: 3 },
    // https://www.kingarthurbaking.com/blog/2021/02/05/tangzhong-method-soft-pillowy-cinnamon-rolls
    { q: 'What goes into a bread dough when a baker uses tangzhong?', options: ['A cold butter and flour crumb', 'A paste of cooked flour and liquid', 'An overnight mixture of flour, water and yeast', 'A spoonful of toasted flour'], answer: 1 },
    // https://www.cerealsgrains.org/publications/cc/backissues/1966/Documents/Chem43_706.pdf
    { q: 'In the Maillard reaction that browns a bread crust, what reacts with sugars?', options: ['Amino acids', 'Mineral salts', 'Fatty acids', 'Starches'], answer: 0 },
    // https://www.fortnumandmason.com/traditional-simnel-cake-290g
    { q: 'The little balls on top of a traditional simnel cake are made from what?', options: ['Fondant', 'Meringue', 'Marzipan', 'White chocolate'], answer: 2 },
    // https://www.gov.uk/protected-food-drink-names/cornish-pasty
    { q: 'Besides beef, potato and onion, which vegetable goes into a traditional Cornish pasty?', options: ['Parsnip', 'Carrot', 'Leek', 'Swede'], answer: 3 },
    // https://www.kingarthurbaking.com/blog/2026/09/01/prebake-blind-bake-pie-crust
    { q: 'If a recipe says to bake a tart case blind, what do you do?', options: ['Bake the pastry before adding the filling', 'Bake the filled tart under foil', 'Bake the whole tart and chill it in the tin', 'Bake the tart in a tray of hot water'], answer: 0 },
    // https://www.kingarthurbaking.com/pro/formulas/brioche
    { q: 'Which of these breads traditionally gets its rich crumb from generous amounts of both butter and eggs?', options: ['Ciabatta', 'Brioche', 'Baguette', 'Pain de campagne'], answer: 1 },
    // https://www.yesmilano.it/en/see-and-do/itineraries/10-things-do-milano-christmas
    { q: 'Which Italian city is most closely associated with the Christmas bread panettone?', options: ['Verona', 'Turin', 'Naples', 'Milan'], answer: 3 },
    // https://www.kingarthurbaking.com/blog/2018/06/14/the-art-and-science-of-popovers
    { q: 'What gives a classic popover its rise and hollow centre?', options: ['Gas from yeast', 'Air beaten into the whites', 'Steam from the batter', 'Gas from baking powder'], answer: 2 },
    // https://www.kingarthurbaking.com/blog/2018/10/15/making-pretzels-at-home
    { q: 'What sort of bath gives a German soft pretzel its dark, glossy crust?', options: ['A vinegar bath', 'An alkaline bath', 'A saltwater bath', 'A sugar syrup bath'], answer: 1 },
    // https://www.kingarthurbaking.com/blog/2021/09/10/baking-soda-vs-baking-powder-substitutions
    { q: 'Why can baking powder raise a batter with no acidic ingredients?', options: ['It adds its own acid', 'It reacts with the proteins in flour', 'It reacts with sugar as the batter heats', 'It makes water turn to steam sooner'], answer: 0 },
  ],
};
