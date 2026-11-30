/** 16-bit PCM stereo WAV encoder. */

export function encodeWav(
  left: Float32Array,
  right: Float32Array,
  sampleRate: number,
  bits: 16,
): Uint8Array {
  if (bits !== 16) throw new Error('Only 16-bit WAV is supported');
  if (left.length !== right.length) throw new Error('Channels differ in length');
  const frames = left.length;
  const dataBytes = frames * 4;
  const out = new Uint8Array(44 + dataBytes);
  const view = new DataView(out.buffer);
  const tag = (offset: number, text: string): void => {
    for (let i = 0; i < 4; i++) view.setUint8(offset + i, text.charCodeAt(i));
  };
  tag(0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 2, true); // channels
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 4, true); // byte rate
  view.setUint16(32, 4, true); // block align
  view.setUint16(34, 16, true);
  tag(36, 'data');
  view.setUint32(40, dataBytes, true);
  const pcm = (x: number): number => Math.round(Math.max(-1, Math.min(1, x)) * 32767);
  for (let i = 0; i < frames; i++) {
    view.setInt16(44 + i * 4, pcm(left[i]), true);
    view.setInt16(46 + i * 4, pcm(right[i]), true);
  }
  return out;
}
