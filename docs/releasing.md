# Handing over a playtest

The browser prototype already reached 1.0.0. The first community handover is 1.0.1-rc.1. The public compatibility contract covers the documented game inputs, level data and replay format. Use a patch for compatible fixes, a minor version for compatible additions and a major version for breaking changes. Increment the RC number for each candidate for the same target. Keep published tags fixed. [Semantic Versioning](https://semver.org/)

## Cut a candidate

1. Start a release branch from the integrated baseline. Check the prototype, site and contributor changes are included. Keep `main` available while the candidate is tested.
2. Set the version with `npm version VERSION --no-git-tag-version` in `prototypes/first-level/`. Commit its package and lockfile together with the changelog. The title screen and handover page take the version from the package.
3. Use Node 22 and `npm ci` in the prototype directory. Run the [candidate checks](playtest-plan.md), then run `python3 tools/package_playtest.py` from the repository root. Unzip the result into an empty directory and launch the landing page. Record any outstanding platform or player checks.
4. Fast-forward the reviewed candidate into `main` and create an annotated `vVERSION` tag at that exact commit. Push the branch and tag together with `git push --atomic origin main vVERSION`, substituting the tag name. If the remote has moved, fetch and review the new commits before integrating.

The tag pipeline runs Linux and Windows builds and the Linux browser checks before attaching the ZIP and its SHA-256 checksum to a GitHub pre-release. Record macOS results locally or request the hosted macOS build with **Run workflow**. An unavailable macOS runner no longer holds the download in a queue. If a check fails, inspect the run. Changes to the tagged contents need a new candidate. Promote a final version after the outstanding hardware and player checks have been reviewed.

## Play a build when GitHub Pages is unavailable

The Ubuntu build in the [Pages workflow](https://github.com/pwlart/no-goblins-please/actions/workflows/pages.yml) saves `no-goblins-please-offline` for the first level and `kopflos-offline` for Kopflos before deployment. The [Vesper workflow](../.github/workflows/vesper-lines.yml) supplies the full crossing and its builder in `the-vesper-crossing`. Sign in to GitHub, open the run for the commit you want, download that artifact, extract the ZIP and open the HTML file in a desktop browser with WebGL2. For a permanent local copy, keep that HTML file.

If the build passes and deployment reports `404`, a repository administrator can select **GitHub Actions** in [Pages settings](https://github.com/pwlart/no-goblins-please/settings/pages), then rerun the latest deployment from `main`. Publishing to pwl.art follows the separate procedure below.

## Preview on MAMP PRO and publish to pwl.art

Run `python3 tools/package_playtest.py --pwl-site` from the repository root. The resulting `-pwl.zip` contains one directory, `no-goblins-please/`, with the same three browser games, five gameplay screenshots and tester instructions as the standalone ZIP. The first level stays at `play/index.html`. Kopflos uses `kopflos/index.html` and the full Vesper Crossing, including the level builder, uses `vesper/index.html`. Each game also works as a single downloaded file. Its landing page loads the parent site's stylesheet, fonts and logo from `/assets/`. Verify the adjacent SHA-256 checksum before upload.

For a playtest before tagging, commit and push the candidate, then add `--preview` when packaging. The page links to that exact revision. Build from a full checkout to include its latest 15 commits. Edit the highlights in the root [changelog](../CHANGELOG.md) to update both landing pages.

1. In MAMP PRO, select `www.pwl.test` and open its document root. Extract the PWL ZIP there so the entry point is `no-goblins-please/index.html`. Start the host and visit [the local playtest](http://www.pwl.test:8888/no-goblins-please/).
2. Compare the wordmark, headings and primary button with the [local English home page](http://www.pwl.test:8888/en/). Try all three Play links and open each downloaded HTML offline. In Kopflos, press Enter and throw with X. From the Vesper builder link, choose Bell tower and turn God mode off. Check the five screenshots and the feedback link. At a narrow width, check the controls table and keyboard navigation.
3. Back up the existing production subdirectory. Scope the site's transfer account to `/httpdocs/no-goblins-please` in Plesk. Using FTPS, copy the **contents** of the extracted directory into that account's root. Preserve any unrelated files. Upload the three game directories and images first, then the landing page.
4. Repeat the checks at [the public playtest](https://www.pwl.art/no-goblins-please/). Open `no-goblins-please-cover-v1.jpg` from the same directory, then paste the public playtest URL into a message draft and check the title and artwork. Give replacement covers a new filename so messengers can refresh the image. Check that the newest commit at the foot of the page matches the revision you packaged. If the bare directory URL opens an older page, check the host's default index file. To roll back, restore the previous files from the backup.
