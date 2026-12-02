/** Input bits. Each tick's input is a bitmask of these actions. */
export const A = { Left: 1, Right: 2, Up: 4, Down: 8, Jump: 16, Throw: 32, Pause: 64, Swap: 128 } as const;
