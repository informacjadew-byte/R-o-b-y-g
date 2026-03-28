import axios from 'axios';
import * as cheerio from 'cheerio';

interface PdfScraperResult {
  number: string;
  apartmentUrl: string;
  pdfUrl: string | null;
  error?: string;
}

interface ApartmentInput {
  number: string;
  url: string; // Full URL to apartment page
}

export async function scrapePdfUrls(
  apartments: ApartmentInput[]
): Promise<PdfScraperResult[]> {
  const results: PdfScraperResult[] = [];

  console.log(`[PDF Scraper] Starting to scrape ${apartments.length} apartment PDF links...`);

  for (const apt of apartments) {
    try {
      console.log(`[PDF Scraper] Processing ${apt.number} at ${apt.url}...`);

      const response = await axios.get(apt.url, {
        timeout: 15000,
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        }
      });

      const $ = cheerio.load(response.data);

      // Szukam linku do PDF - może być w różnych miejscach
      let pdfUrl: string | null = null;

      // Metoda 1: Szukam przycisku "Pobierz kartę PDF lokalu"
      $('a').each((_, el) => {
        const $el = $(el);
        const text = $el.text().trim();
        const href = $el.attr('href');
        
        if (text.includes('Pobierz kartę PDF') || text.includes('PDF lokalu')) {
          pdfUrl = href || null;
          return false; // Break loop
        }
      });

      // Metoda 2: Szukam linku do voxdeveloper.com/files
      if (!pdfUrl) {
        $('a[href*="voxdeveloper.com/files"]').each((_, el) => {
          pdfUrl = $(el).attr('href') || null;
          return false; // Break loop
        });
      }

      if (pdfUrl) {
        console.log(`[PDF Scraper] Found PDF for ${apt.number}: ${pdfUrl}`);
        results.push({ number: apt.number, apartmentUrl: apt.url, pdfUrl });
      } else {
        console.log(`[PDF Scraper] PDF not found for ${apt.number}`);
        results.push({ number: apt.number, apartmentUrl: apt.url, pdfUrl: null, error: 'PDF link not found' });
      }

    } catch (error: any) {
      console.error(`[PDF Scraper] Error processing ${apt.number}:`, error.message);
      results.push({ number: apt.number, apartmentUrl: apt.url, pdfUrl: null, error: error.message });
    }

    // Małe opóźnienie aby nie przeciążyć serwera
    await new Promise(resolve => setTimeout(resolve, 200));
  }

  console.log(`[PDF Scraper] Completed! Found ${results.filter(r => r.pdfUrl).length}/${apartments.length} PDF links`);

  return results;
}
