# Releasing

Every push to `main` tests everything and publishes the Docker image as `latest`. The npm package, an image with a version number and the static site's zip come from a version tag:

1. Raise `version` in `viewer/package.json` on `main`.
2. Make a [release on GitHub](https://github.com/ArcaEge/caca/releases/new) with the tag `v` and that version, such as `v0.1.1`.

The workflow publishes `@arcaege/caca` to npm and adds `caca-site.zip` to the release. npm trusts it by the identity GitHub gives it, so there is no token.

**atlantis takes the newest version at its next build.** A change that would break it needs a new major version, and atlantis changed first.

## The first version

npm only lets a package trust a workflow once the package exists, so the first version is published by hand:

```sh
npm login
npm publish ./viewer --access public
```

Then, on the package's settings page on npm, add a trusted publisher: GitHub Actions, `ArcaEge/caca`, workflow `build.yml`, no environment.
