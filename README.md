# Harir E2E Testing

E2E testing setup for the Harir Salla theme, located outside the main project to avoid Salla CLI file watching conflicts.

## Setup

### Option 1: Use Existing Chrome Session (Recommended)

**🎯 This is the best approach - uses your current Chrome with all Salla authentication!**

1. **Start Chrome with debugging enabled:**
   ```bash
   cd /home/musta/Documents/musta20/harir-testing
   ./start-chrome-debug.sh
   ```

   Or manually:
   ```bash
   # For Flatpak Chrome (most common)
   flatpak run com.google.Chrome --remote-debugging-port=9222

   # For system Chrome
   google-chrome --remote-debugging-port=9222
   ```

2. **Login to Salla** in that Chrome instance (if needed)

3. **Run tests - they'll use your existing session:**
   ```bash
   pnpm run test:e2e
   ```

**✅ Benefits:**
- Uses your existing Chrome session with all cookies
- No need to re-authenticate with Salla
- Tests run in the same browser you use daily
- Can see tests running in real-time

### Option 2: Launch New Chrome

Just run the tests directly (will launch new Chrome):
```bash
pnpm install
pnpm test
```

## Commands

- `pnpm test` - Run tests headless (Selenium)
- `pnpm run test:headed` - Run tests with visible browser (Selenium)
- `pnpm run test:puppeteer` - Run tests with Puppeteer (fallback)
- `pnpm run install-deps` - Install dependencies

## How It Works

1. **Separate Directory**: Located outside main project (`../harir-testing/`) to avoid Salla CLI file watching
2. **Real Chrome**: Uses your OS Chrome browser, not Chromium
3. **Auth Persistence**: When using existing Chrome, keeps your Salla login session
4. **No File Conflicts**: Salla CLI won't detect test file changes

## Test Results

Screenshots and test artifacts are saved to `./test-results/` directory.

## Architecture

- **test-runner.js** - Main test orchestrator
- **package.json** - Dependencies and scripts
- **test-results/** - Screenshots and test artifacts

## Benefits

✅ No Salla CLI file watching conflicts
✅ Uses real OS Chrome browser
✅ Preserves authentication sessions
✅ Clean separation of concerns
✅ Easy to run and maintain