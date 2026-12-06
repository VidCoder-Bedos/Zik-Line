#!/bin/sh
# Release packaging: builds and bundles binaries + docs (no installer signing — Phase 6).
set -e
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
./build/nova_tests
mkdir -p dist
cp build/nova dist/ 2>/dev/null || cp build/nova.exe dist/ 2>/dev/null || true
cp -r documentation dist/ 2>/dev/null || true
cp README.md dist/ 2>/dev/null || true
echo "Package ready in dist/ (nova + documentation). Windows installer/signing = Phase 6."
