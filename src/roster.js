// The drivers. Each one comes with exactly one truck, a signature move and too much to say.
import * as THREE from 'three';
import { buildElJefe } from './vehicles/eljefe.js';
import { buildSprinkles } from './vehicles/sprinkles.js';
import { buildBrisket } from './vehicles/brisket.js';
import { buildGlaze } from './vehicles/glaze.js';
import { buildDill } from './vehicles/dill.js';
import { buildKernel } from './vehicles/kernel.js';
import { buildWurst } from './vehicles/wurst.js';
import { buildLobster } from './vehicles/lobster.js';
import { buildCurry } from './vehicles/curry.js';
import { buildBrunch } from './vehicles/brunch.js';
import { buildInspector } from './vehicles/inspector.js';
import { buildGreekish } from './vehicles/greekish.js';
import { buildHabana } from './vehicles/habana.js';
import { buildCheddar } from './vehicles/cheddar.js';
import { sfx } from './fx.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const pick = a => a[Math.floor(Math.random() * a.length)];

// The tournament's final boss: not selectable, shows up for the last round at Fry Gulch.
export const BOSS = {
  id: 'inspector', boss: true, truck: 'The Health Inspector', driver: 'Inspector Harold Grimsby', color: '#6a9aff', accent: '#ffb020',
  build: buildInspector, voice: 'diesel', engine: 1.02, grip: 1.05, armor: .45,
  stats: { speed: 3, armor: 5, handling: 2 },
  bio: 'Thirty-one years with the County Department of Health. Has closed four hundred and twelve food trucks, two county fairs and, once, his own mother\'s bake sale. Gives himself a C. Nobody has ever seen him eat.',
  menu: [['Hairnet', '$500'], ['Temp. Log', '$750'], ['Rodent', 'CLOSED']],
  sig: { name: 'Citation', blurb: 'Lobs a rubber stamp the size of a hay bale. Whatever it lands on is CLOSED: weapons locked for four and a half seconds.', cd: 9,
    fn(L) { L.citation(); L.game.shout(L.truck, pick(['You\'re CLOSED.', 'That\'s a violation.', 'Where is your permit?', 'I\'ll need to see a temperature log.'])); } },
  taunts: ['Permit revoked.', 'That\'s going in the report.', 'C minus. Generous.', 'Have a nice day. Somewhere else.'],
};

// The same man, unlocked: win a Tournament and he signs up as a driver. Still tough, no longer impossible.
export const INSPECTOR = { ...BOSS, boss: false, armor: .68, stats: { speed: 3, armor: 5, handling: 2 },
  bio: 'Retired the morning after a food truck beat him at Fry Gulch. Kept the van, kept the stamp, kept the clipboard. Says he is "conducting a long-term field inspection." Has eaten one taco. Will not discuss it.',
  menu: [['Hairnet', '$500'], ['Temp. Log', '$750'], ['Late Fee', '$1,200'], ['Rodent', 'CLOSED']] };

export const ROSTER = [
  {
    id: 'jefe', truck: 'El Jefe', driver: 'Ramón "El Jefe" Ibarra', color: '#1f9d55', accent: '#ffc928',
    build: buildElJefe, voice: 'v8', engine: 1, grip: 1, armor: 1,
    stats: { speed: 3, armor: 3, handling: 3 },
    bio: 'Ran the best taco truck in three counties until a chain called Taco Tyrant opened across the street. He is not here for the prize money. He is here because someone said his salsa was "mild."',
    menu: [['Al Pastor', '$3'], ['Carne Asada', '$3.5'], ['Burrito "Jefe"', '$11']],
    sig: { name: 'Triple Salsa', blurb: 'Three homing hot-sauce rockets at once. Verde, roja, and the one in the unlabeled bottle.', cd: 11,
      fn(L) { const f = L.fwd(); for (const a of [-.22, 0, .22]) L.rocket(L.nose(2.6, 1.3), f.clone().applyAxisAngle(V(0, 1, 0), a), 1.1); L.game.shout(L.truck, '¡Que pique!'); } },
    taunts: ['That was mild.', '¡Ándale!', 'Extra salsa for you, amigo.', 'You want lime with that?'],
  },
  {
    id: 'sprinkles', truck: 'Mister Sprinkles', driver: 'Dolores "Sprinkles" Pike', color: '#f7a8c4', accent: '#8fe3c8',
    build: buildSprinkles, voice: 'whine', engine: 1.12, grip: 1.08, armor: 1.2,
    stats: { speed: 4, armor: 2, handling: 4 },
    bio: 'Twenty-two years as a rodeo clown, nine as an ice cream lady, zero days off. The chime song was supposed to be "Turkey in the Straw." Something went wrong with the speaker in 2009 and now it is something else.',
    menu: [['Rocket Pop', '$2.50'], ['Brain Freeze', '$4'], ['Sprinkle Surprise', '???']],
    sig: { name: 'Brain Freeze', blurb: 'A snowball of pure freezer burn. Whoever it hits is stuck in a block of ice for three seconds.', cd: 12,
      fn(L) { L.freezeBall(); L.game.shout(L.truck, 'Brain freeze, sugar!'); } },
    taunts: ['Chill out.', 'No refunds!', 'Sprinkles on top!', 'You dropped your cone.'],
  },
  {
    id: 'bill', truck: "Brisket Bill's", driver: 'Bill Tolliver', color: '#a8432a', accent: '#f1e2c0',
    build: buildBrisket, voice: 'diesel', engine: .92, grip: 1.05, armor: .7,
    stats: { speed: 2, armor: 5, handling: 2 },
    bio: 'Has been smoking the same brisket since 1979. Nobody has ever seen it done. Speaks maybe forty words a year, and thirty of them are "low and slow." Will ram you at exactly the speed limit.',
    menu: [['Brisket /lb', '$24'], ['Burnt Ends', '$14'], ['Sauce', 'NO.']],
    sig: { name: 'Smokestack', blurb: 'Opens the firebox. A ring of hickory fire scorches everything nearby and sets it burning.', cd: 13,
      fn(L) { L.smokeRing(); L.game.shout(L.truck, 'Low. And. Slow.'); } },
    taunts: ['Mm.', 'Low and slow.', 'Ain\'t done yet.', 'Sauce is for amateurs.'],
  },
  {
    id: 'glaze', truck: 'Glaze Daze', driver: 'Tamika "Glaze" Okafor', color: '#2bb3a8', accent: '#ff4f8b',
    build: buildGlaze, voice: 'flat4', engine: 1.05, grip: 1.12, armor: 1,
    stats: { speed: 3, armor: 3, handling: 5 },
    bio: 'Former roller derby jammer (stage name: Hole Punch). Opened a donut shop, got bored, put the donut shop on wheels, put the wheels on lifts. Runs on coffee and grudges, in that order.',
    menu: [['Maple Bacon Bar', '$3.25'], ['Apple Fritter', '$3'], ['Dozen, Mixed', '$15']],
    sig: { name: 'Sugar Rush', blurb: 'Eats a dozen donuts in one breath. Patches up the truck and doubles the engine for four seconds.', cd: 14,
      fn(L) { L.truck.repair(28); L.truck.boost = 4; sfx.whoosh(); L.game.shout(L.truck, 'SUGAR RUSH!'); } },
    taunts: ['Hole punched!', 'Glazed and confused?', 'Get rolled!', 'Fresh hot!'],
  },
  {
    id: 'dill', truck: 'The Big Dill', driver: 'Oksana "Big Dill" Brzezinski', color: '#4f7a2a', accent: '#b9c96a',
    build: buildDill, voice: 'stepvan', engine: .9, grip: .98, armor: .8,
    stats: { speed: 2, armor: 4, handling: 2 },
    bio: 'Fourth generation of Brzezinski picklers out of Buffalo. Her great-grandmother\'s brine recipe is in a safe-deposit box; her great-grandmother\'s temper is in the driver\'s seat. Has never once said "kosher dill" without air quotes.',
    menu: [['Full Sour', '$2'], ['Fried Spears', '$6'], ['Pickle-Back', '$5']],
    sig: { name: 'Brine Bomb', blurb: 'Lobs a barrel of brine over her shoulder. It bursts into a slick that sends anyone driving through it spinning.', cd: 10,
      fn(L) { L.brineBomb(); L.game.shout(L.truck, 'Get pickled!'); } },
    taunts: ['Kind of a big dill.', 'You\'re in a pickle.', 'Dill with it.', 'Brined and fined!'],
  },
  {
    id: 'kernel', truck: 'Kernel Panic', driver: 'Desmond "Kernel" Achebe', color: '#d42a2a', accent: '#ffd44a',
    build: buildKernel, voice: 'inline6', engine: 1.04, grip: 1.04, armor: 1,
    stats: { speed: 3, armor: 3, handling: 3 },
    bio: 'Spent nineteen years keeping a bank\'s mainframe alive. On the morning of his retirement party, the servers went down one last time and he walked out to the parking lot without saying a word. Bought the van that afternoon. Still answers the phone "have you tried turning it off and on again."',
    menu: [['BUTTER.EXE', '$4'], ['Blue Screen', '$6'], ['Ctrl+Alt+Salt', '$4']],
    sig: { name: 'Kernel Panic', blurb: 'The popper overheats. A dozen exploding kernels rain down all around him for a second and a half.', cd: 14,
      fn(L) { L.kernelPanic(); L.game.shout(L.truck, 'FATAL EXCEPTION!'); } },
    taunts: ['Have you tried rebooting?', 'Error 404: your bumper.', 'That\'s a feature.', 'Buffering...'],
  },
  {
    id: 'wurst', truck: 'Wurst Case Scenario', driver: 'Gunther "Wurst Case" Hoffmeyer', color: '#b81d18', accent: '#e8b84a',
    build: buildWurst, voice: 'pumper', engine: .95, grip: 1, armor: .75,
    stats: { speed: 2, armor: 5, handling: 2 },
    bio: 'Thirty-one years with Engine Company No. 9, the last eleven as the guy who cooked at the station. When the county auctioned off the old pumper, he was the only bidder. He still rings the bell at every intersection. He still slides down a pole to get to work; he installed one in his kitchen.',
    menu: [['Bratwurst', '$7'], ['Currywurst', '$8'], ['Pretzel (Head-Size)', '$9']],
    sig: { name: 'Wiener Takes All', blurb: 'Fires the spare bratwurst off the ladder like a battering ram. Whatever it hits gets blown up and shoved across the lot.', cd: 12,
      fn(L) { L.wienerTakesAll(); L.game.shout(L.truck, 'WIENER TAKES ALL!'); } },
    taunts: ['Stop, drop and roll!', 'You\'re toast. Grilled toast.', 'Mustard? No? Too late.', 'Engine Nine, on scene!'],
  },
  {
    id: 'lobster', truck: 'Big Claw Lobster Co.', driver: 'Captain Marguerite "Mags" Thibodeaux', color: '#d8361e', accent: '#1c2f55',
    build: buildLobster, voice: 'marine', engine: .98, grip: .98, armor: .85,
    stats: { speed: 3, armor: 4, handling: 2 },
    bio: 'Hauled traps out of Stonington for twenty-six years until the boat sprang a leak she could not afford to fix. So she put the boat on a truck instead. She calls every other driver "sternman," does not explain it, and has never once been seen without a thermos of chowder.',
    menu: [['Lobster Roll', '$28'], ['Chowda', '$9'], ['Butter (Cup)', '$2']],
    sig: { name: 'Pinch & Pull', blurb: 'Fires a giant claw on a line. Whatever it grabs gets reeled in hard, then squeezed.', cd: 11,
      fn(L) { L.pinchAndPull(); L.game.shout(L.truck, 'Get over here, sternman!'); } },
    taunts: ['You\'re in hot water now.', 'Shell-shocked!', 'Pinch me, I\'m winning.', 'Back to the bottom with you.'],
  },
  {
    id: 'curry', truck: 'Curry Up!', driver: 'Priya "Ghost Pepper" Raman', color: '#9ad62a', accent: '#ff8a1a',
    build: buildCurry, voice: 'kei', engine: 1.18, grip: 1.1, armor: 1.3,
    stats: { speed: 5, armor: 1, handling: 4 },
    bio: 'Former Formula Student team captain who quit engineering school one semester short to sell her grandmother\'s vindaloo out of a 660cc kei truck she tuned herself. Has a lap time for every parking lot in the county. Has never once been on time, and has never once been late either.',
    menu: [['Butter Chicken', '$11'], ['Vindaloo (Waiver)', '$12'], ['Mango Lassi', '$4']],
    sig: { name: 'Ghost Pepper', blurb: 'Two and a half seconds of fire breath. A long cone that sets everything in front of her alight.', cd: 13,
      fn(L) { L.ghostPepper(); L.game.shout(L.truck, 'EXTRA HOT!'); } },
    taunts: ['Too spicy for you?', 'Hurry up!', 'Lap record.', 'You\'re cooked.'],
  },
  {
    id: 'brunch', truck: 'The Last Brunch', driver: 'Mortimer Graves', color: '#d8b04a', accent: '#141218',
    build: buildBrunch, voice: 'hearse', engine: 1.06, grip: 1.02, armor: 1.1,
    stats: { speed: 4, armor: 2, handling: 3 },
    bio: 'Forty years as the town\'s funeral director, always the last car in the procession. Retired, kept the hearse, and discovered he had opinions about waffles. Speaks softly, drives slowly until he doesn\'t, and calls every wreck "a lovely service."',
    menu: [['Belgian Waffle', '$9'], ['Chicken & Waffles', '$13'], ['The Mourning After', '$8']],
    sig: { name: 'Waffle Iron', blurb: 'Lobs a cast-iron waffle iron at whoever is ahead. It slams shut on landing and pins them in place.', cd: 12,
      fn(L) { L.waffleIron(); L.game.shout(L.truck, 'My condolences.'); } },
    taunts: ['A lovely service.', 'Rest in pieces.', 'Brunch is served.', 'I\'ll see you at the end.'],
  },
  {
    id: 'greekish', truck: 'Greekish', driver: 'Dale "Zeus" Vandersloot', color: '#ffc81e', accent: '#55288a',
    build: buildGreekish, voice: 'stepvan', engine: .94, grip: 1.02, armor: .8,
    stats: { speed: 2, armor: 4, handling: 3 },
    bio: 'Grew up on a wheat farm in North Dakota, where the spiciest thing in the county was ranch. Twenty years in Detroit introduced him to garlic sauce and he has not been the same man since. Moved to the mountains with a rotisserie, a beard you could lose a pita in, and a nickname he gave himself. Insists the "-ish" is doing a lot of work.',
    menu: [['Greek Gyro', '$12'], ['Shawarma', '$12'], ['Zeus Fries', '$8']],
    sig: { name: 'Zeus Fries', blurb: 'Calls down the thunder. Three lightning bolts walk onto the nearest rival: whatever gets struck is singed and its weapons fried for a second and a half.', cd: 12,
      fn(L) { L.zeusBolt(); L.game.shout(L.truck, pick(['BY ZEUS!', 'Order up! Extra crispy!', 'Mythically delicious!', 'OPA!'])); } },
    taunts: ['Opa!', 'You got sauced.', 'Garlic sauce is not optional.', 'That was Greek-ish to me.'],
  },
  {
    id: 'habana', truck: 'Habana 406', driver: 'Rafa & Yoli Ferrer', color: '#c8202a', accent: '#3d8ad8',
    build: buildHabana, voice: 'classic', engine: 1.04, grip: 1.04, armor: .95,
    stats: { speed: 3, armor: 3, handling: 4 },
    bio: 'Met on a dance floor in Miami and have been arguing happily about directions ever since: he drives, she navigates, and neither has conceded a turn since 1998. Brought her abuela\'s ropa vieja, and his tío\'s 1952 sedan, then welded a kitchen to the back of it. Feed everybody, take nobody\'s lane.',
    menu: [['Ropa Vieja', '$14'], ['Cubano', '$13'], ['Mariquitas', '$5']],
    sig: { name: 'Tostón Storm', blurb: 'Two fans of razor-crisp plantain chips, flung like throwing stars. One stings. Eighteen of them is a different conversation.', cd: 10,
      fn(L) { L.plantainStorm(); L.game.shout(L.truck, pick(['¡Azúcar!', '¡Con cariño!', 'Mariquitas, mi amor!', '¡Wepa!'])); } },
    taunts: ['¡Wepa!', 'Too slow, mi amor.', 'Now you\'re ropa vieja. Old clothes.', 'The \'52 says hi.'],
  },
  {
    id: 'cheddar', truck: "Cheddar's", driver: 'Marlene "Meltdown" Cheddar', color: '#e07a14', accent: '#d2321e',
    build: buildCheddar, voice: 'stepvan', engine: 1.02, grip: 1, armor: .9,
    stats: { speed: 3, armor: 4, handling: 3 },
    bio: 'Cheddar is her married name. She says that is not why she married him, and she says it fast. Twenty-six years as a school lunch lady, until the district swapped Grilled Cheese Friday for something called a wellness wrap. She walked out with the griddle, the ladle and the hairnet. Cuts on the diagonal. Will not be taking questions about squares.',
    menu: [['The Classic', '$8'], ['Gold Rush', '$11'], ['Tomato Soup', '$4']],
    sig: { name: 'The Big Cheese', blurb: 'Rolls a whole wheel of cheddar off the roof. It goes after the nearest rival, flattens anything on the way, bounces off walls and leaves everyone it hits stuck in cheese.', cd: 13,
      fn(L) { L.bigCheese(); L.game.shout(L.truck, pick(['Say cheese!', 'Heads up! Aged eighteen months!', 'Lunch is SERVED.', 'Who wants seconds?'])); } },
    taunts: ['Single file, please.', 'The crusts stay on.', 'You\'re toast.', 'No running in my cafeteria.'],
  },
];
export const byId = id => ROSTER.find(c => c.id === id);
