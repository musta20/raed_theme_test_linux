#!/bin/bash

# Start Chrome with debugging for Selenium WebDriver
# This script ensures Chrome is ready for Selenium to connect to your existing session

echo "🚀 Starting Chrome for Selenium WebDriver..."
echo "This will allow Selenium to control your existing Chrome with all sessions preserved."
echo ""

# Kill any existing Chrome processes
echo "🛑 Stopping existing Chrome processes..."
pkill -f chrome 2>/dev/null || true
pkill -f Chrome 2>/dev/null || true
sleep 3

echo "🌐 Starting Chrome with debugging enabled..."

# Try Flatpak Chrome first (most common on modern Linux)
if command -v flatpak &> /dev/null && flatpak list | grep -q Chrome; then
    echo "📱 Using Flatpak Chrome"
    echo "🔓 Login to Salla in this Chrome window - your session will be preserved for tests!"
    flatpak run com.google.Chrome --remote-debugging-port=9222 &

# Try system Chrome
elif command -v google-chrome &> /dev/null; then
    echo "🖥️  Using system Chrome"
    echo "🔓 Login to Salla in this Chrome window - your session will be preserved for tests!"
    google-chrome --remote-debugging-port=9222 &

# Try chromium
elif command -v chromium-browser &> /dev/null; then
    echo "🔵 Using Chromium"
    echo "🔓 Login to Salla in this Chrome window - your session will be preserved for tests!"
    chromium-browser --remote-debugging-port=9222 &

else
    echo "❌ Chrome not found. Please install Chrome or Chromium."
    exit 1
fi

# Give Chrome time to start
echo "⏳ Waiting for Chrome to start up..."
sleep 5

# Verify debugging is working
echo "🔍 Checking if Chrome debugging is accessible..."
if curl -s --connect-timeout 5 http://localhost:9222/json/version > /dev/null 2>&1; then
    echo ""
    echo "✅ SUCCESS! Chrome is ready for Selenium!"
    echo ""
    echo "🎯 Next steps:"
    echo "   1. Navigate to your Salla store and login in the Chrome window"
    echo "   2. Keep Chrome open"
    echo "   3. Run: pnpm run test:e2e"
    echo "   4. Selenium will use your existing Chrome session!"
    echo ""
    echo "🧪 The test will run in the same Chrome window you're using"
else
    echo ""
    echo "⚠️  Chrome debugging might not be working properly."
    echo "   But don't worry - Selenium will still work, it might just start a new instance."
    echo ""
    echo "🧪 Try running the test anyway: pnpm run test:e2e"
fi

echo ""
echo "📋 Chrome debugging info: http://localhost:9222/json"