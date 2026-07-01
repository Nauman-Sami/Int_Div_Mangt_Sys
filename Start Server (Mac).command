#!/bin/bash
# Double-click this file to start the Intelligence Division MMS server on macOS.
# Keep the window that opens OPEN while you use the portal. Close it (or press
# Ctrl+C) to stop the server.

cd "$(dirname "$0")"

echo "──────────────────────────────────────────────"
echo "  Starting Intelligence Division MMS server..."
echo "  When you see the address below, open it in your browser."
echo "  Keep THIS window open while using the portal."
echo "──────────────────────────────────────────────"
echo ""

npm start
