# Handing over a playtest

The browser prototype already reached 1.0.0. The first community handover is 1.0.1-rc.1. The public compatibility contract covers the documented game inputs, level data and replay format. Use a patch for compatible fixes, a minor version for compatible additions and a major version for breaking changes. Increment the RC number for each candidate for the same target. Keep published tags fixed. [Semantic Versioning](https://semver.org/)

## Cut a candidate

1. Start a release branch from the integrated baseline. Check the prototype, site and contributor changes are included. Keep `main` available while the candidate is tested.
2. Set the version with `npm version VERSION --no-git-tag-version` in `prototypes/first-level/`. Commit its package and lockfile together with the changelog. The title screen and handover page take the version from the package.
3. Use Node 22 and `npm ci` in the prototype directory. Run the [candidate checks](playtest-plan.md), then run `python3 tools/package_playtest.py` from the repository root. Unzip the result into an empty directory and launch the landing page. Record any outstanding platform or player checks.
4. Fast-forward the reviewed candidate into `main` and create an annotated `vVERSION` tag at that exact commit. Push the branch and tag together with `git push --atomic origin main vVERSION`, substituting the tag name. If the remote has moved, fetch and review the new commits before integrating.

The tag pipeline runs the three-platform build and browser checks before attaching the ZIP and its SHA-256 checksum to a GitHub pre-release. If a check fails, inspect the run. Changes to the tagged contents need a new candidate. Promote a final version after the outstanding hardware and player checks have been reviewed.

## Serve the same build on pwl.art

The ZIP under `build/releases/vVERSION/` contains one top-level directory, `no-goblins-please/`. Verify the adjacent checksum, extract to a staging directory and preview `index.html`. The package contains the landing page, the offline game, three screenshots, licence and asset credits.

Use the site's existing transfer method to publish that directory under the document root at `/no-goblins-please/`. Keep a copy of the previous directory for rollback and preserve neighbouring site assets. On the public URL, check Play, offline download, all three images and the issue link. No server-side runtime is required.
