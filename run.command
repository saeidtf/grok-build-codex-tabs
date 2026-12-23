#!/bin/zsh
set -eu
root="${0:A:h}"
editor=/Applications/Cursor.app/Contents/Resources/app/bin/grok-build
if [[ ! -x "$editor" ]]; then
  echo 'Grok Build was not found in /Applications/Cursor.app.'
  exit 1
fi
cd "$root"
exec "$editor" editor --classic --new-window --extensionDevelopmentPath="$root" "$@"
