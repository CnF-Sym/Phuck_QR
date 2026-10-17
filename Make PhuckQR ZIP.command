#!/bin/bash
cd "$(dirname "$0")" || exit 1
./macos/make_zip.sh
read -n 1 -s -r -p "Press any key to close."
