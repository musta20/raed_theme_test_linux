#!/usr/bin/env node

const puppeteer = require('puppeteer');
const { spawn } = require('child_process');
const path = require('path');

/**
 * Simple test that connects to your existing session by using a shared user data directory
 * This preserves your login sessions and cookies
 */

const PROJECT_PATH = path.join(__dirname, '..', 'harir');

function log(message) {
  console.log(`🧪 ${message}`);
}

async function runSimpleTest() {
  let sallaProcess = null;
  let browser = null;

  try {
    // Step 1: Start Salla dev server from project directory
    log('Starting Salla dev server...');
    sallaProcess = spawn('pnpm', ['run', 'dev'], {
      cwd: PROJECT_PATH,
      stdio: ['pipe', 'pipe', 'pipe'],
      detached: false
    });

    // Step 2: Wait for and capture the preview URL
    const previewUrl = await getSallaPreviewUrl(sallaProcess);
    log(`Preview URL: ${previewUrl}`);

    // Step 3: Launch Chrome using your existing user data (preserves sessions)
    log('🎯 Launching Chrome with your user data directory...');
    browser = await puppeteer.launch({
      headless: false, // Always visible so you can see what's happening
      userDataDir: `${process.env.HOME}/.config/google-chrome-testing`, // Shared profile
      args: [
        '--no-sandbox',
        '--disable-dev-shm-usage',
        '--disable-web-security',
        '--start-maximized'
      ],
      defaultViewport: null
    });

    // Step 4: Get a new page (new tab)
    const page = await browser.newPage();

    log('🌐 Navigating to Salla URL...');
    await page.goto(previewUrl, { waitUntil: 'networkidle2', timeout: 30000 });

    // Wait for page to load
    await new Promise(resolve => setTimeout(resolve, 5000));

    const title = await page.title();
    log(`📄 Page title: ${title}`);

    // Take screenshot
    await page.screenshot({
      path: path.join(__dirname, 'test-results', 'simple-test-screenshot.png'),
      fullPage: true
    });
    log('📸 Screenshot saved!');

    // Keep browser open for 30 seconds so you can see the result
    log('✅ Test completed! Browser will stay open for 30 seconds...');
    await new Promise(resolve => setTimeout(resolve, 30000));

  } catch (err) {
    console.error(`❌ Test failed: ${err.message}`);
  } finally {
    if (browser) {
      await browser.close();
    }
    if (sallaProcess) {
      sallaProcess.kill('SIGTERM');
    }
  }
}

function getSallaPreviewUrl(sallaProcess) {
  return new Promise((resolve, reject) => {
    let output = '';
    const timeout = setTimeout(() => {
      reject(new Error('Timeout waiting for Salla preview URL'));
    }, 60000);

    sallaProcess.stdout.on('data', (data) => {
      output += data.toString();
      console.log('Salla:', data.toString().trim());

      const match = output.match(/Preview URL:\s*(https:\/\/s\.salla\.sa\/auth\/auto\?[^\s]+)/);
      if (match) {
        clearTimeout(timeout);
        resolve(match[1]);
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

// Run the test
runSimpleTest().catch(err => {
  console.error(`Fatal error: ${err.message}`);
  process.exit(1);
});