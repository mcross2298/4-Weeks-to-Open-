#!/usr/bin/env python3
"""
build-sw.py — regenerate the service worker precache list and cache version.

The committed sw.js stays valid at all times; this script rewrites two things
in place:
  1. The URL list between the /* AUTOGEN:URLS START */ and
     /* AUTOGEN:URLS END */ markers — built by globbing the repo for real,
     deployable files (no more hand-maintained list, no dead entries).
  2. The CACHE_NAME version.

App-shell / lazy split (L2 Sub-Phase B, finding M6): the `install` event only
needs to precache the app shell — shared JS/CSS/manifest/icons plus the two
entry pages (`index.html`, `dashboard.html`) — not every one of the ~140
program/day/tool pages a user may never open. Everything else still becomes
offline-available the instant it's opened once, because sw.js's fetch handler
is network-first-with-cache-fallback for every request regardless of whether
it was precached. Trimming the AUTOGEN list therefore only shrinks the
first-install payload; it does not remove any page's offline support once
visited. Do not "fix" this back to listing every HTML page.

Usage:
  python3 tools/build-sw.py --bump                 # local: v76 -> v77
  python3 tools/build-sw.py --version ci-123       # CI: deterministic per run
  python3 tools/build-sw.py --check                # CI guard: fail if stale
"""

import argparse
import re
import sys
from datetime import datetime, timezone
from pathlib import Path

# Defaults target this repo; tools/build-market.py re-runs the generator on
# the extracted market tree with --root/--base pointing at its own deployment.
ROOT = Path(__file__).resolve().parent.parent
SW = ROOT / "sw.js"
BASE = "https://mcross2298.github.io/4-Weeks-to-Open-/"

START = "/* AUTOGEN:URLS START */"
END = "/* AUTOGEN:URLS END */"

# Deployable file types. Everything else (python scripts, markdown, sql,
# templates) never reaches users' caches.
INCLUDE_EXT = {".html", ".js", ".css"}
INCLUDE_FILES = {"manifest.json",
                 "program-overrides.json", "icon.svg",
                 "icon-192.png", "icon-512.png",
                 "icon-192-maskable.png", "icon-512-maskable.png",
                 "apple-touch-icon.png"}

# Scratch/concept pages — exist in the repo but should not be shipped to
# every device. (The superseded exercisedata-phase8*.json datasets and other
# orphans were deleted outright rather than deny-listed.)
DENY_FILES = set()
# Suffix deny-list — design comps (`*.dc.html`, the Dashboard/Programs/Program
# Landing/Conditioning Redesign mockups) live in the repo for reference but must
# never ship in the precache to every device (L1 Phase C / U6).
DENY_SUFFIXES = (".dc.html",)
DENY_DIRS = {"tools", "supabase", "templates", ".github", ".git"}

# App-shell HTML entry points — precached eagerly at install alongside every
# shared JS/CSS/manifest/icon asset. Every other .html page is "lazy": not
# precached, but cached on first visit by the fetch handler's normal
# network-first-with-cache-fallback strategy (see module docstring).
#
# Flagship readiness R3 / D-18: History, the workout detail page, Stats, the
# exercise library and both builders are app screens, not program content —
# reached from the bottom nav, never from a program landing, so the program
# prefetch (which blocklists them on purpose) never fetched them and they
# answered "You are offline" in the gym unless opened online first. Six small
# HTML files; every script and stylesheet they load is already precached.
#
# workout-settings.html (2026-10-25) joins them for the same reason, and one
# more: it is linked from the rest row MID-SESSION, which is exactly when the
# gym has no signal. One small file; mc-sheet.js and base.css are precached.
EAGER_HTML = {"index.html", "dashboard.html",
              "workout-logs.html", "workout-detail.html", "stats.html",
              "exercise-library.html", "build-workout.html", "build-program.html",
              "workout-settings.html"}

# The M6 eager/lazy split above only ever applied to .html — every top-level
# .css/.js file was swept into the eager precache unconditionally, with no
# equivalent "only some pages need this" escape hatch (Volume II Phase 4 /
# Initiative 09 finding). conditioning-elite.css is a real ~120 KB asset
# used by exactly the 9 conditioning workout pages (each links it directly;
# nothing else references it), so every OTHER install was force-downloading
# it at install time for a page it would very possibly never open. Same fix
# as EAGER_HTML, just for a non-HTML asset: still a real deployed file
# (fetched and cached on first visit like any lazy page), just not shipped
# to every device on day one.
# supabase-vendor.js (F-I2, VOC/VOA Kaizen audit) is a real ~213 KB vendored
# third-party file, same reasoning: only pages that touch auth/sync load it
# (mc-supabase.js injects it on demand), so it doesn't belong in the eager
# install payload every device pays on first launch either.
LAZY_ASSETS = {"conditioning-elite.css", "supabase-vendor.js"}


def collect_urls(root, base):
    # RELATIVE URLs ('./x') resolve against the SW's own location, so the same
    # sw.js works at any GitHub Pages project subpath (root-absolute '/x' 404s
    # on project pages, and absolute URLs broke when the repo/URL changed).
    urls = ["./"]  # the root scope itself
    for p in sorted(root.iterdir()):
        if p.is_dir():
            continue
        if p.name in DENY_FILES or p.name.endswith(DENY_SUFFIXES):
            continue
        if p.suffix == ".html" and p.name not in EAGER_HTML:
            continue  # lazy page — not precached at install (M6)
        if p.name in LAZY_ASSETS:
            continue  # lazy asset — same idea as M6, for a non-HTML file
        if p.suffix in INCLUDE_EXT or p.name in INCLUDE_FILES:
            urls.append("./" + p.name)
    return urls


def render_block(urls):
    lines = [f"    {START}"]
    lines += [f"    '{u}'," for u in urls[:-1]]
    lines.append(f"    '{urls[-1]}'")
    lines.append(f"    {END}")
    return "\n".join(lines)


def main():
    ap = argparse.ArgumentParser()
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--bump", action="store_true",
                   help="increment the numeric cache version (local use)")
    g.add_argument("--version", help="set an explicit cache version suffix")
    g.add_argument("--check", action="store_true",
                   help="exit 1 if the URL list is out of date (CI guard)")
    ap.add_argument("--root", help="tree to scan + sw.js to rewrite (default: this repo)")
    ap.add_argument("--base", help="absolute deploy URL prefix (default: this repo's Pages URL)")
    args = ap.parse_args()

    root = Path(args.root).resolve() if args.root else ROOT
    base = args.base if args.base else BASE
    if not base.endswith("/"):
        base += "/"
    sw = root / "sw.js"
    src = sw.read_text()

    if START not in src or END not in src:
        sys.exit("sw.js is missing the AUTOGEN:URLS markers")

    urls = collect_urls(root, base)
    block = render_block(urls)
    pre, rest = src.split(START, 1)
    _, post = rest.split(END, 1)
    new_src = pre + block.strip() + post

    # sw.js holds no deploy URL of its own any more: precache URLs are
    # relative and the fetch handler compares against self.location.origin
    # (fleet audit B-PLAT-003), so the same file is right on any host.

    name_re = re.compile(r"const CACHE_NAME = 'mc-training-([^']+)';")
    m = name_re.search(new_src)
    if not m:
        sys.exit("sw.js: CACHE_NAME pattern not found")

    if args.check:
        if new_src != src:
            sys.exit("sw.js precache list is stale — run "
                     "`python3 tools/build-sw.py --bump` and commit")
        print(f"sw.js up to date ({len(urls)} URLs, cache {m.group(1)})")
        return

    if args.bump:
        cur = m.group(1)
        n = re.fullmatch(r"v(\d+)", cur)
        if not n:
            sys.exit(f"--bump needs a numeric version, found '{cur}'")
        version = f"v{int(n.group(1)) + 1}"
    else:
        version = args.version

    new_src = name_re.sub(f"const CACHE_NAME = 'mc-training-{version}';",
                          new_src, count=1)
    sw.write_text(new_src)
    print(f"sw.js written: cache mc-training-{version}, {len(urls)} URLs")

    # The version an athlete sees (mc-release.js) is the one sw.js caches under.
    # Only a deploy (--version) stamps it; the committed copy stays 'dev'.
    rel = root / "mc-release.js"
    if args.version and rel.exists():
        at = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        out, hits = re.subn(r"'mc-build=[^']*'", f"'mc-build={version}={at}'", rel.read_text())
        if hits != 1:
            sys.exit(f"mc-release.js: expected one mc-build stamp, found {hits}")
        rel.write_text(out)
        print(f"mc-release.js stamped: {version} at {at}")


if __name__ == "__main__":
    main()
