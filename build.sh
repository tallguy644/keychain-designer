#!/bin/sh
# Rebuild index.html from the source parts.
cd "$(dirname "$0")" && cat src/head.html src/keycore.js src/tail.html > index.html
