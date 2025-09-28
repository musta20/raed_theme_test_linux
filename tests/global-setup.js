const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const PROJECT_PATH = path.join(__dirname, '..', '..', 'harir');
const CHROME_DEBUG_PORT = 9222;

function log(message) {
  console.log(`🎭 Setup: ${message}`);
}

async function globalSetup() {
  log('Starting global setup...');

  // Check if project exists
  if (!fs.existsSync(PROJECT_PATH)) {
    throw new Error(`Project directory not found: ${PROJECT_PATH}`);
  }

  // Start Salla dev server
  log('Starting Salla dev server...');
  const sallaProcess = spawn('pnpm', ['run', 'dev'], {
    cwd: PROJECT_PATH,
    stdio: ['pipe', 'pipe', 'pipe'],
    detached: false
  });

  // Wait for and capture the preview URL
  const previewUrl = await getSallaPreviewUrl(sallaProcess);

  if (!previewUrl) {
    throw new Error('Could not get preview URL from Salla CLI');
  }

  log(`Preview URL: ${previewUrl}`);

  // Store the preview URL and process for other tests to use
  process.env.SALLA_PREVIEW_URL = previewUrl;
  global.__SALLA_PROCESS__ = sallaProcess;

  // Try to start Chrome with debugging if not already running
  await setupChrome();

  return async () => {
    // Global teardown function
    log('Global teardown...');
    if (global.__SALLA_PROCESS__) {
      global.__SALLA_PROCESS__.kill('SIGTERM');
    }
  };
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

async function setupChrome() {
  // Check if Chrome debugging is available
  const isDebuggingAvailable = await checkChromeDebugging();

  if (isDebuggingAvailable) {
    log('Chrome debugging is already available');
    return;
  }

  log('Starting Chrome with debugging...');
  await startChromeWithDebugging();

  // Wait for Chrome to become available
  let attempts = 0;
  const maxAttempts = 10;

  while (attempts < maxAttempts) {
    await new Promise(resolve => setTimeout(resolve, 1000));
    if (await checkChromeDebugging()) {
      log('Chrome debugging is now available');
      return;
    }
    attempts++;
  }

  log('Warning: Chrome debugging may not be available');
}

async function checkChromeDebugging() {
  const http = require('http');

  return new Promise((resolve) => {
    const req = http.get(`http://localhost:${CHROME_DEBUG_PORT}/json/version`, { timeout: 2000 }, (res) => {
      resolve(res.statusCode === 200);
    });

    req.on('error', () => resolve(false));
    req.on('timeout', () => {
      req.destroy();
      resolve(false);
    });
  });
}

async function startChromeWithDebugging() {
  const { spawn } = require('child_process');
  const chromeBinary = await findChromeBinary();
  const defaultProfileDir = getDefaultChromeProfileDir();

  if (chromeBinary) {
    const chromeArgs = [
      `--remote-debugging-port=${CHROME_DEBUG_PORT}`,
      '--no-first-run',
      '--disable-default-apps'
    ];

    if (defaultProfileDir) {
      chromeArgs.push(`--user-data-dir=${defaultProfileDir}`);
    }

    const chromeProcess = spawn(chromeBinary, chromeArgs, {
      detached: true,
      stdio: 'ignore'
    });

    chromeProcess.unref();
  }
}

async function findChromeBinary() {
  const { execSync } = require('child_process');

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

  try {
    return execSync('which google-chrome || which chromium-browser || which chromium',
      { encoding: 'utf8' }).trim();
  } catch (e) {
    return null;
  }
}

function getDefaultChromeProfileDir() {
  const os = require('os');
  const homeDir = os.homedir();

  const profilePaths = [
    path.join(homeDir, '.config', 'google-chrome'),
    path.join(homeDir, '.config', 'chromium'),
    path.join(homeDir, '.config', 'google-chrome-stable')
  ];

  for (const profilePath of profilePaths) {
    if (fs.existsSync(profilePath)) {
      return profilePath;
    }
  }

  return null;
}

module.exports = globalSetup;