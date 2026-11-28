# Editor engine artifacts

Pinned to engine tag v0.1.0 (f7a13c441c8e2626ffb8748760144b8071760c0d).
Network access to release assets was unavailable in the editor session. The JS bundle was built locally from the fetched tag using esbuild (ES2022, ESM, minified); the manifest and schema were generated from that bundle's exported registry and schema, and CSS was copied from the same tag. These are not byte-for-byte verified GitHub release downloads. Replace all four together when updating the engine. The declaration file describes the subset consumed by the editor.
