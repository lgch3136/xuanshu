#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
APP_NAME="玄枢本地版"
BUILD_ROOT="$ROOT_DIR/dist/mac"
APP_PATH="$BUILD_ROOT/$APP_NAME.app"
INSTALL_PATH="${1:-$HOME/Desktop/$APP_NAME.app}"
ICONSET_DIR="$BUILD_ROOT/XuanShu.iconset"
ICON_MASTER="$BUILD_ROOT/XuanShu-1024.png"
ICON_FONT="/System/Library/Fonts/Supplemental/Songti.ttc"

rm -rf "$APP_PATH" "$ICONSET_DIR" "$ICON_MASTER"
mkdir -p "$APP_PATH/Contents/MacOS" "$APP_PATH/Contents/Resources" "$ICONSET_DIR"

/usr/bin/swiftc \
  -O \
  -framework AppKit \
  "$ROOT_DIR/scripts/mac/XuanshuLocalApp.swift" \
  -o "$APP_PATH/Contents/MacOS/XuanshuLocalApp"

cp "$ROOT_DIR/scripts/mac/XuanshuLocalApp-Info.plist" "$APP_PATH/Contents/Info.plist"
printf '%s\n' "$ROOT_DIR" > "$APP_PATH/Contents/Resources/project.txt"

/usr/local/bin/magick \
  -size 1024x1024 \
  xc:none \
  -fill '#071015' \
  -draw 'roundrectangle 0,0 1023,1023 220,220' \
  -fill none \
  -stroke '#82c8dc' \
  -strokewidth 30 \
  -draw 'roundrectangle 184,168 840,856 54,54' \
  -strokewidth 20 \
  -draw 'line 312,344 712,344 line 312,512 712,512 line 312,680 712,680 line 512,248 512,776' \
  -font "$ICON_FONT" \
  -pointsize 390 \
  -gravity center \
  -fill '#d47686' \
  -stroke '#071015' \
  -strokewidth 8 \
  -annotate +0+42 '玄' \
  "$ICON_MASTER"

for size in 16 32 128 256 512; do
  /usr/local/bin/magick \
    "$ICON_MASTER" \
    -resize "${size}x${size}" \
    "$ICONSET_DIR/icon_${size}x${size}.png"
  double_size=$((size * 2))
  /usr/local/bin/magick \
    "$ICON_MASTER" \
    -resize "${double_size}x${double_size}" \
    "$ICONSET_DIR/icon_${size}x${size}@2x.png"
done

/usr/bin/iconutil -c icns "$ICONSET_DIR" -o "$APP_PATH/Contents/Resources/XuanShu.icns"
rm -rf "$ICONSET_DIR" "$ICON_MASTER"

/usr/bin/codesign --force --deep --sign - "$APP_PATH"

if [[ "$(basename "$INSTALL_PATH")" != "$APP_NAME.app" || -L "$INSTALL_PATH" ]]; then
  printf '请选择以 %s.app 结尾的安装路径。\n' "$APP_NAME" >&2
  exit 1
fi
if [[ -e "$INSTALL_PATH" && ! -f "$INSTALL_PATH/Contents/MacOS/XuanshuLocalApp" ]]; then
  printf '目标不是已有的玄枢本地版，已停止安装。\n' >&2
  exit 1
fi
/usr/bin/ditto "$APP_PATH" "$INSTALL_PATH"

printf 'Built: %s\n' "$APP_PATH"
printf 'Installed: %s\n' "$INSTALL_PATH"
