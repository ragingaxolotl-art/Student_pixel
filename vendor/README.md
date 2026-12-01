Normal Piskel is built offline from `piskel-original.zip`, an unchanged source
snapshot of https://github.com/piskelapp/piskel at commit
`e394f4fd3b382a0412aab078d1b88b2899d3b8ea` (Apache 2.0).

The archive contains upstream `src/`, `package.json`, and `LICENSE`; it contains
no user artwork or dependencies. SHA256:
`12190bcc16f107daf6eb877eabdb524626bcc9206934c520b2b0eb03995c93b7`.

`scripts/build-normal.cjs` verifies the archive and compiles it with the existing
build plugins. It adds our shared GIF/project naming dialog, isolates browser
saves/backups/preferences, and routes standalone access through the editor tabs.
Classic layout and tools remain upstream Piskel. The build overlays the shared
project model, lossless serializers, group/effect compositor and protection for
hidden/locked/group layers, so switching views cannot strip enhanced project data.
