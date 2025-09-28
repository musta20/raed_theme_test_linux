#!/bin/bash

# Helper script to start Chrome with debugging enabled
# This allows Puppeteer to connect to your existing Chrome session

echo "🚀 Starting Chrome with remote debugging enabled..."
echo "This will allow tests to use your existing Chrome session with all cookies and authentication."
echo ""

# Kill existing Chrome processes to start fresh
echo "🛑 Stopping any existing Chrome processes..."
pkill -f chrome 2>/dev/null || true
pkill -f Chrome 2>/dev/null || true
sleep 2

echo "Starting Chrome with debugging..."

# Try Flatpak Chrome first (since user seems to be using it)
if command -v flatpak &> /dev/null && flatpak list | grep -q Chrome; then
    echo "📱 Using Flatpak Chrome"
    flatpak run com.google.Chrome --remote-debugging-port=9222 --user-data-dir="$HOME/.config/chrome-debug" --no-first-run --disable-default-apps &

# Try system Chrome
elif command -v google-chrome &> /dev/null; then
    echo "🖥️  Using system Chrome"
    google-chrome --remote-debugging-port=9222 --user-data-dir="$HOME/.config/chrome-debug" --no-first-run --disable-default-apps &

# Try chromium
elif command -v chromium-browser &> /dev/null; then
    echo "🔵 Using Chromium"
    chromium-browser --remote-debugging-port=9222 --user-data-dir="$HOME/.config/chrome-debug" --no-first-run --disable-default-apps &

else
    echo "❌ Chrome not found. Please install Chrome or Chromium."
    exit 1
fi

# Give Chrome time to start
echo "⏳ Waiting for Chrome to start..."
sleep 5

# Check if debugging port is accessible
echo "🔍 Checking if debugging is working..."
if curl -s --connect-timeout 3 http://localhost:9222/json/version > /dev/null; then
    echo "✅ Chrome debugging is working on port 9222!"
    echo ""
    echo "🎯 Chrome is ready! Now you can:"
    echo "   1. Navigate to your Salla store and login in the Chrome window"
    echo "   2. Keep that Chrome window open"
    echo "   3. Run tests with: npm run test:e2e"
    echo "   4. Tests will use your existing Chrome session!"
    echo ""
    echo "📋 To see all tabs, visit: http://localhost:9222"
else
    echo "⚠️  Chrome debugging might not be working properly."
    echo "Try manually running:"
    echo "flatpak run com.google.Chrome --remote-debugging-port=9222"
    echo ""
    echo "Then test with: curl http://localhost:9222/json/version"
fi