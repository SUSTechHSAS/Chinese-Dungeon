# Third-party notices

The Chinese Dungeon project retains its existing [GPL-3.0 license](LICENSE).
Third-party components retain their own licenses and notices.

## Node.js

The source repository uses a separately installed Node.js runtime and does not
include `runtime/node.exe`. The supplied v1536 playable archive includes a
Windows runtime whose notice and provenance are retained in
`licenses/Node-LICENSE.txt` and `licenses/Node-source.json`.

## npm dependencies

`package-lock.json` records the versions installed by `npm ci`. Socket.IO,
Socket.IO Client and parse5 are runtime dependencies. Their original package
license files are installed under their respective `node_modules` directories;
those dependencies are not vendored into the source repository. The supplied
archive's unchanged license files and metadata are retained under `licenses/npm/`
and copied to the Pages artifact.

The browser build includes Socket.IO Client and its bundled dependencies.
esbuild retains their legal comments in the generated script. The original
playable package's complete dependency notice index is preserved in
`docs/UPSTREAM_V1536_THIRD_PARTY_NOTICES.md`.

## GSAP

The browser build copies GSAP 3.12.5 from the locked local npm installation,
including its unchanged minified license header. `licenses/gsap/README.md` and
`licenses/gsap/package.json` preserve the supplied licensing statements.
GSAP is not relicensed as GPL or MIT. The original package did not supply a
standalone GSAP LICENSE file.

## Input package

`docs/upstream-v1536-manifest.json` records the input playable package and its
per-file hashes, including files excluded from this source repository. It is
historical input provenance rather than a manifest of newly built artifacts.
