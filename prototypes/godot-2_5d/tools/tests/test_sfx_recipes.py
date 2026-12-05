import json, os, re, shutil, subprocess, unittest

PROJECT = os.path.join(os.path.dirname(__file__), '..', '..')
SRC = os.path.join(PROJECT, 'audio', 'sfx-src')
OGG = os.path.join(PROJECT, 'audio', 'sfx')
SFX_GD = os.path.join(PROJECT, 'scripts', 'play', 'sfx.gd')
ALLOWED_WAVES = {'sine', 'saw', 'triangle', 'noise'}   # no square: that is the 8-bit sound the game avoids


def names():
    text = open(SFX_GD, encoding='utf-8').read()
    body = re.search(r'const NAMES\s*:=\s*\[(.*?)\]', text, re.S).group(1)
    return re.findall(r'"([a-z0-9_]+)"', body)


def recipe(name):
    with open(os.path.join(SRC, name + '.json'), encoding='utf-8') as f:
        return json.load(f)


class SfxRecipesTest(unittest.TestCase):
    def test_names_are_the_twenty_three_sounds(self):
        n = names()
        self.assertEqual(len(n), 23)
        self.assertEqual(len(set(n)), 23, 'names are unique')

    def test_every_name_has_recipe(self):
        for n in names():
            self.assertTrue(os.path.isfile(os.path.join(SRC, n + '.json')), n)

    def test_no_recipe_without_a_name(self):
        files = {f[:-5] for f in os.listdir(SRC) if f.endswith('.json')}
        self.assertEqual(files, set(names()))

    def test_recipes_parse(self):
        for n in names():
            r = recipe(n)
            self.assertEqual(r['kind'], 'rack', n)
            self.assertTrue(r['nodes'], n)
            self.assertTrue(r['mixer']['inputs'], n)
            self.assertGreater(r['durationMs'], 0, n)
            ids = {x['id'] for x in r['nodes']}
            for m in r['mixer']['inputs']:
                self.assertIn(m['id'], ids, n)
            for c in r['commands']:
                self.assertIn(c['nodeId'], ids, n)

    def test_no_square_waves(self):
        for n in names():
            text = open(os.path.join(SRC, n + '.json'), encoding='utf-8').read()
            self.assertNotIn('"square"', text, n)
            for node in recipe(n)['nodes']:
                w = node.get('params', {}).get('wave')
                if w is not None:
                    self.assertIn(w, ALLOWED_WAVES, n)

    def test_loops_are_long_enough_to_not_pulse(self):
        for n in ('torch_crackle', 'rain'):
            self.assertGreaterEqual(recipe(n)['durationMs'], 2000, n)

    def test_every_name_has_ogg_below_minus_one_dbfs(self):
        ffmpeg = shutil.which('ffmpeg')
        self.assertIsNotNone(ffmpeg, 'ffmpeg is needed to measure the peaks')
        for n in names():
            p = os.path.join(OGG, n + '.ogg')
            self.assertTrue(os.path.isfile(p), n)
            out = subprocess.run([ffmpeg, '-hide_banner', '-nostats', '-i', p, '-af', 'astats=metadata=0:measure_perchannel=none',
                                  '-f', 'null', '-'], capture_output=True, text=True).stderr
            peak = float(re.search(r'Peak level dB:\s*(-?[\d.]+)', out).group(1))
            self.assertLessEqual(peak, -1.0, '%s peaks at %s dBFS' % (n, peak))


if __name__ == '__main__':
    unittest.main()
