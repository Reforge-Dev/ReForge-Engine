# Kiro log

Each person adds 2–3 bullets per day: **what I used in Kiro, what worked, what surprised me, screenshot filename.**
The Devpost "how we used Kiro" write-up is assembled from this file. Be specific (spec names, hook triggers, the exact bug PBT found).

## Mon Nov 23
- 

## Sat Nov 28 - Andrew / editor
- Task 5: implemented manifest-driven prefab and instance inspector against the editor spec using contract-shaped fixtures. Implementation and automated verification performed in Codex; no Kiro session or screenshot claimed.
- Build passed and 27 tests passed, including all parameter controls, a newly registered descriptor, isolated overrides, undo/redo and save/load. Andrew reported the UI looked fine. Released engine compatibility remains pending remote access.
- Task 6 (Codex): manifest-based validation, path-based inline field errors, rule/widget issue paths and injectable engine validator boundary. 31 tests passed; tests caught and corrected the optional collider.solid descriptor. Remote access unavailable in this session; released validator integration remains pending.
- Engine integration (Codex): retrieved v0.1.0 source from fetched tag, built a local ESM artifact, generated manifest/schema from registry and connected actual validateGame export. JSON Pointer path mapping and sample compatibility verified; 33 tests pass. Release download not byte-verified due to network restrictions.
- Task 7 (Codex): added manifest-driven WHEN/IF/THEN editing, rule/clause ordering and duplication, enabled flag confirmed in v0.1.0 schema, previews and validation. Pickup rule acceptance checked via document commands, rendered controls, serialization and actual validator; 35 tests passed. Interactive browser acceptance not performed.
- Task 8 (Codex): added variable initial-value and manifest-driven widget panels, undoable edits, list-valued table variable selection, and dangling-reference validation. Health variable, linked bar and text passed serialization and actual engine validation; 37 automated tests passed. Interactive browser checks not performed.
