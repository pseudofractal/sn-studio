#!/bin/sh
# Add SN Studio to the application menu for the current user, and let it open .note files.
#
#   ./install-desktop-entry.sh [path to sn-studio or the AppImage]
#   ./install-desktop-entry.sh --uninstall
#
# Without a path, the sn-studio next to this script is used (the .tar.gz build). Files go to
# ~/.local/share; nothing outside your home folder is changed.
set -eu

APP_ID=io.github.pseudofractal.SNStudio
MIME_TYPE=application/x-starnote-notebook
DATA_HOME=${XDG_DATA_HOME:-"$HOME/.local/share"}
HERE=$(cd "$(dirname "$0")" && pwd)
DESKTOP_FILE="$DATA_HOME/applications/$APP_ID.desktop"
MIME_FILE="$DATA_HOME/mime/packages/$APP_ID.xml"
ICON_FILE="$DATA_HOME/icons/hicolor/512x512/apps/$APP_ID.png"

refresh() {
  command -v update-mime-database >/dev/null && update-mime-database "$DATA_HOME/mime" || true
  command -v update-desktop-database >/dev/null && update-desktop-database "$DATA_HOME/applications" || true
  command -v gtk-update-icon-cache >/dev/null && gtk-update-icon-cache -q -t "$DATA_HOME/icons/hicolor" || true
}

if [ "${1:-}" = "--uninstall" ]; then
  rm -f "$DESKTOP_FILE" "$MIME_FILE" "$ICON_FILE"
  refresh
  echo "Removed SN Studio's menu entry."
  exit 0
fi

EXECUTABLE=$(realpath "${1:-"$HERE/sn-studio"}")
if [ ! -x "$EXECUTABLE" ]; then
  echo "Not an executable: $EXECUTABLE" >&2
  exit 1
fi

mkdir -p "$(dirname "$DESKTOP_FILE")" "$(dirname "$MIME_FILE")" "$(dirname "$ICON_FILE")"
# The .tar.gz build has its icon beside the script; an AppImage carries it inside.
if [ -f "$HERE/sn-studio.png" ]; then
  cp "$HERE/sn-studio.png" "$ICON_FILE"
else
  case "$EXECUTABLE" in
    *.AppImage | *.appimage)
      WORK=$(mktemp -d)
      BUNDLED_ICON=usr/share/icons/hicolor/512x512/apps/sn-studio.png
      (cd "$WORK" && "$EXECUTABLE" --appimage-extract "$BUNDLED_ICON" >/dev/null 2>&1) || true
      if [ -f "$WORK/squashfs-root/$BUNDLED_ICON" ]; then
        cp "$WORK/squashfs-root/$BUNDLED_ICON" "$ICON_FILE"
      fi
      rm -rf "$WORK"
      ;;
  esac
fi

cat > "$MIME_FILE" <<XML
<?xml version="1.0" encoding="UTF-8"?>
<mime-info xmlns="http://www.freedesktop.org/standards/shared-mime-info">
  <mime-type type="$MIME_TYPE">
    <comment>StarNote notebook</comment>
    <sub-class-of type="application/zip"/>
    <glob pattern="*.note"/>
    <icon name="$APP_ID"/>
  </mime-type>
</mime-info>
XML

cat > "$DESKTOP_FILE" <<DESKTOP
[Desktop Entry]
Type=Application
Name=SN Studio
GenericName=Notebook studio
Comment=Recolour, print and export StarNote notebooks (unofficial)
Exec="$EXECUTABLE" %F
Icon=$APP_ID
Terminal=false
Categories=Office;Viewer;
Keywords=StarNote;note;notebook;handwriting;PDF;
MimeType=$MIME_TYPE;
StartupWMClass=$APP_ID
DESKTOP

refresh
echo "SN Studio is in your application menu and can open .note files."
