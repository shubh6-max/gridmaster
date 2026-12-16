# Releasing gridmaster-react

GridMaster uses the `gridmaster-react` workspace in `packages/gridmaster-react`. The repository root is private and is not the package to publish. Releases should identify the exact pushed commit and package artifact.

## Prepare a candidate

1. Review the change list, public API compatibility, security advisories and any migration instructions. Choose a new version that has not been published; never reuse an npm version for different contents.
2. Update the package version and lockfile consistently, and prepare release notes describing changes and compatibility. The maintainer reviews, commits and pushes these changes.
3. On the intended pushed commit, run `npm ci`, `npm run verify`, `npm audit`, and `npm pack --dry-run -w gridmaster-react`. Resolve failures or document the reason a release cannot proceed. Confirm the matching GitHub Actions checks passed.
4. Pack the candidate and install that tarball in clean consumer fixtures. Check ESM, CommonJS, TypeScript declarations, the `gridmaster-react/styles.css` export, SSR and supported React versions. Record what was actually checked; browser checks are separate.
5. Confirm the target npm package, proposed version and dist-tag, repository URL, commit and changelog. Coordinate publication with the maintainer before triggering it.

## Publish and verify

Trusted publishing from a GitHub-hosted workflow is the proposed mechanism; it is not yet configured in this repository. Configure the npm trusted publisher to match the exact repository and workflow, use a supported npm/Node version, and grant `id-token: write` only to the publishing job. Follow the [npm trusted publishing documentation](https://docs.npmjs.com/trusted-publishers/) for current requirements. Do not store a long-lived npm publish token in the repository.

Publish only the reviewed version and artifact from the intended pushed commit. After publication, verify the npm version, dist-tag, package contents and provenance where available. Prepare the corresponding GitHub release and notes for the same commit/version. If one operation succeeds and another fails, inspect the public registry and GitHub before retrying: a published npm version cannot be overwritten.

Demo deployment is a separate process and must not be confused with publishing the npm package. Until a Pages workflow is configured and verified, the repository's existing demo link should not be assumed to reflect the current checkout.
