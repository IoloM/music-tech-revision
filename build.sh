#!/bin/bash
# Builds Music Tech.app with the site inside it and puts it in ~/Applications.
# The app has its own copy of the site, so run this again after changing the site or the past paper packs.
#   ./build.sh          build it and install it
#   ./build.sh --test   build a silent test copy, try it out and remove it. The installed app and its scores aren't touched.
set -euo pipefail
cd "$(dirname "$0")"
WORK="${TMPDIR:-/tmp}/music-tech-build"; mkdir -p "$WORK"
NAME="Music Tech"; DEST="$HOME/Applications/$NAME.app"; ID="local.musictech.mac"; EXTRA=(); DATA="$HOME/Library/Application Support/$NAME"
if [ "${1:-}" = "--test" ]; then DEST="$WORK/$NAME Test.app"; ID="local.musictech.test"; EXTRA=(-D TEST mac/test.swift); DATA="$WORK/data"; rm -rf "$DATA"; fi
C="$DEST/Contents"; mkdir -p "$C/MacOS" "$C/Resources/site" "$DATA/App packs"
put() { cp -c "$1" "$2.new" 2>/dev/null || cp -p "$1" "$2.new"; mv -f "$2.new" "$2"; }
swiftc -O -swift-version 5 ${EXTRA[@]+"${EXTRA[@]}"} mac/main.swift -o "$WORK/main"
put "$WORK/main" "$C/MacOS/$NAME"
if [ ! -f "$WORK/AppIcon.icns" ] || [ mac/icon.swift -nt "$WORK/AppIcon.icns" ]; then
  swiftc mac/icon.swift -o "$WORK/icon"; "$WORK/icon" "$WORK/AppIcon.iconset"; iconutil -c icns "$WORK/AppIcon.iconset" -o "$WORK/AppIcon.icns"
fi
put "$WORK/AppIcon.icns" "$C/Resources/AppIcon.icns"
rsync -a --delete --exclude .DS_Store --exclude /sw.js index.html ./*.js style.css ./*.png manifest.webmanifest vendor "$C/Resources/site/" 2>/dev/null
# The packs are copied here because macOS asks permission before an app can read the Desktop. The copies share disk space with the originals.
for f in ../music-tech-past-papers/App\ packs/*.zip; do
  [ -f "$f" ] || continue; to="$DATA/App packs/$(basename "$f")"
  if [ ! -f "$to" ] || [ "$f" -nt "$to" ] || [ "$(stat -f %z "$f")" != "$(stat -f %z "$to")" ]; then put "$f" "$to"; fi
done
cat > "$WORK/Info.plist" <<P
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
<key>CFBundleIdentifier</key><string>$ID</string>
<key>CFBundleName</key><string>$NAME</string>
<key>CFBundleExecutable</key><string>$NAME</string>
<key>CFBundleIconFile</key><string>AppIcon</string>
<key>CFBundlePackageType</key><string>APPL</string>
<key>CFBundleShortVersionString</key><string>1.0</string>
<key>CFBundleVersion</key><string>$(date +%Y%m%d.%H%M)</string>
<key>CFBundleDevelopmentRegion</key><string>en-GB</string>
<key>CFBundleLocalizations</key><array><string>en-GB</string></array>
<key>LSMinimumSystemVersion</key><string>13.0</string>
<key>LSApplicationCategoryType</key><string>public.app-category.education</string>
<key>NSHighResolutionCapable</key><true/>
</dict></plist>
P
put "$WORK/Info.plist" "$C/Info.plist"
codesign --force --sign - "$DEST" 2>/dev/null; codesign --verify --strict "$DEST"; touch "$DEST"
if [ "${1:-}" = "--test" ]; then
  ok=0; for n in 1 2; do MUSICTECH_DATA="$DATA" ROUND=$n OUT="$WORK/out" "$C/MacOS/$NAME" || ok=1; done
  rm -rf "$DATA" "$HOME/Library/WebKit/$ID" "$HOME/Library/Caches/$ID"; exit $ok
fi
echo "Installed: $DEST"
