import contextlib, io, json, os, subprocess, sys, tempfile, unittest
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import prep_sheet

CELL = 200


def synthetic_sheet(path, cols=4, rows=1, feet=(150, 170, 160, 180), xoff=None, heights=None):
    """Antialiased red figures on magenta; every figure ends on a different row."""
    s = 4
    w, h = cols * CELL, rows * CELL
    img = np.zeros((h * s, w * s, 3), np.float32)
    img[...] = [255, 0, 255]
    for i, foot in enumerate(feet):
        cx, c0 = i % cols, i // cols
        o = xoff[i] if xoff else 0
        x0 = (cx * CELL + 70 + o) * s
        x1 = (cx * CELL + 130 + o) * s
        y1 = (c0 * CELL + foot) * s
        y0 = y1 - (heights[i] if heights else 100) * s
        img[y0:y1, x0:x1] = [200, 30, 30]
        # a soft, half-covered rim column on the right
        img[y0:y1, x1:x1 + 2] = [(200 + 255) / 2, 15, (30 + 255) / 2]
        # a fist sticking out 20 px to the right, 56 px above the foot line
        img[y1 - 60 * s:y1 - 52 * s, x1 + 2 * s:x1 + 20 * s] = [230, 200, 160]
    img = img.reshape(h, s, w, s, 3).mean((1, 3))
    Image.fromarray(img.round().astype(np.uint8), 'RGB').save(path)


class SkipTest(unittest.TestCase):
    def test_skip_reads_frames_from_an_offset(self):
        with tempfile.TemporaryDirectory() as d:
            raw = os.path.join(d, 'raw.png')
            synthetic_sheet(raw, feet=(150, 170, 160, 180))
            all_cells = prep_sheet.load_cells(raw, (4, 1), 4)
            part = prep_sheet.load_cells(raw, (4, 1), 2, skip=1)
            self.assertEqual(len(part), 2)
            self.assertTrue((part[0] == all_cells[1]).all() and (part[1] == all_cells[2]).all())


class PrepSheetTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.TemporaryDirectory()
        cls.raw = os.path.join(cls.tmp.name, 'raw.png')
        cls.png = os.path.join(cls.tmp.name, 'sheet.png')
        cls.js = os.path.join(cls.tmp.name, 'frames.json')
        synthetic_sheet(cls.raw)
        prep_sheet.run(cls.raw, (4, 1), 4, 'walk', 100, cls.png, cls.js, False)
        cls.data = json.load(open(cls.js))

    @classmethod
    def tearDownClass(cls):
        cls.tmp.cleanup()

    def frame(self, anim, i):
        d = self.data[anim]
        w, h = d['size']
        with Image.open(self.png) as im:
            a = np.asarray(im.convert('RGBA'))
        return a[d['row'] * h:(d['row'] + 1) * h, i * w:(i + 1) * w]

    def test_feet_aligned(self):
        d = self.data['walk']
        for i in range(4):
            rows = np.where(self.frame('walk', i)[..., 3] > 127)[0]
            self.assertLessEqual(abs(rows.max() - d['foot_y']), 1, f'frame {i}')

    def test_no_magenta_fringe(self):
        for i in range(4):
            a = self.frame('walk', i).astype(np.float32) / 255
            visible = a[..., 3] > 0.1
            fringe = np.minimum(a[..., 0], a[..., 2]) - a[..., 1] > 0.25
            self.assertFalse((visible & fringe).any(), f'frame {i}')

    def test_json_frames(self):
        d = self.data['walk']
        self.assertEqual(d['frames'], 4)
        self.assertEqual(d['row'], 0)
        self.assertEqual(len(d['hand']), 4)
        with Image.open(self.png) as im:
            self.assertEqual(im.size[0], d['size'][0] * 4)

    def test_hand_is_the_measured_fist(self):
        d = self.data['walk']
        for i in range(4):
            x, y = d['hand'][i]
            self.assertAlmostEqual(x, prep_sheet.CELL[0] // 2 + 50 - prep_sheet.HAND_INSET, delta=3, msg=f'frame {i} x')
            self.assertAlmostEqual(y, prep_sheet.FOOT_Y - 56, delta=4, msg=f'frame {i} y')

    def test_head_box_stored(self):
        d = self.data['walk']
        for i in range(4):
            x, y, w, h = d['head'][i]
            self.assertAlmostEqual(w, 60, delta=3)
            self.assertAlmostEqual(h, 22, delta=2)

    def test_append_adds_row(self):
        synthetic_sheet(self.raw, cols=2, rows=1, feet=(150, 160))
        prep_sheet.run(self.raw, (2, 1), 2, 'hop', 100, self.png, self.js, True)
        data = json.load(open(self.js))
        self.assertEqual(data['hop']['row'], 1)
        self.assertEqual(data['hop']['frames'], 2)
        self.assertEqual(data['walk']['row'], 0)
        self.assertEqual(data['walk']['frames'], 4)



def glow_sheet(path, cols=4, rows=1, feet=(150, 170, 160, 180), dot=(100, -50), size=6, extra=None, xoff=None):
    """Pure black sheet, same grid as synthetic_sheet; a white dot sits at (dot x in cell, foot + dot y) of every figure."""
    img = np.zeros((rows * CELL, cols * CELL, 3), np.uint8)
    for i, foot in enumerate(feet):
        cx, cy = i % cols, i // cols
        x, y = cx * CELL + dot[0] + (xoff[i] if xoff else 0), cy * CELL + foot + dot[1]
        img[y - size // 2:y + size // 2, x - size // 2:x + size // 2] = 255
        if extra:
            extra(img, cx * CELL, cy * CELL)
    Image.fromarray(img, 'RGB').save(path)


def load(path):
    with Image.open(path) as im:
        return np.asarray(im.convert('RGBA'))


class GlowTest(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        d = self.tmp.name
        self.raw, self.gl = os.path.join(d, 'raw.png'), os.path.join(d, 'glow_raw.png')
        self.png, self.js, self.gpng = (os.path.join(d, n) for n in ('sheet.png', 'frames.json', 'glow.png'))
        synthetic_sheet(self.raw)

    def tearDown(self):
        self.tmp.cleanup()

    def test_dot_keeps_its_place_on_the_body_in_every_frame(self):
        glow_sheet(self.gl)
        data = prep_sheet.run(self.raw, (4, 1), 4, 'walk', 100, self.png, self.js, False, glow=self.gl, out_glow=self.gpng)
        self.assertTrue(data['walk']['glow'])
        body, glow = load(self.png), load(self.gpng)
        self.assertEqual(body.shape, glow.shape)
        w, h = prep_sheet.CELL
        rel = []
        for i in range(4):
            b, g = body[:, i * w:(i + 1) * w], glow[:, i * w:(i + 1) * w]
            ys, xs = np.where(b[..., 3] > 127)
            gy, gx = np.where(g[..., 3] > 127)
            rel.append((gx.mean() - xs.min(), gy.mean() - ys.max()))
        for r in rel:
            self.assertAlmostEqual(r[0], rel[0][0], delta=1)
            self.assertAlmostEqual(r[1], rel[0][1], delta=1)
        self.assertAlmostEqual(rel[0][1], -50, delta=1.5)
        self.assertAlmostEqual(rel[0][0], 30, delta=1.5)   # raw: dot x 100, body left edge x 70

    def test_dot_follows_each_frames_own_scale_and_shift(self):
        # body x position and height differ per frame, scale is 0.7: the dot must sit at the scaled offset from the body
        xoff, heights = (0, 15, -10, 25), (100, 90, 110, 100)
        synthetic_sheet(self.raw, xoff=xoff, heights=heights)
        glow_sheet(self.gl, xoff=xoff, dot=(120, -50))   # dot 50 raw px right of the body's left edge (x 70)
        prep_sheet.run(self.raw, (4, 1), 4, 'walk', 70, self.png, self.js, False, glow=self.gl, out_glow=self.gpng)
        body, glow = load(self.png), load(self.gpng)
        w = prep_sheet.CELL[0]
        for i in range(4):
            b, g = body[:, i * w:(i + 1) * w], glow[:, i * w:(i + 1) * w]
            ys, xs = np.where(b[..., 3] > 127)
            gy, gx = np.where(g[..., 3] > 127)
            # raw geometry: body left edge at x = 70 + xoff, dot centre at x = 120 + xoff, so the dot is 50 raw px right of
            # the left edge (the fist on the right is not used: it may be dropped as a speck at this scale)
            self.assertAlmostEqual(gx.mean() - xs.min(), 50 * 0.7, delta=1.5, msg=f'frame {i} x')
            self.assertAlmostEqual(gy.mean() - ys.max(), -50 * 0.7, delta=1.5, msg=f'frame {i} y')

    def test_glow_poking_out_of_the_cell_is_clipped_with_a_warning(self):
        def poke(img, x0, y0):
            img[y0:y0 + CELL, x0 + 60:x0 + 140] = 255   # a bright bar from the top edge of every cell
        glow_sheet(self.gl, extra=poke)
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            prep_sheet.run(self.raw, (4, 1), 4, 'walk', 100, self.png, self.js, False, glow=self.gl, out_glow=self.gpng)
        self.assertIn('warning', buf.getvalue())
        self.assertEqual(load(self.gpng).shape, load(self.png).shape)

    def test_append_adds_a_glow_row(self):
        glow_sheet(self.gl)
        prep_sheet.run(self.raw, (4, 1), 4, 'walk', 100, self.png, self.js, False, glow=self.gl, out_glow=self.gpng)
        synthetic_sheet(self.raw, cols=2, rows=1, feet=(150, 160))
        glow_sheet(self.gl, cols=2, feet=(150, 160))
        data = prep_sheet.run(self.raw, (2, 1), 2, 'hop', 100, self.png, self.js, True, glow=self.gl, out_glow=self.gpng)
        self.assertEqual(data['hop']['row'], 1)
        self.assertEqual(load(self.gpng).shape, load(self.png).shape)
        self.assertEqual(load(self.gpng).shape[0], 2 * prep_sheet.CELL[1])

    def test_glow_raw_of_a_different_pixel_size_is_refused_before_writing(self):
        for size in ((CELL * 4, CELL + 1), (CELL * 4 + 1, CELL), (CELL * 2, CELL * 2)):
            Image.fromarray(np.zeros((size[1], size[0], 3), np.uint8), 'RGB').save(self.gl)
            with self.assertRaisesRegex(ValueError, 'same pixel size'):
                prep_sheet.run(self.raw, (4, 1), 4, 'walk', 100, self.png, self.js, False, glow=self.gl, out_glow=self.gpng)
            self.assertFalse(os.path.exists(self.png) or os.path.exists(self.js) or os.path.exists(self.gpng))
        glow_sheet(self.gl)   # same size as the body raw passes
        prep_sheet.run(self.raw, (4, 1), 4, 'walk', 100, self.png, self.js, False, glow=self.gl, out_glow=self.gpng)
        self.assertTrue(os.path.exists(self.gpng))

    def test_without_glow_nothing_changes(self):
        prep_sheet.run(self.raw, (4, 1), 4, 'walk', 100, self.png, self.js, False)
        data = json.load(open(self.js))
        self.assertNotIn('glow', data['walk'])
        self.assertFalse(os.path.exists(self.gpng))


class KeepYTest(unittest.TestCase):
    """--keep-y (floating figures): frames keep their vertical offset, the lowest frame stands on the foot line."""
    FEET = (150, 170, 160, 180)   # raw bottom row of each synthetic figure, all 100 px tall (scale 1 at --height 100)

    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        d = self.tmp.name
        self.raw, self.gl = os.path.join(d, 'raw.png'), os.path.join(d, 'glow_raw.png')
        self.png, self.js, self.gpng = (os.path.join(d, n) for n in ('sheet.png', 'frames.json', 'glow.png'))
        synthetic_sheet(self.raw, feet=self.FEET)

    def tearDown(self):
        self.tmp.cleanup()

    def bottoms(self, path, row=0, n=4):
        w, h = prep_sheet.CELL
        a = load(path)[row * h:(row + 1) * h]
        return [int(np.where(a[:, i * w:(i + 1) * w, 3] > 127)[0].max()) for i in range(n)]

    def test_frames_keep_their_relative_vertical_offset(self):
        prep_sheet.run(self.raw, (4, 1), 4, 'float', 100, self.png, self.js, False, keep_y=True)
        # expected from the geometry: bottom = FOOT_Y - (lowest raw bottom - raw bottom of the frame)
        expected = [prep_sheet.FOOT_Y - (max(self.FEET) - f) for f in self.FEET]
        for got, want in zip(self.bottoms(self.png), expected):
            self.assertAlmostEqual(got, want, delta=1)
        self.assertEqual(len(set(self.bottoms(self.png))), 4)

    def test_default_puts_every_bottom_on_the_foot_line(self):
        prep_sheet.run(self.raw, (4, 1), 4, 'float', 100, self.png, self.js, False)
        for got in self.bottoms(self.png):
            self.assertAlmostEqual(got, prep_sheet.FOOT_Y, delta=1)

    def test_glow_keeps_its_spot_on_the_body_and_moves_with_it(self):
        glow_sheet(self.gl, feet=self.FEET)   # dot 50 px above each figure's bottom
        prep_sheet.run(self.raw, (4, 1), 4, 'float', 100, self.png, self.js, False, glow=self.gl, out_glow=self.gpng, keep_y=True)
        w, h = prep_sheet.CELL
        glow = load(self.gpng)
        for i, foot in enumerate(self.FEET):
            gy = np.where(glow[:, i * w:(i + 1) * w, 3] > 127)[0].mean()
            want = prep_sheet.FOOT_Y - (max(self.FEET) - foot) - 50
            self.assertAlmostEqual(gy, want, delta=1.5, msg=f'frame {i}')

    def test_append_with_keep_y_keeps_earlier_rows(self):
        prep_sheet.run(self.raw, (4, 1), 4, 'walk', 100, self.png, self.js, False)
        before = load(self.png).copy()
        synthetic_sheet(self.raw, cols=2, rows=1, feet=(150, 170))
        data = prep_sheet.run(self.raw, (2, 1), 2, 'float', 100, self.png, self.js, True, keep_y=True)
        self.assertEqual(data['float']['row'], 1)
        after = load(self.png)
        self.assertTrue((after[:prep_sheet.CELL[1]] == before).all())
        w, h = prep_sheet.CELL
        b = self.bottoms(self.png, row=1, n=2)
        self.assertAlmostEqual(b[0], prep_sheet.FOOT_Y - 20, delta=1)
        self.assertAlmostEqual(b[1], prep_sheet.FOOT_Y, delta=1)


class SpeckTest(unittest.TestCase):
    def test_small_islands_removed_big_kept(self):
        a = np.zeros((40, 40), np.float32)
        a[5:25, 5:25] = 1.0
        a[35:37, 35:37] = 1.0
        out = prep_sheet.drop_specks(a, 60)
        self.assertEqual(out[36, 36], 0.0)
        self.assertEqual(out[10, 10], 1.0)


class StanceStepTest(unittest.TestCase):
    def test_foot_switch_is_skipped(self):
        # planted foot moves back 24 px per frame for 4 frames, then the other foot is planted far in front
        x = [180, 156, 132, 108, 180, 156, 132, 108]
        self.assertAlmostEqual(prep_sheet.stance_step(x), 24.0)

    def test_old_range_method_would_be_wrong(self):
        x = [176.5, 140, 128, 103, 170.5, 138, 125.5, 105.5]
        step = prep_sheet.stance_step(x)
        self.assertGreater(step, 20.0)
        self.assertLess(step, 25.0)   # not 73.5 / 4 = 18.4


if __name__ == '__main__':
    unittest.main()
