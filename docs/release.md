# Release runbook

Only GitHub Actions deploys, through [ci.yml](../.github/workflows/ci.yml). Pushing a `vX.Y.Z` tag on a commit in `main` releases it:

```sh
git switch main && git pull
git tag vX.Y.Z
git push origin vX.Y.Z
```

Pushing to `main` without a tag runs the checks and deploys nothing.

> [!IMPORTANT]
> Always use the next unused version. Never move or reuse a tag that was already pushed.

## Release order

1. The checks, tests and builds run again on the tagged commit.
2. The analyzer Worker is deployed first, then the web Worker, so the app never calls an analyzer that doesn't exist yet.
3. CI asks `/healthz` for its version and commit until both match the tag.
4. A GitHub Release is created. Its notes list the commit titles since the previous tag.

## If a release fails

- **Before the deploy step:** nothing changed in production. Fix the problem on `main` and push a new tag.
- **During the deploy or health check:** CI puts the previous versions of both Workers back. A Worker that had no previous version stays live.
- **Creating the GitHub Release:** production is already updated. Rerun that job only.

Check what is live at any time:

```sh
curl https://mediapeek.dg02002.workers.dev/healthz
```

## One-time setup

The GitHub `production` environment needs `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`.
