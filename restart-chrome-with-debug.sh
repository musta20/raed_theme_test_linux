#!/bin/bash

# Smart Chrome restart that preserves your session and enables debugging
# This solves the core issue: Chrome running without debugging enabled

echo "🔧 Smart Chrome Restart with Debugging"
echo "This will restart your Chrome with debugging enabled while preserving your session!"
echo ""

# Check if Chrome is running
if pgrep -f chrome > /dev/null; then
    echo "📱 Chrome is currently running"
    echo "🔍 Checking current Chrome session..."

    # Check if user wants to proceed
    echo ""
    echo "⚠️  This will:"
    echo "   • Close your current Chrome windows"
    echo "   • Restart Chrome with debugging enabled"
    echo "   • Restore all your tabs and login sessions"
    echo ""
    read -p "Continue? (y/N): " -n 1 -r
    echo ""

    if [[ ! $REPLY =~ ^[Yy]$ ]]; then
        echo "❌ Cancelled by user"
        exit 0
    fi

    echo "🛑 Closing current Chrome..."

    # Gracefully close Chrome (this preserves session)
    pkill -TERM -f chrome 2>/dev/null
    pkill -TERM -f Chrome 2>/dev/null

    # Wait for Chrome to close gracefully
    echo "⏳ Waiting for Chrome to close gracefully..."
    sleep 3

    # Force close if still running
    pkill -KILL -f chrome 2>/dev/null
    pkill -KILL -f Chrome 2>/dev/null

    sleep 2

else
    echo "📱 No Chrome currently running"
fi

echo "🚀 Starting Chrome with debugging enabled..."

# Start Chrome with debugging, using default user data directory to restore session
if command -v flatpak &> /dev/null && flatpak list | grep -q Chrome; then
    echo "📱 Using Flatpak Chrome"
    echo "🔓 Your previous session (including Salla login) will be restored!"
    echo ""

    # Start Flatpak Chrome with debugging and session restoration
    flatpak run com.google.Chrome \
        --remote-debugging-port=9222 \
        --restore-last-session \
        --no-first-run \
        --disable-default-apps &

elif command -v google-chrome &> /dev/null; then
    echo "🖥️  Using system Chrome"
    echo "🔓 Your previous session (including Salla login) will be restored!"
    echo ""

    # Start system Chrome with debugging and session restoration
    google-chrome \
        --remote-debugging-port=9222 \
        --restore-last-session \
        --no-first-run \
        --disable-default-apps &

else
    echo "❌ Chrome not found. Please install Chrome or Chromium."
    exit 1
fi

# Wait for Chrome to start
echo "⏳ Waiting for Chrome to start with debugging..."
sleep 5

# Verify debugging is working
echo "🔍 Checking if debugging is accessible..."
for i in {1..15}; do
    if curl -s --connect-timeout 2 http://localhost:9222/json/version > /dev/null; then
        echo ""
        echo "✅ SUCCESS! Chrome is now running with debugging enabled!"
        echo ""
        echo "🎉 Your Chrome is ready for Selenium testing!"
        echo "   • All your previous tabs should be restored"
        echo "   • Your Salla login should be preserved"
        echo "   • Debugging is enabled on port 9222"
        echo ""
        echo "🧪 Now run your tests:"
        echo "   pnpm run test:e2e:headed"
        echo ""
        echo "🌐 Debug info: http://localhost:9222"
        exit 0
    fi

    echo -n "."
    sleep 1
done

echo ""
echo "⚠️  Chrome started but debugging might not be fully ready yet."
echo "Give it a moment and try running your tests anyway:"
echo "   pnpm run test:e2e:headed"