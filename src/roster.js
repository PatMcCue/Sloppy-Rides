// The drivers. Each one comes with exactly one truck, a signature move and too much to say.
import * as THREE from 'three';
import { buildElJefe } from './vehicles/eljefe.js';
import { buildSprinkles } from './vehicles/sprinkles.js';
import { buildBrisket } from './vehicles/brisket.js';
import { buildGlaze } from './vehicles/glaze.js';
import { sfx } from './fx.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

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
];
export const byId = id => ROSTER.find(c => c.id === id);
