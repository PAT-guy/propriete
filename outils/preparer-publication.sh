#!/bin/bash
# Copie dans publication/ les seuls fichiers utiles au site : ni tests, ni schéma de la base, ni notes.
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p publication
cp -r *.html sw.js manifest.webmanifest _headers _redirects css js img pages bibliotheques publication/
