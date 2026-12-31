# Nelson Family Ledger

A dependency-free, browser-local genealogy viewer developed for the Nelson Genealogy Method. Inspired by the [McIlwain–Fishman Ledger](https://cydeweys.github.io/mcilwain-fishman-ledger/), with an independent implementation and design.

## Run locally

From this directory, run `python3 -m http.server 8000`. Open http://localhost:8000 and choose your own GEDCOM. Or select **Try sample data** to view invented records. No credentials, packages or server-side data storage are required.

The overview computes statistics only from the locally imported file. Before importing, the overview contains no real family statistics. The GEDCOM is parsed in memory and never transmitted or persisted. The viewer includes a deduplicated pedigree graph with clickable parent names on each card and child-to-parent arrows and interactive parent tracing and a Candidate Frontier overlay, radial ancestor fan (which repeats shared ancestor positions), household graph, kinship paths, searchable ancestral endpoints, screen-fit, readable zoom, and touch pinch-to-zoom, an expanded chart view, source catalog, citation-signal review and local SVG/JSON export. The exported files may contain private information.

## Data boundary

- The repository and its Git history must contain only tool code, synthetic fixtures, and documentation. Never add private GEDCOMs, dossiers, source scans, private notes or access links.
- The app does not upload documents, use analytics, or save imported records. Its Content Security Policy disables network connections from the page. Browsers or hosting services can still operate their own normal infrastructure; the app is not a formal privacy certification.
- GitHub Pages is intended to serve only this viewer and synthetic examples; it may be public even when the repository is private. Never publish actual family records or archive statistics. This module is not a public genealogy export.
- Do not replace the owner-approved release with an imported file. The permanent archive index and journal govern the current private working checkpoint.
- No public family-data export is implemented. The dossier and chart are private local exports.

## Tests

`node --check parser.js`, `node --check app.js`, `node test-parser.js`.

The parser handles UTF-8 text or BOM-marked UTF-16 encodings and standard lineage-linked individual, family, source and note records. Validate the master with the separate archive validator. This viewer's citation signals use structured source pointers anywhere in an individual or family record; no signal is proof of parentage, and family roles may represent non-biological relationships. Genealogical hypotheses and qualification notes are preserved, not automatically graded.

Previously tested locally against a private working checkpoint without embedding it. The fictional sample was viewed in a browser; full browser tests on all private tree records and mobile devices have not been performed.
