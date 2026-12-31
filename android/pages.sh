#!/bin/bash
# Puts the pages, the voices’ small parts and the libraries together as the Android app's assets: pages.sh <assets folder>
set -euo pipefail
A=$(realpath -m "$1"); cd "$(dirname "$0")/.."; W=$A/www; N=node_modules
rm -rf "$W" "$A/voice" "$A/voices"; mkdir -p $W/pdfjs/build $W/jszip $W/res "$A/voice"
cp -r ui/. $W/; cp android/web/*.js g2p.js $W/; cp LICENSES.md LICENSE-Supertonic.txt $W/; cp res/*.json res/pinyin.txt $W/res/; cp res/voice/*.bin "$A/voice/"
cp $N/@breezystack/lamejs/dist/lamejs.js $W/; cp $N/jszip/dist/jszip.min.js $W/jszip/
cp $N/pdfjs-dist/legacy/build/pdf.min.mjs $N/pdfjs-dist/legacy/build/pdf.worker.min.mjs $W/pdfjs/build/; cp -r $N/pdfjs-dist/cmaps $N/pdfjs-dist/standard_fonts $N/pdfjs-dist/wasm $W/pdfjs/
sed -i 's|<script src="app.js">|<script src="android.js"></script><script src="app.js">|' $W/index.html
