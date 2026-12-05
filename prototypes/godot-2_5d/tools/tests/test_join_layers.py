import os, sys, unittest
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import join_layers


def solid(w, rgb, h=10):
    return np.dstack([np.full((h, w, 3), rgb, np.uint8), np.full((h, w), 255, np.uint8)])


class JoinTest(unittest.TestCase):
    def test_join_width(self):
        out = join_layers.join([solid(100, (0, 0, 0)), solid(80, (50, 50, 50)), solid(120, (255, 255, 255))], 21)
        self.assertEqual(out.shape[1], 100 + 80 + 120 - 2 * 21)

    def test_join_width_with_one_overlap_per_join(self):
        out = join_layers.join([solid(100, (0, 0, 0)), solid(80, (50, 50, 50)), solid(120, (255, 255, 255))], [21, 40])
        self.assertEqual(out.shape[1], 100 + 80 + 120 - 21 - 40)

    def test_join_blends(self):
        out = join_layers.join([solid(100, (0, 0, 0)), solid(100, (200, 100, 50))], 21)
        mid = 100 - 21 + 10          # centre column of the overlap
        for c, v in enumerate((100, 50, 25)):
            self.assertLessEqual(abs(int(out[5, mid, c]) - v), 1)
        self.assertEqual(tuple(out[5, 0, :3]), (0, 0, 0))
        self.assertEqual(tuple(out[5, -1, :3]), (200, 100, 50))

    def test_blend_keeps_opaque_colour_beside_transparent(self):
        a = solid(50, (255, 0, 0))
        b = solid(50, (0, 0, 255))
        b[..., 3] = 0
        out = join_layers.join([a, b], 11)
        self.assertEqual(tuple(out[5, 50 - 11 + 5, :3]), (255, 0, 0))


if __name__ == '__main__':
    unittest.main()
