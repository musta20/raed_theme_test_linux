# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is an isolated, theme-agnostic E2E testing suite for Salla themes, deliberately located outside the main theme directory to avoid Salla CLI file watching conflicts. The architecture preserves authentication sessions by connecting to existing Chrome instances and supports configurable theme directories.

## Development Commands

**Testing:**
- `pnpm test` - Run Puppeteer tests headless (uses default theme)
- `pnpm run test:headed` - Run Puppeteer tests with visible browser
- `pnpm run test:selenium` - Run Selenium tests (fallback)
- `pnpm run test:selenium:headed` - Run Selenium tests with visible browser

**Theme Configuration:**
- `node selenium-test.js --theme-dir=../my-theme` - Test specific theme directory
- `THEME_DIR=../my-theme pnpm test` - Use environment variable for theme
- `node selenium-test.js --help` - Show all configuration options

**Chrome Setup:**
- `pnpm run restart-chrome` - Restart Chrome with debug port enabled
- `./start-chrome-debug.sh` - Start Chrome with remote debugging on port 9222
- `./start-chrome-selenium.sh` - Alternative Chrome startup script

**Setup:**
- `cp .env.example .env` - Copy environment template
- `pnpm run install-deps` - Install project dependencies

## Architecture

**Key Components:**
- `selenium-test.js` - Main Puppeteer-based test runner (preferred)
- `test-runner.js` - Selenium-based fallback test runner
- `config.js` - Configuration utility for theme-agnostic testing
- `debug-chrome.js` - Chrome debugging utilities
- `test-results/` - Screenshot and test artifact storage (configurable)

**Test Flow:**
1. Loads configuration (theme directory, ports, etc.)
2. Validates theme directory exists and contains valid Salla theme
3. Starts Salla dev server from configurable theme directory
4. Captures dynamic preview URL from Salla CLI output
5. Connects to existing Chrome instance (port 9222) or launches new one
6. Runs tests preserving authentication sessions
7. Saves screenshots to configurable directory

**Chrome Integration:**
The testing suite is designed to use existing Chrome sessions to preserve Salla authentication. It connects to Chrome via remote debugging port 9222, allowing tests to run with real user sessions and cookies.

**Project Relationship:**
- Theme project: Configurable (default: `../harir`)
- Test project: `.` (current directory)
- Separation prevents Salla CLI from watching test files

## Configuration

The test suite supports multiple configuration methods in order of precedence:

1. **Command Line Arguments:**
   ```bash
   node selenium-test.js --theme-dir=../my-theme --theme-name=custom
   ```

2. **Environment Variables (.env file or system):**
   ```bash
   # Edit .env file:
   THEME_DIR=../my-theme
   THEME_NAME=my-theme

   # Or set directly:
   THEME_DIR=../my-theme THEME_NAME=custom pnpm test
   ```

3. **Config File (test-config.json):**
   ```json
   {
     "themeDir": "../my-theme",
     "themeName": "my-theme",
     "chromeDebugPort": 9222,
     "screenshotDir": "./screenshots"
   }
   ```

4. **Default:** `../harir` (for backward compatibility)

### .env File Configuration

The easiest way to configure the test suite is by editing the `.env` file:

```bash
# Theme Configuration
THEME_DIR=../my-custom-theme
THEME_NAME=my-custom-theme

# Chrome Configuration
CHROME_DEBUG_PORT=9222

# Test Configuration
TEST_TIMEOUT=60000
SCREENSHOT_DIR=./test-results
```

Copy `.env.example` to `.env` and modify as needed.

## Testing Strategy

Tests target any Salla theme running on dynamic preview URLs. The system automatically detects the preview URL from Salla CLI output and adapts tests accordingly. Screenshots are captured for visual verification and debugging in the configured directory.