# Publishing and releasing dsh-video-workbench

- **GitHub repository:** <https://github.com/2199830642/openVideo> (repository name: `openVideo`)
- **npm package name:** `dsh-video-workbench`
- **Maintainer / copyright holder:** 耳朵Kerber (© 2026)
- **Current version:** 0.4.0 (`main`, tags `v0.2.0`, `v0.3.0`, and `v0.4.0`)
- **CI:** `.github/workflows/ci.yml` runs checks and tests on Ubuntu and Windows, the ffmpeg integration test on Ubuntu, and `npm pack --dry-run`.

## 1. Pushing future changes

```bash
cd dsh-video-workbench
git config user.name "耳朵Kerber"
git config user.email "<your email or GitHub noreply address>"
git push origin main
git push origin --tags
```

The existing commits are authored as `耳朵Kerber <kerber@users.noreply.github.com>` (placeholder email). Set your own identity for future commits; this repository is already connected to the `origin` remote above.

## 2. Releasing a new version

1. Bump `version` in `package.json` (semver), update `CHANGELOG.md`, and update version references in the docs.
2. Run `npm run check`, `npm test`, and `npm pack --dry-run`. With ffmpeg installed also run `RUN_TOOL_INTEGRATION=1 npm test` (Windows PowerShell: `$env:RUN_TOOL_INTEGRATION = '1'; npm test`).
3. Commit, tag, and push:

   ```bash
   git add -A
   git commit -m "chore: release vX.Y.Z"
   git tag -a vX.Y.Z -m "dsh-video-workbench vX.Y.Z"
   git push origin main
   git push origin --tags
   ```

4. Confirm the GitHub Actions CI run for the tag/branch is green.
5. Optional: regenerate the single-file release artifacts in the project's `04-开源发布/` folder (`git bundle create ... --all` and `git archive --format=zip ... HEAD`).

`package.json` already includes the `repository`, `homepage`, and `bugs` fields pointing at <https://github.com/2199830642/openVideo>.

## 3. Optional: publish to npm

The npm package name `dsh-video-workbench` was unclaimed when this repository was prepared; re-check before publishing. If someone takes it, rename `name` in `package.json` (and package references in `cordis.patch.yml`, `locale/*.json` descriptions, and the client bundle id in `client.js`).

```bash
npm whoami                      # must be logged in
npm view dsh-video-workbench    # should answer 404 before the first publish
npm run check
npm test
npm pack --dry-run              # review the published file list
npm publish --access public
```

DSH users can install an npm release with:

```bash
dsh plugin --profile <profile> add dsh-video-workbench
```

## Release checklist

- [ ] `npm run check` passes
- [ ] `npm test` passes (optionally `RUN_TOOL_INTEGRATION=1 npm test` with ffmpeg installed)
- [ ] `npm pack --dry-run` contains only runtime files, locales, docs, icon and license (no tests, examples, or local files)
- [ ] `git status` is clean
- [ ] Version bumped in `package.json` and `CHANGELOG.md`
- [ ] GitHub Actions CI is green
- [ ] If publishing to npm, check the package page and install it into a fresh DSH profile
