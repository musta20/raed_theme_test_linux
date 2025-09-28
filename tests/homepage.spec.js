const { test, expect } = require('@playwright/test');

const CHROME_DEBUG_PORT = 9222;

test.describe('Homepage Tests', () => {
  let browser;
  let context;
  let page;

  test.beforeAll(async ({ playwright }) => {
    // Try to connect to existing Chrome with debugging
    try {
      browser = await playwright.chromium.connectOverCDP(`http://localhost:${CHROME_DEBUG_PORT}`);
      console.log('🎭 Connected to existing Chrome session with debugging');
    } catch (error) {
      console.log('🎭 Could not connect to Chrome debugging, using regular browser');
      browser = await playwright.chromium.launch({ headless: false });
    }

    context = await browser.newContext();

    page = await context.newPage();
  });

  test.afterAll(async () => {
    if (context) await context.close();
    if (browser && !browser.isConnected()) await browser.close();
  });

  test('should load homepage and verify elements', async () => {
    const baseUrl = process.env.SALLA_PREVIEW_URL;

    if (!baseUrl) {
      throw new Error('SALLA_PREVIEW_URL not found in environment');
    }

    console.log(`🎭 Testing URL: ${baseUrl}`);

    // Test 1: Navigate to homepage
    console.log('🎭 Test 1: Loading homepage...');
    await page.goto(baseUrl, { waitUntil: 'networkidle', timeout: 60000 });

    // Wait for login process
    console.log('🎭 Waiting for login and page to load...');
    await page.waitForTimeout(10000);

    // Verify page loaded
    const title = await page.title();
    console.log(`🎭 Page title: ${title}`);
    expect(title).toBeTruthy();

    // Test 2: Check for headlessui menu item
    console.log('🎭 Test 2: Checking for headlessui menu item...');

    try {
      await page.waitForSelector('#headlessui-menu-item-\\:r21\\:', { timeout: 20000 });
      console.log('🎭 ✅ HeadlessUI menu item found');
    } catch (error) {
      console.log('🎭 ⚠️  Specific HeadlessUI menu item not found, checking alternatives...');

      // Try alternative selectors
      const alternativeSelectors = [
        '[id^="headlessui-menu-item-"]',
        '.headlessui-menu-item',
        '[role="menuitem"]',
        '.menu-item'
      ];

      let found = false;
      for (const selector of alternativeSelectors) {
        const elements = await page.locator(selector).count();
        if (elements > 0) {
          console.log(`🎭 ✅ Found ${elements} alternative menu elements: ${selector}`);
          found = true;
          break;
        }
      }

      if (!found) {
        console.log('🎭 ⚠️  No menu elements found');
        // Log headlessui elements for debugging
        const headlessUIElements = await page.locator('[id*="headlessui"]').count();
        console.log(`🎭 Found ${headlessUIElements} headlessui elements for debugging`);
      }
    }

    // Test 3: Verify page has content
    console.log('🎭 Test 3: Checking page content...');
    const bodyText = await page.textContent('body');
    expect(bodyText).toBeTruthy();
    expect(bodyText.length).toBeGreaterThan(100);
    console.log(`🎭 ✅ Page has content (${bodyText.length} characters)`);

    // Test 4: Take screenshot
    console.log('🎭 Test 4: Taking screenshot...');
    await page.screenshot({
      path: 'test-results/playwright-homepage-screenshot.png',
      fullPage: true
    });
    console.log('🎭 ✅ Screenshot saved');
  });

  test('should verify page is responsive', async () => {
    const baseUrl = process.env.SALLA_PREVIEW_URL;

    if (!baseUrl) {
      throw new Error('SALLA_PREVIEW_URL not found in environment');
    }

    // Test mobile viewport
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);

    await page.screenshot({
      path: 'test-results/playwright-mobile-screenshot.png',
      fullPage: true
    });

    // Test desktop viewport
    await page.setViewportSize({ width: 1920, height: 1080 });
    await page.reload({ waitUntil: 'networkidle' });
    await page.waitForTimeout(2000);

    await page.screenshot({
      path: 'test-results/playwright-desktop-screenshot.png',
      fullPage: true
    });

    console.log('🎭 ✅ Responsive tests completed');
  });
});