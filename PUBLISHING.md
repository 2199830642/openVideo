# Publishing dsh-video-workbench

This repository is ready to push: it has an initial commit on `main`, no build step, no lockfile or private paths. Pick a public name such as **dsh-video-workbench**.

## 1. Push to GitHub

1. Create an **empty** repository on GitHub (no README, no .gitignore, no license), for example `dsh-video-workbench`.
2. The initial commit is authored as `耳朵Kerber <kerber@users.noreply.github.com>` (placeholder email) and the project copyright is held by 耳朵Kerber. To use your real email (keeping the same author name) or a different maintainer identity, amend before pushing:

   ```bash
   git config user.name "耳朵Kerber"
   git config user.email "you@example.com"
   git commit --amend --reset-author --no-edit
   git tag -f -a v0.2.0 -m "dsh-video-workbench v0.2.0"
   ```

3. In this folder, add the remote and push:

   ```bash
   git remote add origin git@github.com:<your-account>/dsh-video-workbench.git
   # HTTPS alternative:
   # git remote add origin https://github.com/<your-account>/dsh-video-workbench.git
   git push -u origin main
   git push origin --tags
   ```

4. In the GitHub repository settings, add the description and topics, for example:
   - Description: `Video workbench plugin for DeepSeek Harness (DSH): download videos with yt-dlp, transcribe with Whisper, and analyze style, subtitles and keyframes.`
   - Topics: `dsh`, `dsh-plugin`, `deepseek-harness`, `video`, `yt-dlp`, `whisper`, `ffmpeg`, `bilibili`, `style-analysis`
5. Confirm that the **CI** workflow under the Actions tab passes.

After the push, DSH users can install from GitHub:

- In DSH: **Plugins → Add plugin** → paste `https://github.com/<your-account>/dsh-video-workbench`
- Or CLI: `dsh plugin --profile <profile> add github:<your-account>/dsh-video-workbench`

## 2. Optional: update package metadata

Once the repository exists, you can add these fields to `package.json` so npm and DSH show the project links:

```json
"repository": {
  "type": "git",
  "url": "git+https://github.com/<your-account>/dsh-video-workbench.git"
},
"homepage": "https://github.com/<your-account>/dsh-video-workbench#readme",
"bugs": {
  "url": "https://github.com/<your-account>/dsh-video-workbench/issues"
}
```

Commit and push that change. Replace `<your-account>` with the real GitHub account or organization.

## 3. Optional: publish to npm

The npm package name `dsh-video-workbench` was unclaimed when this repository was prepared; re-check before publishing. If someone takes it, rename `name` in `package.json` (and `name`/package references in `cordis.patch.yml`, `locale/*.json` descriptions, and the client bundle id in `client.js`).

```bash
npm whoami                      # must be logged in
npm view dsh-video-workbench    # should answer 404 before the first publish
npm run check
npm test
npm pack --dry-run              # review the published file list
npm publish --access public
```

Then bump versions with semver, update `CHANGELOG.md`, commit, tag (`vX.Y.Z`), and push tags. DSH users can install the npm release with:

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
