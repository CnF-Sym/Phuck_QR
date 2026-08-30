#!/bin/bash
cd "$(dirname "$0")"
./macos/build_macos_app.sh
read -n 1 -s -r -p "Press any key to close."
