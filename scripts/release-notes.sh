#!/usr/bin/env bash
# Gibt den Text für ein Release aus: erst Englisch, dann Deutsch, beides aus den Changelogs.
# Aufruf: scripts/release-notes.sh <Version>
set -euo pipefail
cd "$(dirname "$0")/.."
version=${1:?Version fehlt}

section() {
    awk -v heading="## $version " '
        /^## / { inside = index($0, heading) == 1; next }
        inside
    ' "$1"
}

english=$(section CHANGELOG.md)
german=$(section CHANGELOG.de.md)
if [[ -z "$english" || -z "$german" ]]; then
    echo "Version $version fehlt in einem der Changelogs." >&2
    exit 1
fi
printf '%s\n\n---\n\n## Deutsch\n\n%s\n' "$english" "$german"
