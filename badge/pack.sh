#!/bin/sh
# Make a stand-alone copy of the Badge Designer in badge/dist (everything it needs in one folder).
cd "$(dirname "$0")" && rm -rf dist && mkdir -p dist/lib && cp -r ../fonts cutout holders.json app.js badgecore.js dist/ && mkdir -p dist/order && cp ../order/order.js dist/order/ && echo 'window.SHOP = {};' > dist/order/config.js && cp ../lib/*.js ../src/keycore.js dist/lib/ \
 && sed -e 's#\.\./src/keycore#lib/keycore#' -e 's#\.\./lib/#lib/#' -e 's#\.\./order/#order/#' index.html > dist/index.html
