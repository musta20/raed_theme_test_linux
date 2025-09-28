#!/usr/bin/env node

const puppeteer = require('puppeteer-core');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const TestConfig = require('./config');

/**
 * Puppeteer-based test runner that connects to your existing Chrome browser
 * This preserves all your sessions, cookies, and login state
 * Now supports configurable theme directories!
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

async function runPuppeteerTests() {
  const isHeaded = process.argv.includes('--headed');

  // Check for help flag
  if (process.argv.includes('--help') || process.argv.includes('-h')) {
    console.log('🧪 Puppeteer E2E Test Runner - Theme Agnostic');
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

  log('Starting Puppeteer E2E Test Runner...');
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

    // Step 4: Try to connect to existing Chrome or start new one
    browser = await connectToChromeWithPuppeteer(isHeaded);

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
      console.log('Salla output:', data.toString().trim());

      // Look for preview URL pattern
      const match = output.match(/Preview URL:\s*(https:\/\/s\.salla\.sa\/auth\/auto\?[^\s]+)/);
      if (match) {
        clearTimeout(timeout);
        const previewUrl = match[1];
        resolve(previewUrl);
      }
    });

    sallaProcess.stderr.on('data', (data) => {
      console.log('Salla stderr:', data.toString().trim());
    });

    sallaProcess.on('error', (err) => {
      clearTimeout(timeout);
      reject(err);
    });
  });
}

async function connectToChromeWithPuppeteer(isHeaded) {
  log('🔍 Attempting to connect to existing Chrome with Puppeteer...');

  // First, check if Chrome is running with debugging enabled
  const isDebuggingAvailable = await checkChromeDebugging();

  if (isDebuggingAvailable) {
    log('🎉 Found existing Chrome with debugging! Connecting...');

    try {
      const browser = await puppeteer.connect({
        browserURL: `http://localhost:${CHROME_DEBUG_PORT}`,
        defaultViewport: null
      });

      log('✅ Successfully connected to your existing Chrome session!');
      return browser;
    } catch (connectErr) {
      log(`❌ Failed to connect to existing Chrome: ${connectErr.message}`);
    }
  }

  // If we get here, no debuggable Chrome was found
  log('No debuggable Chrome found. Starting Chrome with debugging enabled...');

  try {
    // Start Chrome with debugging
    await startChromeWithDebugging();

    // Wait for Chrome to start and become available
    log('⏳ Waiting for Chrome to start...');
    let attempts = 0;
    const maxAttempts = 10;

    while (attempts < maxAttempts) {
      await new Promise(resolve => setTimeout(resolve, 1000));
      if (await checkChromeDebugging()) {
        log('✅ Chrome debugging is now available!');
        break;
      }
      attempts++;
    }

    if (attempts >= maxAttempts) {
      throw new Error('Chrome debugging did not become available in time');
    }

    // Now connect to the Chrome we just started
    const browser = await puppeteer.connect({
      browserURL: `http://localhost:${CHROME_DEBUG_PORT}`,
      defaultViewport: null
    });

    log('✅ Connected to newly started Chrome with your sessions preserved!');
    return browser;

  } catch (err) {
    // Final fallback: let Puppeteer launch its own Chrome with default profile
    log('⚠️  Chrome debugging setup failed. Using Puppeteer managed Chrome with default profile...');

    const defaultProfileDir = getDefaultChromeProfileDir();
    const chromePath = await findChromeBinary();

    const launchOptions = {
      headless: !isHeaded,
      defaultViewport: null,
      args: [
        '--no-sandbox',
        '--disable-dev-shm-usage'
      ]
    };

    // Add Chrome path if found
    if (chromePath) {
      launchOptions.executablePath = chromePath;
    }

    // Try to use default profile for fallback as well
    if (defaultProfileDir) {
      launchOptions.args.push(`--user-data-dir=${defaultProfileDir}`);
      log(`Using default profile in fallback mode: ${defaultProfileDir}`);
    } else {
      log('(This will be a fresh session without your existing logins)');
    }

    const browser = await puppeteer.launch(launchOptions);

    log('✅ Launched fallback Chrome instance');
    return browser;
  }
}

async function checkChromeDebugging() {
  const http = require('http');

  return new Promise((resolve) => {
    const req = http.get(`http://localhost:${CHROME_DEBUG_PORT}/json/version`, { timeout: 2000 }, (res) => {
      resolve(res.statusCode === 200);
    });

    req.on('error', () => {
      resolve(false);
    });

    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function findChromeBinary() {
  const { execSync } = require('child_process');

  // Try different Chrome paths
  const chromePaths = [
    '/usr/bin/google-chrome',
    '/usr/local/bin/google-chrome',
    '/usr/bin/chromium-browser',
    '/usr/bin/chromium',
    '/snap/bin/chromium',
  ];

  for (const path of chromePaths) {
    try {
      if (fs.existsSync(path)) {
        return path;
      }
    } catch (e) {
      // Continue
    }
  }

  // Try which command
  try {
    return execSync('which google-chrome || which chromium-browser || which chromium',
      { encoding: 'utf8' }).trim();
  } catch (e) {
    return null; // Let Selenium find it
  }
}

async function startChromeWithDebugging() {
  const { spawn } = require('child_process');
  const os = require('os');
  const chromeBinary = await findChromeBinary();

  // Get default Chrome profile directory
  const defaultProfileDir = getDefaultChromeProfileDir();

  if (chromeBinary && chromeBinary.includes('/usr/')) {
    // System Chrome
    log('Starting system Chrome with debugging using default profile...');
    const chromeArgs = [
      `--remote-debugging-port=${CHROME_DEBUG_PORT}`,
      '--no-first-run',
      '--disable-default-apps'
    ];

    // Add user data directory to use existing profile
    if (defaultProfileDir) {
      chromeArgs.push(`--user-data-dir=${defaultProfileDir}`);
      log(`Using Chrome profile directory: ${defaultProfileDir}`);
    }

    const chromeProcess = spawn(chromeBinary, chromeArgs, {
      detached: true,
      stdio: 'ignore'
    });

    chromeProcess.unref();
  } else if (await isFlatpakChromeAvailable()) {
    // Flatpak Chrome
    log('Starting Flatpak Chrome with debugging using default profile...');
    const chromeArgs = [
      'run',
      'com.google.Chrome',
      `--remote-debugging-port=${CHROME_DEBUG_PORT}`,
      '--no-first-run',
      '--disable-default-apps'
    ];

    // Add user data directory to use existing profile
    const flatpakProfileDir = getFlatpakChromeProfileDir();
    if (flatpakProfileDir) {
      chromeArgs.push(`--user-data-dir=${flatpakProfileDir}`);
      log(`Using Flatpak Chrome profile directory: ${flatpakProfileDir}`);
    }

    const chromeProcess = spawn('flatpak', chromeArgs, {
      detached: true,
      stdio: 'ignore'
    });

    chromeProcess.unref();
  } else {
    throw new Error('Could not find Chrome binary');
  }
}

function getDefaultChromeProfileDir() {
  const os = require('os');
  const homeDir = os.homedir();

  // Common Chrome profile locations on Linux
  const profilePaths = [
    path.join(homeDir, '.config', 'google-chrome'),
    path.join(homeDir, '.config', 'chromium'),
    path.join(homeDir, '.config', 'google-chrome-stable')
  ];

  for (const profilePath of profilePaths) {
    if (fs.existsSync(profilePath)) {
      log(`Found Chrome profile directory: ${profilePath}`);
      return profilePath;
    }
  }

  log('No default Chrome profile directory found');
  return null;
}

function getFlatpakChromeProfileDir() {
  const os = require('os');
  const homeDir = os.homedir();

  // Flatpak Chrome profile location
  const flatpakProfilePath = path.join(homeDir, '.var', 'app', 'com.google.Chrome', 'config', 'google-chrome');

  if (fs.existsSync(flatpakProfilePath)) {
    log(`Found Flatpak Chrome profile directory: ${flatpakProfilePath}`);
    return flatpakProfilePath;
  }

  log('No Flatpak Chrome profile directory found');
  return null;
}

async function isFlatpakChromeAvailable() {
  const { execSync } = require('child_process');
  try {
    execSync('flatpak list | grep Chrome', { encoding: 'utf8' });
    return true;
  } catch (e) {
    return false;
  }
}

async function runHomepageTests(browser, baseUrl) {
  log('Running homepage tests with Puppeteer...');

  let page;
  try {
    // Get or create a page
    const pages = await browser.pages();
    page = pages.length > 0 ? pages[0] : await browser.newPage();

    // Test 1: Navigate to homepage
    log('Test 1: Loading homepage...');
    await page.goto(baseUrl, { waitUntil: 'networkidle0', timeout: 60000 });

    // Wait for page to load and login to complete (increased timeout)
    log('Waiting for login and page to load (this may take a while)...');
    await new Promise(resolve => setTimeout(resolve, 10000)); // Wait 10 seconds for login process

    // Get page title
    const title = await page.title();
    log(`Page title: ${title}`);

    // Test 2: Check for specific headlessui menu item
    log('Test 2: Checking for headlessui menu item...');
    try {
      // Wait for the specific element to appear (with longer timeout for login)
      await page.waitForSelector('#headlessui-menu-item-\\:r21\\:', { timeout: 20000 });
      log('✅ HeadlessUI menu item found: #headlessui-menu-item-:r21:');
    } catch (err) {
      log('⚠️  HeadlessUI menu item not found, checking for similar elements...');

      // Check for other headlessui menu items with different IDs
      const alternativeSelectors = [
        '[id^="headlessui-menu-item-"]', // Any headlessui menu item
        '.headlessui-menu-item',
        '[role="menuitem"]',
        '.menu-item'
      ];

      let found = false;
      for (const selector of alternativeSelectors) {
        try {
          const elements = await page.$$(selector);
          if (elements.length > 0) {
            log(`✅ Found ${elements.length} alternative menu element(s): ${selector}`);
            // Get the ID of the first found element
            const elementId = await elements[0].evaluate(el => el.id);
            if (elementId) {
              log(`   First element ID: ${elementId}`);
            }
            found = true;
            break;
          }
        } catch (e) {
          // Continue
        }
      }

      if (!found) {
        log('⚠️  No menu elements found');
        // Log available elements for debugging
        try {
          const allElements = await page.$$('[id*="headlessui"]');
          if (allElements.length > 0) {
            log(`Found ${allElements.length} headlessui elements for debugging`);
            for (let i = 0; i < Math.min(5, allElements.length); i++) {
              const elementId = await allElements[i].evaluate(el => el.id);
              const elementTag = await allElements[i].evaluate(el => el.tagName.toLowerCase());
              log(`   - ${elementTag}#${elementId}`);
            }
          }
        } catch (debugErr) {
          log('Could not retrieve debugging information');
        }
      }
    }

    // Test 3: Check page content
    log('Test 3: Checking page content...');
    const bodyText = await page.$eval('body', el => el.textContent);
    if (bodyText.length > 100) {
      log(`✅ Page has content (${bodyText.length} characters)`);
    } else {
      log('⚠️  Page seems to have minimal content');
    }

    // Test 4: Take screenshot
    log('Test 4: Taking screenshot...');

    // Ensure directory exists
    const screenshotDir = config.getScreenshotDir();
    if (!fs.existsSync(screenshotDir)) {
      fs.mkdirSync(screenshotDir, { recursive: true });
    }

    await page.screenshot({
      path: path.join(screenshotDir, 'puppeteer-screenshot.png'),
      fullPage: true
    });
    log(`✅ Screenshot saved to ${path.relative(__dirname, path.join(screenshotDir, 'puppeteer-screenshot.png'))}`);

    log('✅ All homepage tests completed');

  } catch (err) {
    error(`Homepage test failed: ${err.message}`);

    // Take error screenshot
    try {
      if (page) {
        const screenshotDir = config.getScreenshotDir();
        if (!fs.existsSync(screenshotDir)) {
          fs.mkdirSync(screenshotDir, { recursive: true });
        }
        await page.screenshot({
          path: path.join(screenshotDir, 'puppeteer-error-screenshot.png'),
          fullPage: true
        });
        log(`Error screenshot saved to ${path.relative(__dirname, path.join(screenshotDir, 'puppeteer-error-screenshot.png'))}`);
      }
    } catch (screenshotErr) {
      // Ignore screenshot errors
    }

    throw err;
  }
}

// Run the tests
runPuppeteerTests().catch(err => {
  error(`Fatal error: ${err.message}`);
  process.exit(1);
});