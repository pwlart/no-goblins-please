# Mac test: how to run the benchmark

You need the file `ngp-godot-mac.zip`. Nothing else has to be installed.
The test runs by itself and takes about 3 minutes. Please do not use the Mac while it runs, and keep it plugged in.

## Steps

1. Double-click `ngp-godot-mac.zip`. A file called `no-goblins-please-2_5d` (an app) appears next to it.
2. Double-click the app once. It opens the game itself and you can play it: arrow keys or A/D run, Z or Space jump, X or J throw a spear, C or K throw a torch (a game pad works too: stick or D-pad, A jump, X spear, B torch). Press **Esc** to quit it. (F2 switches the figure colours between the two looks; starting with `farbe=a` shows the old look.) This first start is only needed so that macOS asks about the app (next step).
3. macOS will probably refuse to open it, because it comes from outside the App Store ("cannot be opened" or "cannot verify it is free of malware"). Click **Done** (not "Move to Bin"), then:
   1. Open **System Settings** and go to **Privacy & Security**.
   2. Scroll down to the **Security** section. A line says that "no-goblins-please-2_5d" was blocked.
   3. Click **Open Anyway**, enter your password or use Touch ID, and confirm with **Open**.

   (On recent macOS versions, right-click and Open no longer works. Use the steps above.)
4. If there is no "Open Anyway" button or the app still will not open, open **Terminal** and run this (adjust the path to where the app is, for example the Downloads folder):

   ```
   xattr -cr ~/Downloads/no-goblins-please-2_5d.app
   ```

   Then double-click the app again.
5. Now start the test from **Terminal** (adjust the path as above):

   ```
   open ~/Downloads/no-goblins-please-2_5d.app --args ++ bench=1
   ```

   The test starts right away: a picture scene with a counter in the top left. First it runs in a window, then full screen, each time twice (with and without fog); at the end the hero plays a short scripted run by himself in the window. The screen may flicker when it switches. Nothing needs to be clicked.
6. When the top left shows five result lines, the test is finished. Press **Esc** (or **Cmd+Q**) to quit the app.

## What to send back

Please send the file `bench.txt`. You can find it like this:

1. In Finder, choose **Go > Go to Folder...** (Shift+Cmd+G).
2. Paste `~/Library/Application Support/Godot/app_userdata/no-goblins-please-2_5d/` and press Return.
3. Send the file `bench.txt` from that folder (it has 5 lines, each ending in `valid=1`; `valid=0` means the window lost focus or was minimized during that run, so please do not click elsewhere while it runs).

Please also tell us which Mac you used (for example "MacBook Air 15-inch M4") and whether the picture looked smooth, or where it stuttered.
