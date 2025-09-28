#!/usr/bin/env node

const path = require('path');
const fs = require('fs');

// Load environment variables from .env file
try {
  require('dotenv').config();
} catch (err) {
  // dotenv is optional - continue without it if not available
}

/**
 * Configuration utility for theme-agnostic testing
 * Supports multiple configuration methods in order of precedence:
 * 1. Command line arguments (--theme-dir)
 * 2. Environment variable (THEME_DIR) - loaded from .env file or system
 * 3. Config file (test-config.json)
 * 4. Default fallback (../harir)
 */

class TestConfig {
  constructor() {
    this.themeName = this._getThemeName();
    this.themeDir = this._getThemeDirectory();
    this.config = this._loadConfig();
  }

  _getThemeName() {
    // Extract theme name from command line arguments
    const themeNameArg = process.argv.find(arg => arg.startsWith('--theme-name='));
    if (themeNameArg) {
      return themeNameArg.split('=')[1];
    }

    // Check environment variable
    if (process.env.THEME_NAME) {
      return process.env.THEME_NAME;
    }

    // Try to extract from theme directory
    const themeDir = this._getThemeDirectory();
    return path.basename(themeDir);
  }

  _getThemeDirectory() {
    // 1. Check command line arguments
    const themeDirArg = process.argv.find(arg => arg.startsWith('--theme-dir='));
    if (themeDirArg) {
      const dir = themeDirArg.split('=')[1];
      return path.isAbsolute(dir) ? dir : path.resolve(dir);
    }

    // 2. Check environment variable
    if (process.env.THEME_DIR) {
      const dir = process.env.THEME_DIR;
      return path.isAbsolute(dir) ? dir : path.resolve(dir);
    }

    // 3. Check config file
    const configFile = this._getConfigFile();
    if (configFile && configFile.themeDir) {
      const dir = configFile.themeDir;
      return path.isAbsolute(dir) ? dir : path.resolve(__dirname, dir);
    }

    // 4. Default fallback
    return path.join(__dirname, '..', 'harir');
  }

  _getConfigFile() {
    const configPath = path.join(__dirname, 'test-config.json');
    if (fs.existsSync(configPath)) {
      try {
        return JSON.parse(fs.readFileSync(configPath, 'utf8'));
      } catch (err) {
        console.warn(`Warning: Could not parse config file: ${err.message}`);
      }
    }
    return null;
  }

  _loadConfig() {
    const configFile = this._getConfigFile();
    return {
      themeDir: this.themeDir,
      themeName: this.themeName,
      chromeDebugPort: this._getValueWithFallback('chromeDebugPort', 9222),
      testTimeout: this._getValueWithFallback('testTimeout', 60000),
      screenshotDir: this._getValueWithFallback('screenshotDir', './test-results'),
      ...configFile
    };
  }

  _getValueWithFallback(key, defaultValue) {
    // Check command line args
    const argKey = `--${key.toLowerCase().replace(/([A-Z])/g, '-$1')}=`;
    const arg = process.argv.find(arg => arg.startsWith(argKey));
    if (arg) {
      return arg.split('=')[1];
    }

    // Check environment variables
    const envKey = key.toUpperCase().replace(/([A-Z])/g, '_$1').substring(1);
    if (process.env[envKey]) {
      return process.env[envKey];
    }

    // Check config file
    const configFile = this._getConfigFile();
    if (configFile && configFile[key]) {
      return configFile[key];
    }

    return defaultValue;
  }

  getThemeDir() {
    return this.themeDir;
  }

  getThemeName() {
    return this.themeName;
  }

  getChromeDebugPort() {
    return parseInt(this.config.chromeDebugPort);
  }

  getTestTimeout() {
    return parseInt(this.config.testTimeout);
  }

  getScreenshotDir() {
    return path.resolve(this.config.screenshotDir);
  }

  validate() {
    const errors = [];

    // Check if theme directory exists
    if (!fs.existsSync(this.themeDir)) {
      errors.push(`Theme directory does not exist: ${this.themeDir}`);
    }

    // Check if theme directory contains package.json (typical Salla theme structure)
    const packageJsonPath = path.join(this.themeDir, 'package.json');
    if (!fs.existsSync(packageJsonPath)) {
      errors.push(`Theme directory does not contain package.json: ${packageJsonPath}`);
    }

    return {
      isValid: errors.length === 0,
      errors: errors
    };
  }

  printConfig() {
    console.log('🔧 Test Configuration:');
    console.log(`   Theme Name: ${this.themeName}`);
    console.log(`   Theme Directory: ${this.themeDir}`);
    console.log(`   Chrome Debug Port: ${this.getChromeDebugPort()}`);
    console.log(`   Test Timeout: ${this.getTestTimeout()}ms`);
    console.log(`   Screenshot Directory: ${this.getScreenshotDir()}`);
    console.log('');
  }

  static printUsage() {
    console.log('📚 Configuration Options:');
    console.log('');
    console.log('Command Line Arguments:');
    console.log('  --theme-dir=<path>       Path to theme directory');
    console.log('  --theme-name=<name>      Name of the theme');
    console.log('  --chrome-debug-port=<port> Chrome debugging port (default: 9222)');
    console.log('  --test-timeout=<ms>      Test timeout in milliseconds (default: 60000)');
    console.log('  --screenshot-dir=<path>  Screenshot output directory (default: ./test-results)');
    console.log('');
    console.log('Environment Variables (.env file or system):');
    console.log('  THEME_DIR               Path to theme directory');
    console.log('  THEME_NAME              Name of the theme');
    console.log('  CHROME_DEBUG_PORT       Chrome debugging port');
    console.log('  TEST_TIMEOUT            Test timeout in milliseconds');
    console.log('  SCREENSHOT_DIR          Screenshot output directory');
    console.log('');
    console.log('.env File:');
    console.log('  THEME_DIR=../my-theme');
    console.log('  THEME_NAME=my-theme');
    console.log('  CHROME_DEBUG_PORT=9222');
    console.log('  TEST_TIMEOUT=60000');
    console.log('  SCREENSHOT_DIR=./test-results');
    console.log('');
    console.log('Config File (test-config.json):');
    console.log('  {');
    console.log('    "themeDir": "../my-theme",');
    console.log('    "themeName": "my-theme",');
    console.log('    "chromeDebugPort": 9222,');
    console.log('    "testTimeout": 60000,');
    console.log('    "screenshotDir": "./test-results"');
    console.log('  }');
    console.log('');
    console.log('Examples:');
    console.log('  node selenium-test.js --theme-dir=../my-theme');
    console.log('  THEME_DIR=../another-theme node selenium-test.js');
    console.log('  node selenium-test.js --theme-name=custom-theme --theme-dir=/path/to/theme');
    console.log('  # Or simply edit .env file and run: pnpm test');
  }
}

module.exports = TestConfig;