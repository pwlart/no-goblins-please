import os, unittest
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(__file__), '..', '..')
# Where the toad used to sit on the storm tower, in art/area/L3.png pixels.
BOX = (3380, 370, 3545, 510)
SEAMS = (1060, 2780)


def purple_share(path, box):
    im = Image.open(path).convert('RGBA').crop(box)
    a = np.asarray(im)
    opaque = a[..., 3] > 127
    hsv = np.asarray(im.convert('RGB').convert('HSV')).astype(np.float32)
    hue = hsv[..., 0] * 360 / 255
    sat = hsv[..., 1] / 255
    purple = opaque & (hue >= 260) & (hue <= 300) & (sat > 0.35)
    return purple.sum() / purple.size


class AreaHasNoToadTest(unittest.TestCase):
    def test_painted_toad_is_gone_from_area_layer(self):
        self.assertLess(purple_share(os.path.join(ROOT, 'art/area/L3.png'), BOX), 0.005)

    def test_painted_toad_is_gone_from_storm_layer(self):
        # same tower in the storm layer (area x = storm x + offset); the share must stay small there too
        self.assertLess(purple_share(os.path.join(ROOT, 'art/storm/L3.png'), (BOX[0] - 1920, BOX[1], BOX[2] - 1920, BOX[3])), 0.005)


if __name__ == '__main__':
    unittest.main()
