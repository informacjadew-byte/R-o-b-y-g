import puppeteer from 'puppeteer';

(async () => {
  try {
    console.log('[Test] Launching Puppeteer...');
    const browser = await puppeteer.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    });
    console.log('[Test] Puppeteer launched successfully!');
    
    const page = await browser.newPage();
    await page.goto('https://example.com');
    console.log('[Test] Page loaded successfully!');
    
    await browser.close();
    console.log('[Test] Browser closed. All tests passed!');
  } catch (error) {
    console.error('[Test] Error:', error.message);
    process.exit(1);
  }
})();
