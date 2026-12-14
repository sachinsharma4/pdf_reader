# FolioVault Reader

Mobile-first, offline-capable PDF reader in plain HTML, CSS and JavaScript.

## Run (self hosted)
    python3 -m http.server 8000
Open http://localhost:8000. Opening index.html directly from disk will not enable offline mode.

## Run 

open https://sachinsharma4.github.io/pdf_reader
## Scripts
The files in js/ are classic scripts sharing one global scope, so keep the order in index.html.
After editing any file, bump CACHE in sw.js.
