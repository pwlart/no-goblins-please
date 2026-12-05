import os, plistlib, sys, tempfile, unittest, zipfile

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
import check_mac_zip


def make_zip(entries):
    d = tempfile.mkdtemp()
    p = os.path.join(d, 'x.zip')
    with zipfile.ZipFile(p, 'w') as z:
        for name, data in entries.items():
            z.writestr(name, data)
    return p


PLIST = plistlib.dumps({'CFBundleExecutable': 'Game'})


class CheckMacZipTest(unittest.TestCase):
    def test_good_with_pck_in_resources(self):
        p = make_zip({'G.app/Contents/Info.plist': PLIST, 'G.app/Contents/MacOS/Game': b'bin',
                      'G.app/Contents/Resources/Game.pck': b'data'})
        self.assertEqual(check_mac_zip.check(p), [])

    def test_good_with_embedded_pck(self):
        p = make_zip({'G.app/Contents/Info.plist': PLIST, 'G.app/Contents/MacOS/Game': b'binary' + b'GDPC'})
        self.assertEqual(check_mac_zip.check(p), [])

    def test_no_app(self):
        self.assertTrue(check_mac_zip.check(make_zip({'readme.txt': b'x'})))

    def test_two_apps(self):
        p = make_zip({'A.app/Contents/MacOS/a': b'x', 'B.app/Contents/MacOS/b': b'x'})
        self.assertTrue(check_mac_zip.check(p))

    def test_missing_program(self):
        p = make_zip({'G.app/Contents/Info.plist': PLIST, 'G.app/Contents/Resources/Game.pck': b'd'})
        self.assertTrue(check_mac_zip.check(p))

    def test_missing_pck(self):
        p = make_zip({'G.app/Contents/Info.plist': PLIST, 'G.app/Contents/MacOS/Game': b'binary'})
        self.assertTrue(check_mac_zip.check(p))

    def test_bare_pck_without_app(self):
        self.assertTrue(check_mac_zip.check(make_zip({'Game.pck': b'd', 'Game': b'x'})))

    def test_not_a_zip(self):
        d = tempfile.mkdtemp()
        p = os.path.join(d, 'x.zip')
        open(p, 'wb').write(b'nope')
        self.assertTrue(check_mac_zip.check(p))

    def test_exit_code(self):
        p = make_zip({'readme.txt': b'x'})
        self.assertEqual(check_mac_zip.main(['c', p]), 1)


if __name__ == '__main__':
    unittest.main()
