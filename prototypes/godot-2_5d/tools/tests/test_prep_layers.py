import os, sys, tempfile, unittest
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import prep_layers

NAMES = ['1-himmel', '2-ruinen', '3-mitte', '4-nah', '5-vorne']


def synthetic_raw(path):
    """Red disc on a magenta key background; the antialiased rim blends both colours."""
    s, w, h = 4, 1672, 941
    yy, xx = np.mgrid[0:h * s, 0:w * s]
    inside = ((xx - w * s / 2) ** 2 + (yy - h * s / 2) ** 2) < (300 * s) ** 2
    rgb = np.where(inside[..., None], [255, 0, 0], [255, 0, 255]).astype(np.float32)
    cov = inside.astype(np.float32)
    rgb = rgb.reshape(h, s, w, s, 3).mean((1, 3))
    # keyed export: the background keeps its magenta, only the coverage becomes alpha
    alpha = cov.reshape(h, s, w, s).mean((1, 3))
    a = np.dstack([rgb, alpha * 255]).round().astype(np.uint8)
    Image.fromarray(a, 'RGBA').save(path)


class PrepTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        raw = os.path.join(cls.tmp.name, 'raw')
        cls.out = os.path.join(cls.tmp.name, 'out')
        os.makedirs(raw)
        os.makedirs(cls.out)
        for n in NAMES:
            synthetic_raw(os.path.join(raw, f'ebene-{n}.png'))
        prep_layers.prep(raw, cls.out, 200)

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_prep_no_magenta_fringe(self):
        with Image.open(os.path.join(self.out, 'L2.png')) as im:
            a = np.asarray(im.convert('RGBA')).astype(np.float32) / 255
        visible = a[..., 3] > 0.1
        fringe = np.minimum(a[..., 0], a[..., 2]) - a[..., 1] > 0.25
        self.assertFalse((visible & fringe).any())

    def test_prep_output_size(self):
        for i in range(5):
            with Image.open(os.path.join(self.out, f'L{i}.png')) as im:
                self.assertEqual(im.size, (2120, 1080))

    def test_prep_writes_normal_map(self):
        self.assertTrue(os.path.exists(os.path.join(self.out, 'L3_nrm.png')))


class KeyTest(unittest.TestCase):
    def test_key_magenta_separates_background(self):
        rgb = np.zeros((4, 4, 3), np.uint8)
        rgb[...] = [255, 0, 255]
        rgb[1:3, 1:3] = [40, 60, 90]
        a = prep_layers.key_magenta(rgb)
        self.assertEqual(a[0, 0, 3], 0)
        self.assertEqual(a[1, 1, 3], 255)

    def test_key_magenta_keeps_red_opaque(self):
        rgb = np.full((2, 2, 3), [200, 20, 30], np.uint8)
        self.assertTrue((prep_layers.key_magenta(rgb)[..., 3] == 255).all())

    def test_find_raw_matches_by_number(self):
        with tempfile.TemporaryDirectory() as d:
            open(os.path.join(d, 'ebene-2-fern.png'), 'wb').close()
            self.assertTrue(prep_layers.find_raw(d, 1).endswith('ebene-2-fern.png'))
            with self.assertRaises(FileNotFoundError):
                prep_layers.find_raw(d, 0)

    def test_find_raw_skips_untouched_originals(self):
        with tempfile.TemporaryDirectory() as d:
            for n in ('ebene-4-nah.orig.png', 'ebene-4-nah.png'):
                open(os.path.join(d, n), 'wb').close()
            self.assertTrue(prep_layers.find_raw(d, 3).endswith('ebene-4-nah.png'))
            self.assertFalse(prep_layers.find_raw(d, 3).endswith('.orig.png'))


if __name__ == '__main__':
    unittest.main()
