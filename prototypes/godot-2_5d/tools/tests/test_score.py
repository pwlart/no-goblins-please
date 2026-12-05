import os, sys, tempfile, unittest
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import score


def concept(path):
    rng = np.random.default_rng(1)
    a = (rng.random((108, 192, 3)) * 255).astype(np.uint8)
    Image.fromarray(a).save(path)


class ScoreTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.path = os.path.join(cls.tmp.name, 'c.png')
        concept(cls.path)

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def test_darken_identity(self):
        ref = score.load_concept(self.path, 1.0)
        self.assertLess(score.stats(self.path, ref)['dE_gesamt'], 0.01)

    def test_darken_lowers_L(self):
        plain = score.load_concept(self.path, 1.0)
        dark = score.load_concept(self.path, 0.5)
        self.assertLess(score.lab(dark)[..., 0].mean(), score.lab(plain)[..., 0].mean())
        self.assertGreater(score.stats(self.path, dark)['dE_gesamt'], 1.0)


if __name__ == '__main__':
    unittest.main()
