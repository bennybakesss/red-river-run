# Contributing to Red River Run

Keep changes focused on the Lockport to Selkirk Park corridor. To discuss a bigger change, open an issue with the location or feature you want to improve.

## Send a change

1. Fork the repository, clone your fork and create a branch with `git switch -c improve-riverbank`.
2. Edit the relevant files in `src/` or `assets/`. The build assembles the modules in a fixed order and embeds the local assets. Preserve offline play.
3. Run `npm run build` and `npm test`. Include the rebuilt HTML with your source changes.
4. Open the downloaded game locally. Check the area in rider and chase views. For visual changes, include matching before and after screenshots, the camera and the weather setting.
5. Push your branch to your fork and open a pull request against `bennybakesss/red-river-run:main`. Describe what changed, how you tested it and anything you could not verify.

## Optional control tests

Run `npm install --ignore-scripts --no-package-lock` once to install the jsdom development dependency. Then run `npm run test:controls`. The suite uses simulated desktop and phone layouts with a mock graphics context. Test rendering in a WebGL 2 browser separately.

## Map corrections

Give the nearest mapped location and the viewing direction. River left and right are relative to facing downstream. Link the supporting map or dated photo, or include a video timestamp. Flag seasonal observations and estimates. Only upload media you are entitled to share.

The location baseline in `tests/locations.json` protects the route from accidental movement. Update affected entries alongside intentional survey corrections and explain the evidence in the pull request. Bridge shading in `assets/bridge.json` depends on the vertex order of each bridge.

Keep personal files, credentials, local paths and deployment configuration out of commits. Please submit original code under GPL-3.0-only and identify any separate data or asset licences.
