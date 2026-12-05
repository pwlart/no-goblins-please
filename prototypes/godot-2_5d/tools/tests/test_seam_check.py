import os, subprocess, sys, tempfile, unittest
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import seam_check


def rgba(rgb, alpha=None):
    a = np.full(rgb.shape[:2], 255, np.uint8) if alpha is None else alpha
    return np.dstack([rgb, a]).astype(np.uint8)


def gradient(w=400, h=20):
    ramp = np.linspace(0, 255, w)
    return rgba(np.repeat(np.repeat(ramp[None, :, None], h, 0), 3, 2).astype(np.uint8))


class SeamCheckTest(unittest.TestCase):
    def test_hard_seam_fails(self):
        a = np.zeros((20, 400, 3), np.uint8)
        a[:, :200] = [0, 0, 255]
        a[:, 200:] = [255, 0, 0]
        self.assertGreater(seam_check.ratio(rgba(a), 200), 2.0)

    def test_smooth_gradient_passes(self):
        self.assertLessEqual(seam_check.ratio(gradient(), 200), 2.0)

    def test_transparent_columns_ignored(self):
        img = gradient()
        img[:, 100:110, :3] = 255          # garbage colour ...
        img[:, 100:110, 3] = 0             # ... under fully transparent columns
        # band 96..103 contains the opaque column 99 next to the transparent block (jump 99 -> 100)
        self.assertLessEqual(seam_check.ratio(img, 100), 2.0)

    def test_cli_exit_code(self):
        tool = os.path.join(os.path.dirname(__file__), '..', 'seam_check.py')
        with tempfile.TemporaryDirectory() as d:
            ok, bad = os.path.join(d, 'ok.png'), os.path.join(d, 'bad.png')
            Image.fromarray(gradient()).save(ok)
            hard = gradient()
            hard[:, 200:, :3] = 0
            Image.fromarray(hard).save(bad)
            self.assertEqual(subprocess.run([sys.executable, tool, ok, '--x', '200']).returncode, 0)
            self.assertNotEqual(subprocess.run([sys.executable, tool, bad, '--x', '200']).returncode, 0)


if __name__ == '__main__':
    unittest.main()
