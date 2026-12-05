import os, sys, tempfile, unittest
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import remove_object


@unittest.skipUnless(os.environ.get('LAMA_ONNX'), 'LAMA_ONNX not set (local LaMa model)')
class RemoveObjectTest(unittest.TestCase):
    def test_mask_area_changed_rest_identical(self):
        rng = np.random.default_rng(3)
        yy, xx = np.mgrid[0:600, 0:700]
        base = np.dstack([(xx * 0.6) % 256, (yy * 0.8) % 256, np.full(xx.shape, 90)]).astype(np.uint8)
        base[100:160, 150:230] = (250, 20, 20)  # the "object"
        mask = np.zeros((600, 700), np.uint8)
        mask[95:165, 145:235] = 255
        with tempfile.TemporaryDirectory() as d:
            p_in, p_mask, p_out = (os.path.join(d, n) for n in ('in.png', 'mask.png', 'out.png'))
            Image.fromarray(base).save(p_in)
            Image.fromarray(mask).save(p_mask)
            remove_object.remove(p_in, p_mask, p_out)
            out = np.asarray(Image.open(p_out).convert('RGB'))
        self.assertEqual(out.shape, base.shape)
        outside = mask == 0
        self.assertTrue((out[outside] == base[outside]).all())
        inside = out[100:160, 150:230].astype(int)
        self.assertLess(np.abs(inside - np.array([250, 20, 20])).sum(axis=2).mean(), 400)  # no longer the red block
        self.assertGreater(np.abs(inside - np.array([250, 20, 20])).sum(axis=2).mean(), 100)


class MaskHelpersTest(unittest.TestCase):
    def test_window_covers_mask_and_fits_image(self):
        mask = np.zeros((941, 1671), bool)
        mask[320:450, 1260:1435] = True
        x0, y0 = remove_object.window_origin(mask, 512)
        self.assertTrue(0 <= x0 <= 1671 - 512 and 0 <= y0 <= 941 - 512)
        ys, xs = np.where(mask)
        self.assertTrue(x0 <= xs.min() and xs.max() < x0 + 512 and y0 <= ys.min() and ys.max() < y0 + 512)


if __name__ == '__main__':
    unittest.main()
