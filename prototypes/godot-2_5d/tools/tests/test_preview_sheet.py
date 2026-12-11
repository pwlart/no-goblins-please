import json, os, sys, tempfile, unittest
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import preview_sheet

W, H = 280, 250


def make_sheet(d, pink=False, island=False, glow=False):
    sheet = np.zeros((H, 2 * W, 4), np.float32)
    for i in range(2):
        sheet[60:230, i * W + 100:i * W + 160] = [0.8, 0.2, 0.2, 1]
        if pink:
            sheet[100, i * W + 99] = [1.0, 0.2, 1.0, 0.5]   # half-covered magenta rim pixel
        else:
            sheet[100, i * W + 99] = [0.8, 0.2, 0.2, 0.5]
    if island:
        sheet[20:23, 20:23] = [0.8, 0.2, 0.2, 1]
    path = os.path.join(d, 'sheet.png')
    Image.fromarray((sheet * 255 + 0.5).astype(np.uint8), 'RGBA').save(path)
    js = os.path.join(d, 'frames.json')
    with open(js, 'w') as fh:
        json.dump({'idle': {'row': 0, 'frames': 2, 'fps': 4, 'size': [W, H], 'foot_y': 230}}, fh)
    gpath = None
    if glow:
        g = np.zeros_like(sheet)
        g[50:70, 100:130] = [1, 0.6, 0.1, 0.7]
        gpath = os.path.join(d, 'glow.png')
        Image.fromarray((g * 255 + 0.5).astype(np.uint8), 'RGBA').save(gpath)
    return path, js, gpath


class PreviewTest(unittest.TestCase):
    def test_pink_edge_pixel_is_reported(self):
        with tempfile.TemporaryDirectory() as d:
            path, js, _ = make_sheet(d, pink=True)
            m = preview_sheet.run(path, js, 'idle', os.path.join(d, 'out'))
            self.assertEqual(m['pink_pixels'], 2)
            self.assertGreater(m['max_tint'], 0.5)

    def test_clean_sheet_reports_zero(self):
        with tempfile.TemporaryDirectory() as d:
            path, js, _ = make_sheet(d)
            m = preview_sheet.run(path, js, 'idle', os.path.join(d, 'out'))
            self.assertEqual(m['pink_pixels'], 0)
            self.assertEqual(m['stray_islands'], 0)
            self.assertEqual(m['heights'], [170, 170])

    def test_stray_island_is_counted(self):
        with tempfile.TemporaryDirectory() as d:
            path, js, _ = make_sheet(d, island=True)
            m = preview_sheet.run(path, js, 'idle', os.path.join(d, 'out'))
            self.assertEqual(m['stray_islands'], 1)

    def test_outputs_and_glow(self):
        with tempfile.TemporaryDirectory() as d:
            path, js, g = make_sheet(d, glow=True)
            out = os.path.join(d, 'out')
            preview_sheet.run(path, js, 'idle', out, g)
            self.assertEqual(sorted(os.listdir(out)), ['idle-contact.png', 'idle-size.png', 'idle.gif'])
            with Image.open(os.path.join(out, 'idle-contact.png')) as im:
                self.assertEqual(im.size, (2 * W * 2, 3 * H + 3 * H * 2))
            with Image.open(os.path.join(out, 'idle-size.png')) as im:
                self.assertEqual(im.size, (2 * W, H))
            with Image.open(os.path.join(out, 'idle.gif')) as im:
                self.assertEqual(im.n_frames, 2)
                self.assertEqual(im.info['duration'], 250)

    def test_glow_adds_light(self):
        body = np.zeros((4, 4, 4), np.float32)
        glow = np.zeros((4, 4, 4), np.float32)
        glow[1, 1] = [1, 0.5, 0, 0.5]
        out = preview_sheet.composite(np.full((4, 4, 3), 0.2, np.float32), body, glow)
        self.assertAlmostEqual(float(out[1, 1, 0]), 0.7, places=5)
        self.assertAlmostEqual(float(out[0, 0, 0]), 0.2, places=5)


class SizePictureTest(unittest.TestCase):
    YELLOW = (255, 255, 0)

    def lowest_figure_row(self, px, x0, x1):
        cols = px[:, x0:x1]
        mask = (np.abs(cols.astype(int) - np.array(preview_sheet.DARK)).sum(-1) > 30) & ~(cols == self.YELLOW).all(-1)
        return int(np.where(mask.any(1))[0].max())

    def hero(self, w, h, foot_y):
        cell = np.zeros((h, w, 4), np.float32)
        cell[foot_y - 99:foot_y + 1, w // 2 - 10:w // 2 + 10] = [0, 1, 0, 1]
        return cell

    def figure(self, w, h, foot_y):
        cell = np.zeros((h, w, 4), np.float32)
        cell[foot_y - 49:foot_y + 1, w // 2 - 10:w // 2 + 10] = [1, 0, 0, 1]
        return cell

    def check(self, hero_dims, fig_dims):
        hw, hh, hf = hero_dims
        fw, fh, ff = fig_dims
        head = hf - 99
        im = preview_sheet.size_image(self.figure(fw, fh, ff), ff, None, self.hero(hw, hh, hf), hf, head)
        px = np.asarray(im)
        self.assertEqual(self.lowest_figure_row(px, 0, hw), self.lowest_figure_row(px, hw, hw + fw))
        yellow = np.where((px == self.YELLOW).all(-1).all(1))[0]
        # the hero's top row (hf - 99 in its cell) lands at max(hf, ff) - 99 on the shared canvas
        self.assertEqual(list(yellow), [max(hf, ff) - 99])
        self.assertTrue((px[max(hf, ff) - 98, :hw][hw // 2] == (0, 255, 0)).all())
        return px

    def test_same_cell_size_shares_foot_line_and_head_line(self):
        px = self.check((280, 250, 230), (280, 250, 230))
        self.assertEqual(px.shape, (250, 560, 3))

    def test_different_cell_size_and_foot_y_still_aligns(self):
        px = self.check((280, 250, 230), (200, 300, 150))
        self.assertEqual(px.shape[1], 480)

    def test_hero_with_other_cell_and_foot_y(self):
        self.check((320, 220, 120), (280, 250, 230))


class BackgroundTest(unittest.TestCase):
    def test_crop_is_fully_opaque_with_real_art(self):
        bg = preview_sheet.background_rgba()
        for w in (280, 8 * 280):   # the widest contact strip wraps around the image
            ys = (preview_sheet.BG_ORIGIN[1] + np.arange(250)) % bg.shape[0]
            xs = (preview_sheet.BG_ORIGIN[0] + np.arange(w)) % bg.shape[1]
            self.assertTrue((bg[np.ix_(ys, xs)][..., 3] >= 1.0 - 1e-6).all())
        self.assertEqual(preview_sheet.background(280, 250).shape, (250, 280, 3))

    def test_background_is_loaded_once(self):
        self.assertIs(preview_sheet.background_rgba(), preview_sheet.background_rgba())


if __name__ == '__main__':
    unittest.main()
