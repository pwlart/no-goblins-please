import contextlib, io, os, sys, unittest
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import torch_check

BOX = (16, 16, 48, 48)


def img(path, patch=None, base=(0.1, 0.1, 0.12)):
    a = np.ones((64, 64, 3)) * np.array(base)
    if patch is not None:
        x0, y0, x1, y1 = BOX
        a[y0:y1, x0:x1] = np.clip(a[y0:y1, x0:x1] + np.array(patch), 0, 1)
    Image.fromarray((a * 255 + 0.5).astype(np.uint8)).save(path)


class TorchCheckTest(unittest.TestCase):
    def setUp(self):
        import tempfile
        self.tmp = tempfile.TemporaryDirectory()
        self.unlit = os.path.join(self.tmp.name, 'unlit.png')
        self.lit = os.path.join(self.tmp.name, 'lit.png')
        img(self.unlit)

    def tearDown(self):
        self.tmp.cleanup()

    def measure(self, patch, flame=BOX, ref_delta=None):
        img(self.lit, patch)
        return torch_check.measure(self.lit, self.unlit, flame, BOX, ref_delta)

    def test_white_blob_fails_on_clip_share(self):
        r = self.measure((0.95, 0.95, 0.95))
        self.assertGreater(r['clip_share'], 0.05)
        self.assertFalse(r['passed'])

    def test_orange_pool_passes(self):
        r = self.measure((0.30, 0.15, 0.04), flame=(0, 0, 4, 4))
        self.assertTrue(20 <= r['pool_hue'] <= 50, r['pool_hue'])
        self.assertEqual(r['clip_share'], 0.0)
        self.assertTrue(r['passed'])

    def test_pink_pool_fails_on_hue(self):
        r = self.measure((0.30, 0.12, 0.22), flame=(0, 0, 4, 4))
        self.assertFalse(20 <= r['pool_hue'] <= 50, r['pool_hue'])
        self.assertFalse(r['passed'])

    def test_weak_pool_fails_against_reference(self):
        strong = self.measure((0.30, 0.15, 0.04), flame=(0, 0, 4, 4), ref_delta=0.17)
        weak = self.measure((0.30, 0.15, 0.04), flame=(0, 0, 4, 4), ref_delta=0.5)
        self.assertTrue(strong['passed'])
        self.assertFalse(weak['passed'])

    def test_cli_exit_code(self):
        img(self.lit, (0.30, 0.15, 0.04))
        with contextlib.redirect_stdout(io.StringIO()):
            ok = torch_check.main([self.lit, self.unlit, '--flame', '0,0,4,4', '--pool', '16,16,48,48'])
            bad = torch_check.main([self.lit, self.unlit, '--flame', '16,16,48,48', '--pool', '16,16,48,48',
                                    '--ref-delta', '5'])
        self.assertEqual((ok, bad), (0, 1))


if __name__ == '__main__':
    unittest.main()
