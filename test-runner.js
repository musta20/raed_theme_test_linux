#!/usr/bin/env node

const { spawn } = require('child_process');
const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');
const TestConfig = require('./config');

/**
 * E2E Test Runner - Now Theme Agnostic!
 * Runs outside project directory to avoid Salla CLI file watching conflicts
 * Uses real OS Chrome browser for testing with existing auth
 * Supports configurable theme directories
 */

// Initialize configuration
const config = new TestConfig();
const PROJECT_PATH = config.getThemeDir();
const CHROME_DEBUG_PORT = config.getChromeDebugPort();

function log(message) {
  console.log(`🧪 ${message}`);
}

function error(message) {
  console.error(`❌ ${message}`);
}

async function runTests() {
  const isHeaded = process.argv.includes('--headed');

  // Check for help flag
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    console.log('🧪 Selenium E2E Test Runner - Theme Agnostic');
    console.log('');
    TestConfig.printUsage();
    process.exit(0);
  }

  // Print configuration and validate
  config.printConfig();
  const validation = config.validate();
  if (!validation.isValid) {
    error('Configuration validation failed:');
    validation.errors.forEach(err => error(`  - ${err}`));
    log('');
    TestConfig.printUsage();
    process.exit(1);
  }

  log(`Starting ${config.getThemeName()} E2E Test Runner...`);
  log(`Project path: ${PROJECT_PATH}`);

  let sallaProcess = null;
  let browser = null;
  let testExitCode = 0;

  try {
    // Step 1: Check if project exists
    if (!fs.existsSync(PROJECT_PATH)) {
      throw new Error(`Project directory not found: ${PROJECT_PATH}`);
    }

    // Step 2: Start Salla dev server from project directory
    log('Starting Salla dev server...');
    sallaProcess = spawn('pnpm', ['run', 'dev'], {
      cwd: PROJECT_PATH,
      stdio: ['pipe', 'pipe', 'pipe'],
      detached: false
    });

    // Step 3: Wait for and capture the preview URL
    const previewUrl = await getSallaPreviewUrl(sallaProcess);

    if (!previewUrl) {
      throw new Error('Could not get preview URL from Salla CLI');
    }

    log(`Preview URL: ${previewUrl}`);

    // Step 4: Connect to existing Chrome or launch new one
    const chromeResult = await connectToChrome(isHeaded);
    browser = chromeResult.browser;

    if (chromeResult.isExisting) {
      log('🎉 Using your existing Chrome session - all cookies and auth preserved!');
    }

    // Step 5: Run the actual tests
    await runHomepageTests(browser, previewUrl);

    log('✅ All tests completed successfully!');

  } catch (err) {
    error(`Test execution failed: ${err.message}`);
    testExitCode = 1;
  } finally {
    // Step 6: Cleanup
    if (browser) {
      log('Closing browser...');
      await browser.close();
    }

    if (sallaProcess) {
      log('Stopping Salla dev server...');
      sallaProcess.kill('SIGTERM');
      await new Promise(resolve => setTimeout(resolve, 2000));
    }

    log('Test runner finished.');
  }

  process.exit(testExitCode);
}

async function getSallaPreviewUrl(sallaProcess) {
  return new Promise((resolve, reject) => {
    let output = '';
    const timeout = setTimeout(() => {
      reject(new Error('Timeout waiting for Salla preview URL'));
    }, 60000);

    sallaProcess.stdout.on('data', (data) => {
      output += data.toString();
      console.log('Salla output:', data.toString());

      // Look for preview URL pattern
      const match = output.match(/Preview URL:\s*(https:\/\/s\.salla\.sa\/auth\/auto\?[^\s]+)/);
      if (match) {
        clearTimeout(timeout);
        const previewUrl = match[1];
        resolve(previewUrl);
      }
    });

    sallaProcess.stderr.on('data', (data) => {
      console.log('Salla stderr:', data.toString());
    });

    sallaProcess.on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}

async function connectToChrome(isHeaded) {
  // Try multiple debugging ports (Chrome might be running on different ports)
  const ports = [9222, 9223, 9224, 9225, 9226];

  // First, try to connect to any existing Chrome instance
  for (const port of ports) {
    try {
      log(`Attempting to connect to existing Chrome on port ${port}...`);
      const browser = await puppeteer.connect({
        browserURL: `http://localhost:${port}`,
        defaultViewport: null // Use real viewport
      });

      log(`✅ Connected to existing Chrome instance on port ${port}`);
      return { browser, isExisting: true };
    } catch (err) {
      // Continue to next port
    }
  }

  // Try to start user's existing Chrome with debugging enabled
  log('No existing debuggable Chrome found. Trying to enable debugging on current Chrome...');

  try {
    // Check if Chrome is already running
    const { execSync } = require('child_process');
    const chromeProcesses = execSync('ps aux | grep chrome | grep -v grep | wc -l', { encoding: 'utf8' }).trim();

    if (parseInt(chromeProcesses) > 0) {
      log('Chrome is already running. Please start Chrome with debugging enabled:');
      log('');
      log('1. Close all Chrome windows');
      log('2. Start Chrome with: google-chrome --remote-debugging-port=9222');
      log('3. Or if using Flatpak: flatpak run com.google.Chrome --remote-debugging-port=9222');
      log('4. Then run the test again');
      log('');
      log('Alternatively, the test will launch a new Chrome instance...');

      // Wait a bit to let user see the message
      await new Promise(resolve => setTimeout(resolve, 3000));
    }
  } catch (e) {
    // Ignore process check errors
  }

  // Launch new Chrome instance as fallback
  log('Launching new Chrome instance...');

  // Find Chrome executable (handle Flatpak Chrome)
  let chromePath = '/usr/local/bin/google-chrome';
  const { execSync } = require('child_process');

  try {
    // Try different Chrome paths
    const chromePaths = [
      'flatpak run com.google.Chrome',
      'google-chrome',
      'chromium-browser',
      'chromium',
      'chrome'
    ];

    for (const path of chromePaths) {
      try {
        execSync(`which ${path.split(' ')[0]} 2>/dev/null`, { encoding: 'utf8' });
        chromePath = path;
        log(`Found Chrome via: ${chromePath}`);
        break;
      } catch (e) {
        // Continue to next path
      }
    }
  } catch (e) {
    log(`Using default Chrome path: ${chromePath}`);
  }

  let browser;
  // Use Puppeteer's built-in Chrome (most reliable)
  log('Launching Chrome with Puppeteer...');
  browser = await puppeteer.launch({
    headless: !isHeaded,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-web-security',
      `--remote-debugging-port=${CHROME_DEBUG_PORT}`,
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-default-apps'
    ],
    defaultViewport: null
  });

  log('✅ Chrome instance ready');
  return { browser, isExisting: false };
}

async function runHomepageTests(browser, baseUrl) {
  log('Running homepage tests...');

  const page = await browser.newPage();

  try {
    // Test 1: Homepage loads
    log('Test 1: Loading homepage...');
    await page.goto(baseUrl, { waitUntil: 'networkidle2', timeout: 30000 });

    // Wait a bit for any dynamic content
    await new Promise(resolve => setTimeout(resolve, 3000));

    // Check if we have basic page structure
    const title = await page.title();
    log(`Page title: ${title}`);

    // Test 2: Check for header
    log('Test 2: Checking for header element...');
    try {
      await page.waitForSelector('header', { timeout: 10000 });
      log('✅ Header found');
    } catch (err) {
      log('⚠️  Header not found, checking for alternative selectors...');

      // Try alternative selectors
      const selectors = ['.header', '#header', '[data-header]', 'nav', '.navbar'];
      let found = false;

      for (const selector of selectors) {
        try {
          await page.waitForSelector(selector, { timeout: 2000 });
          log(`✅ Found header alternative: ${selector}`);
          found = true;
          break;
        } catch (e) {
          // Continue to next selector
        }
      }

      if (!found) {
        log('⚠️  No header elements found');
      }
    }

    // Test 3: Check if page has content
    log('Test 3: Checking page content...');
    const bodyText = await page.evaluate(() => document.body.innerText);
    if (bodyText.length > 100) {
      log(`✅ Page has content (${bodyText.length} characters)`);
    } else {
      log('⚠️  Page seems to have minimal content');
    }

    // Test 4: Take screenshot for verification
    log('Test 4: Taking screenshot...');
    const screenshotDir = config.getScreenshotDir();
    const screenshotPath = path.join(screenshotDir, 'homepage-screenshot.png');

    // Ensure directory exists
    if (!fs.existsSync(screenshotDir)) {
      fs.mkdirSync(screenshotDir, { recursive: true });
    }

    await page.screenshot({
      path: screenshotPath,
      fullPage: true
    });
    log(`✅ Screenshot saved to ${path.relative(__dirname, screenshotPath)}`);

    log('✅ All homepage tests completed');

  } catch (err) {
    error(`Homepage test failed: ${err.message}`);

    // Take error screenshot
    try {
      const screenshotDir = config.getScreenshotDir();
      const errorScreenshotPath = path.join(screenshotDir, 'error-screenshot.png');

      // Ensure directory exists
      if (!fs.existsSync(screenshotDir)) {
        fs.mkdirSync(screenshotDir, { recursive: true });
      }

      await page.screenshot({
        path: errorScreenshotPath,
        fullPage: true
      });
      log(`Error screenshot saved to ${path.relative(__dirname, errorScreenshotPath)}`);
    } catch (screenshotErr) {
      // Ignore screenshot errors
    }

    throw err;
  } finally {
    await page.close();
  }
}

// Create screenshot directory
const screenshotDir = config.getScreenshotDir();
if (!fs.existsSync(screenshotDir)) {
  fs.mkdirSync(screenshotDir, { recursive: true });
}

// Run the tests
runTests().catch(err => {
  error(`Fatal error: ${err.message}`);
  process.exit(1);
});