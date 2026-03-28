import puppeteer from 'puppeteer';

(async () => {
  console.log('Uruchamiam Puppeteer...');
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });
  console.log('Puppeteer uruchomiony!');
  await browser.close();
  console.log('Puppeteer zamknięty!');
})().catch(err => console.error('Błąd:', err));
