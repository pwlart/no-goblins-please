import os, sys, unittest
import numpy as np

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import prep_flame


def blob(cell, x, y, w=12, h=30, rgb=(255, 120, 10)):
    """A flame-like rectangle on black, its bottom edge at row y and centre at column x."""
    a = np.zeros((cell, cell, 3), np.uint8)
    a[y - h:y, x - w // 2:x + w // 2] = rgb
    return a


def grid(cells, cols=4):
    rows = [np.concatenate(cells[i:i + cols], axis=1) for i in range(0, len(cells), cols)]
    return np.concatenate(rows, axis=0)


class PrepFlameTest(unittest.TestCase):
    def test_black_becomes_alpha(self):
        rgb = np.zeros((1, 2, 3), np.uint8)
        rgb[0, 1] = (200, 100, 20)
        out = prep_flame.black_to_alpha(rgb)
        self.assertEqual(out[0, 0, 3], 0)
        self.assertEqual(out[0, 1, 3], 200)
        straight = out[0, 1, :3].astype(float)
        self.assertTrue(np.allclose(straight * out[0, 1, 3] / 255, (200, 100, 20), atol=2))
        self.assertAlmostEqual(straight[1] / straight[0], 0.5, delta=0.01)

    def test_frames_aligned(self):
        cell = 100
        offsets = [(30, 80), (45, 70), (55, 90), (50, 75), (40, 85), (60, 80), (52, 72), (48, 88)]
        sheet = grid([blob(cell, x, y) for x, y in offsets])
        frames = prep_flame.cut_grid(prep_flame.black_to_alpha(sheet), 4, 2)
        self.assertEqual(len(frames), 8)
        aligned = prep_flame.align(frames)
        centres = [prep_flame.base_centroid(f) for f in aligned]
        self.assertLessEqual(max(c[0] for c in centres) - min(c[0] for c in centres), 2)
        self.assertLessEqual(max(c[1] for c in centres) - min(c[1] for c in centres), 2)

    def test_sheet_is_one_row_of_eight(self):
        cell = 100
        sheet = grid([blob(cell, 50, 80) for _ in range(8)])
        out = prep_flame.make_sheet(sheet)
        self.assertEqual(out.shape, (cell, 8 * cell, 4))


if __name__ == '__main__':
    unittest.main()
