#!/usr/bin/env node

const { Builder } = require('selenium-webdriver');
const chrome = require('selenium-webdriver/chrome');
const { spawn, execSync } = require('child_process');
const http = require('http');
const fs = require('fs');

const CHROME_DEBUG_PORT = 9222;

function log(message) {
  console.log(`🔍 ${message}`);
}

function error(message) {
  console.error(`❌ ${message}`);
}

async function diagnoseChrome() {
  log('=== CHROME CONNECTION DIAGNOSTIC ===');
  log('');

  // Step 1: Check running Chrome processes
  log('Step 1: Checking running Chrome processes...');
  try {
    const chromeProcesses = execSync('ps aux | grep -i chrome | grep -v grep', { encoding: 'utf8' });
    if (chromeProcesses.trim()) {
      log('✅ Chrome processes found:');
      chromeProcesses.split('\n').filter(line => line.trim()).forEach(line => {
        console.log(`   ${line.trim()}`);
      });
    } else {
      log('❌ No Chrome processes running');
    }
  } catch (err) {
    log('❌ Could not check Chrome processes');
  }
  log('');

  // Step 2: Check debugging port
  log('Step 2: Testing Chrome debugging port...');
  const isPortOpen = await testHttpConnection(`http://localhost:${CHROME_DEBUG_PORT}/json/version`);
  if (isPortOpen) {
    log('✅ Chrome debugging port is accessible');

    // Get Chrome info
    try {
      const chromeInfo = await getHttpContent(`http://localhost:${CHROME_DEBUG_PORT}/json/version`);
      log(`   Chrome version info: ${chromeInfo}`);
    } catch (err) {
      log(`   Could not get Chrome info: ${err.message}`);
    }
  } else {
    log('❌ Chrome debugging port is NOT accessible');
  }
  log('');

  // Step 3: Check Chrome binary paths
  log('Step 3: Finding Chrome binary paths...');
  const chromePaths = [
    '/usr/bin/google-chrome',
    '/usr/local/bin/google-chrome',
    '/usr/bin/chromium-browser',
    '/usr/bin/chromium',
    '/snap/bin/chromium',
    '/app/extra/chrome', // Flatpak path
  ];

  for (const path of chromePaths) {
    if (fs.existsSync(path)) {
      log(`✅ Found Chrome at: ${path}`);
    }
  }

  try {
    const whichResult = execSync('which google-chrome || which chromium-browser || which chromium', { encoding: 'utf8' }).trim();
    log(`✅ 'which' command found: ${whichResult}`);
  } catch (err) {
    log('❌ No Chrome found via "which" command');
  }

  // Check Flatpak Chrome
  try {
    execSync('flatpak list | grep Chrome', { encoding: 'utf8' });
    log('✅ Flatpak Chrome is installed');
  } catch (err) {
    log('❌ Flatpak Chrome not found');
  }
  log('');

  // Step 4: Try Selenium connection if port is open
  if (isPortOpen) {
    log('Step 4: Testing Selenium WebDriver connection...');
    try {
      const options = new chrome.Options();
      options.debuggerAddress(`localhost:${CHROME_DEBUG_PORT}`);

      log('   Attempting Selenium connection...');
      const driver = await new Builder()
        .forBrowser('chrome')
        .setChromeOptions(options)
        .build();

      log('✅ Selenium connected successfully!');

      // Test basic operations
      const title = await driver.getTitle();
      log(`   Current page title: "${title}"`);

      await driver.quit();
      log('✅ Selenium connection test completed successfully');
    } catch (seleniumErr) {
      error(`Selenium connection failed: ${seleniumErr.message}`);
      log('   This is likely the root cause of the issue!');
    }
  } else {
    log('Step 4: Skipped - Chrome debugging port not available');
  }
  log('');

  // Step 5: Try starting Chrome with debugging
  if (!isPortOpen) {
    log('Step 5: Attempting to start Chrome with debugging...');

    try {
      // Kill existing Chrome
      log('   Stopping existing Chrome processes...');
      try {
        execSync('pkill -f chrome', { stdio: 'ignore' });
        execSync('pkill -f Chrome', { stdio: 'ignore' });
      } catch (e) {
        // Ignore errors
      }

      await new Promise(resolve => setTimeout(resolve, 2000));

      // Try starting Flatpak Chrome
      log('   Starting Flatpak Chrome with debugging...');
      const chromeProcess = spawn('flatpak', [
        'run',
        'com.google.Chrome',
        `--remote-debugging-port=${CHROME_DEBUG_PORT}`,
        '--no-first-run',
        '--disable-default-apps'
      ], {
        detached: true,
        stdio: ['ignore', 'ignore', 'ignore']
      });

      chromeProcess.unref();

      log('   Waiting for Chrome to start...');
      let attempts = 0;
      while (attempts < 15) {
        await new Promise(resolve => setTimeout(resolve, 1000));
        const isNowOpen = await testHttpConnection(`http://localhost:${CHROME_DEBUG_PORT}/json/version`);
        if (isNowOpen) {
          log('✅ Chrome debugging port is now available!');

          // Try Selenium connection now
          log('   Testing Selenium connection to newly started Chrome...');
          try {
            const options = new chrome.Options();
            options.debuggerAddress(`localhost:${CHROME_DEBUG_PORT}`);

            const driver = await new Builder()
              .forBrowser('chrome')
              .setChromeOptions(options)
              .build();

            log('✅ Selenium connected to newly started Chrome!');
            const title = await driver.getTitle();
            log(`   Page title: "${title}"`);

            await driver.quit();
            return;
          } catch (seleniumErr) {
            error(`Selenium still failed: ${seleniumErr.message}`);
          }
          break;
        }
        attempts++;
      }

      if (attempts >= 15) {
        error('Chrome debugging port never became available');
      }

    } catch (startErr) {
      error(`Failed to start Chrome: ${startErr.message}`);
    }
  }

  log('');
  log('=== DIAGNOSTIC COMPLETE ===');
}

function testHttpConnection(url) {
  return new Promise((resolve) => {
    const req = http.get(url, { timeout: 3000 }, (res) => {
      resolve(res.statusCode === 200);
    });

    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

function getHttpContent(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, { timeout: 3000 }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve(data));
    });

    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Request timeout'));
    });
  });
}

// Run diagnostics
diagnoseChrome().catch(err => {
  error(`Diagnostic failed: ${err.message}`);
  process.exit(1);
});