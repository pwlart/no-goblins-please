"""Removes a painted object from an image with LaMa inpainting (local ONNX model).

Usage: LAMA_ONNX=<path to lama_fp32.onnx> python tools/remove_object.py <in.png> <mask.png> <out.png> [--key-magenta]

The mask is a grey image of the same size; pixels above 127 are filled. LaMa works on a 512 x 512 window at
native resolution around the mask (it must fit), only pixels inside the mask (draw it generously) are replaced,
everything else stays byte-identical.
With --key-magenta (layers painted on a #FF00FF background) filled pixels that look like background haze are
snapped to pure #FF00FF so that the later keying sees a clean hole instead of a soft purple haze. The model path comes from the environment variable only.
"""
import os
import sys

import numpy as np
from PIL import Image

SIZE = 512
SNAP_SPILL = 0.3  # key_magenta: filled pixels with at least this much magenta spill become pure background


def window_origin(mask, size=SIZE):
    """Top-left corner of a size x size window that contains the whole mask and lies inside the image."""
    h, w = mask.shape
    ys, xs = np.where(mask)
    if xs.max() - xs.min() >= size or ys.max() - ys.min() >= size:
        raise ValueError(f'mask larger than the {size} px window')
    x0 = min(max(int((xs.min() + xs.max()) // 2 - size // 2), 0), w - size)
    y0 = min(max(int((ys.min() + ys.max()) // 2 - size // 2), 0), h - size)
    return x0, y0


def remove(in_path, mask_path, out_path, key_magenta=False):
    import onnxruntime
    model = os.environ.get('LAMA_ONNX')
    if not model:
        raise SystemExit('set LAMA_ONNX to the LaMa ONNX model file')
    img = np.asarray(Image.open(in_path).convert('RGB'))
    mask = np.asarray(Image.open(mask_path).convert('L')) > 127
    if img.shape[:2] != mask.shape:
        raise ValueError('mask and image sizes differ')
    if min(mask.shape) < SIZE:
        raise ValueError(f'image smaller than {SIZE} px')
    x0, y0 = window_origin(mask)
    sub = img[y0:y0 + SIZE, x0:x0 + SIZE].astype(np.float32) / 255
    msub = mask[y0:y0 + SIZE, x0:x0 + SIZE].astype(np.float32)
    session = onnxruntime.InferenceSession(model, providers=['CPUExecutionProvider'])
    out = session.run(None, {'image': sub.transpose(2, 0, 1)[None], 'mask': msub[None, None]})[0][0]
    filled = np.clip(out.transpose(1, 2, 0) / 255, 0, 1)
    if key_magenta:
        spill = np.minimum(filled[..., 0], filled[..., 2]) - filled[..., 1]
        filled = np.where((spill > SNAP_SPILL)[..., None], np.array([1.0, 0.0, 1.0], np.float32), filled)
    result = img.copy()
    m = mask[y0:y0 + SIZE, x0:x0 + SIZE]
    result[y0:y0 + SIZE, x0:x0 + SIZE][m] = (filled[m] * 255 + 0.5).astype(np.uint8)
    Image.fromarray(result).save(out_path)


if __name__ == '__main__':
    args = [a for a in sys.argv[1:] if a != '--key-magenta']
    if len(args) != 3:
        sys.exit(__doc__)
    remove(*args, key_magenta='--key-magenta' in sys.argv)
