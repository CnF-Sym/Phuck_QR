#!/bin/bash
cd "$(dirname "$0")"
./macos/make_dmg.sh
read -n 1 -s -r -p "Press any key to close."
