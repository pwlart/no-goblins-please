/** FNV-1a 32-bit over the four little-endian bytes of each added value. */
export class Hasher {
  private h = 0x811c9dc5;

  add(n: number): void {
    const v = n | 0;
    for (let i = 0; i < 32; i += 8) {
      this.h = Math.imul(this.h ^ ((v >>> i) & 0xff), 0x01000193);
    }
  }

  get(): number {
    return this.h >>> 0;
  }
}
