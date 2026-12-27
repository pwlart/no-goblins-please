// The grip: the one object the chain's rules read (G.grip, chain.js and sim.js). CHAIN holds the chain's numbers; a way says
// how the throw button and the head behave on top of it. GAME is the way the game is played with, 1 and 2 are the trainer's.
// climb: units a second. pump: push along the arc. reach: how near the skull must pass a ring. up: seconds of Up at the shortest
// chain until he stands on the skull, the last rise of them on the way. leap: part of a jump. drag: what an idle rider loses a second.
// slip: so long after letting go a leap still counts, for a thumb that rolls from one button to the other.
export const CHAIN = { max: 8, min: 1, climb: 5, pump: 11, reach: .6, up: .25, rise: .15, leap: .6, drag: 1, slip: .15 };
// sticky: one press throws and the head stays, a second calls it home; jump off the skull brings it along. reach above
// CHAIN.reach: throws with Up or in the air are drawn to a ring. atOnce: Up still held from the throw climbs. smart: the throw
// goes to the next ring he faces. line, split: for the shell and the picture (a plain throw is inp.plain, whatever they say).
export const WAYS = { 1: {}, 2: { sticky: true, reach: 1.2, atOnce: true }, 3: { sticky: true, reach: 1.2, atOnce: true, smart: true } };
export const GAME = 3;
export const grip = (way = 1, over = {}) => ({ ...CHAIN, way, sticky: false, smart: false, atOnce: false, line: false, split: false, ...WAYS[way], ...over });
