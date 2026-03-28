import axios from 'axios';
import * as cheerio from 'cheerio';

interface Apartment {
  number: string;
  area_usable: number;
  floor: number;
  rooms: number;
  price_total: number;
  price_per_m2: number;
  price_lowest_30days: number | null;
  price_promotional: number | null; // Cena promocyjna jeśli istnieje
  status: string;
  url: string;
  garden_area: number | null;
  balcony_area: number | null;
  terrace_area: number | null;
  loggia_area: number | null;
}

interface ParkingSpace {
  number: string;
  price_total: number;
  status: string;
}

interface StorageUnit {
  number: string;
  area_usable: number | null;
  price_total: number;
  price_per_m2: number | null;
  status: string;
}

interface ScrapeResult {
  success: boolean;
  apartments: Apartment[];
  parkingSpaces: ParkingSpace[];
  storageUnits: StorageUnit[];
  count: number;
  metadata: any;
  error?: string;
}

function parseNumber(text: string | undefined): number {
  if (!text) return 0;
  // Usuń wszystko oprócz cyfr, kropek i przecinków
  const clean = text.replace(/[^\d,.]/g, '').replace(',', '.');
  try {
    return parseFloat(clean) || 0;
  } catch {
    return 0;
  }
}

function parseInt2(text: string | undefined): number {
  return Math.floor(parseNumber(text));
}

async function scrapePage(url: string, page: number): Promise<{ apartments: Apartment[], hasMore: boolean }> {
  try {
    const pageUrl = page === 1 ? `${url}/view=table` : `${url}/page=${page}/view=table`;
    
    console.log(`[Scraper] Fetching page ${page}: ${pageUrl}`);
    
    const response = await axios.get(pageUrl, {
      timeout: 30000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });
    
    const $ = cheerio.load(response.data);
    const rows = $('div.item[data-url]');
    
    console.log(`[Scraper] Found ${rows.length} apartments on page ${page}`);
    
    if (rows.length === 0) {
      return { apartments: [], hasMore: false };
    }
    
    const apartments: Apartment[] = [];
    
    rows.each((_, row) => {
      try {
        const $row = $(row);
        
        // Numer mieszkania
        const numberLink = $row.find('a[href*="/katalog-mieszkan"], a[href*="/lokal/"]').first();
        const number = numberLink.text().trim();
        
        if (!number) return; // Skip if no number
        
        // URL
        const urlRelative = $row.attr('data-url') || '';
        const aptUrl = urlRelative ? `https://robyg.pl${urlRelative}` : '';
        
        // Powierzchnia użytkowa
        const areaText = $row.find('div.area-usable').text().trim();
        const area_usable = parseNumber(areaText);
        
        // Piętro
        const floorText = $row.find('div.floor').text().trim();
        let floor = 0;
        if (floorText.toLowerCase().includes('parter')) {
          floor = 0;
        } else {
          floor = parseInt2(floorText);
        }
        
        // Pokoje
        const roomsText = $row.find('div.rooms').text().trim();
        const rooms = parseInt2(roomsText);
        
        // Status
        const dataStatus = $row.attr('data-status');
        const statusMap: Record<string, string> = {
          '1': 'wolne',
          '2': 'rezerwacja', 
          '3': 'dostępne',
          '4': 'sprzedane'
        };
        const status = statusMap[dataStatus || ''] || 'nieznany';
        
        // Ceny
        const priceText = $row.find('div.price').text().trim();
        const priceMatch = priceText.match(/([\d\s]+)[,.]?\d{0,2}\s*zł/);
        const price_total = priceMatch ? parseNumber(priceMatch[1]) : 0;
        
        const priceM2Match = priceText.match(/([\d\s]+)[,.]?\d{0,2}\s*zł\/m/);
        const price_per_m2 = priceM2Match ? parseNumber(priceM2Match[1]) : 0;
        
        // Najniższa cena 30 dni
        const omnibusText = $row.find('div.price-omnibus').text().trim();
        const omnibusMatch = omnibusText.match(/([\d\s]+)[,.]?\d{0,2}\s*zł/);
        const price_lowest_30days = omnibusMatch ? parseNumber(omnibusMatch[1]) : null;
        
        // Przynależności
        let garden_area: number | null = null;
        let balcony_area: number | null = null;
        let terrace_area: number | null = null;
        let loggia_area: number | null = null;
        
        $row.find('div.areas-additional div').each((_, areaDiv) => {
          const text = $(areaDiv).text().trim();
          const match = text.match(/([0-9.]+)\s*m/);
          if (match) {
            const value = parseFloat(match[1]);
            if (text.includes('Ogród')) {
              garden_area = value;
            } else if (text.includes('Balkon')) {
              balcony_area = value;
            } else if (text.includes('Taras')) {
              terrace_area = value;
            } else if (text.includes('Loggia')) {
              loggia_area = value;
            }
          }
        });
        
        apartments.push({
          number,
          area_usable,
          floor,
          rooms,
          price_total,
          price_per_m2,
          price_lowest_30days,
          price_promotional: null, // Brak danych promocji ze strony ROBYG
          status,
          url: aptUrl,
          garden_area,
          balcony_area,
          terrace_area,
          loggia_area
        });
      } catch (error) {
        console.error('[Scraper] Error parsing apartment:', error);
      }
    });
    
    return { apartments, hasMore: apartments.length > 0 };  // Jeśli strona ma jakiekolwiek mieszkania, może być więcej stron
  } catch (error) {
    console.error(`[Scraper] Error fetching page ${page}:`, error);
    return { apartments: [], hasMore: false };
  }
}

export async function scrapeRobyg(url: string): Promise<ScrapeResult> {
  try {
    console.log('[Scraper] Starting scrape for URL:', url);
    
    const allApartments: Apartment[] = [];
    let page = 1;
    let hasMore = true;
    
    while (hasMore && page <= 20) {
      const result = await scrapePage(url, page);
      allApartments.push(...result.apartments);
      hasMore = result.hasMore;
      page++;
    }
    
    console.log(`[Scraper] Successfully scraped ${allApartments.length} apartments from ${page - 1} pages`);
    
    // Extract metadata
    const metadata = {
      title: url.split('/').pop() || 'Unknown investment',
      url,
      scraped_at: new Date().toISOString(),
      pages_scraped: page - 1
    };
    
    return {
      success: true,
      apartments: allApartments,
      parkingSpaces: [],
      storageUnits: [],
      count: allApartments.length,
      metadata
    };
  } catch (error: any) {
    console.error('[Scraper] Error:', error);
    return {
      success: false,
      apartments: [],
      parkingSpaces: [],
      storageUnits: [],
      count: 0,
      metadata: {},
      error: error.message
    };
  }
}

/**
 * Scrape parking spaces from ROBYG investment page with pagination
 */
export async function scrapeParkingSpaces(url: string): Promise<ParkingSpace[]> {
  try {
    const parkingSpaces: ParkingSpace[] = [];
    const seenNumbers = new Set<string>();
    let page = 1;
    const maxPages = 50;
    
    while (page <= maxPages) {
      try {
        const pageUrl = page === 1 ? `${url}/view=table` : `${url}/page=${page}/view=table`;
        console.log(`[Parking Scraper] Fetching page ${page}: ${pageUrl}`);
        
        const response = await axios.get(pageUrl, {
          timeout: 30000,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
          }
        });
        
        const $ = cheerio.load(response.data);
        const parkingItems = $('#miejsca-parkingowe-lista div.item[data-status]');
        
        console.log(`[Parking Scraper] Found ${parkingItems.length} parking spaces on page ${page}`);
        
        let hasNewItems = false;
        
        parkingItems.each((_, item) => {
          try {
            const $item = $(item);
            const number = $item.find('div.number').text().trim();
            
            if (number && !seenNumbers.has(number)) {
              seenNumbers.add(number);
              hasNewItems = true;
              
              const priceText = $item.find('div.price-pln').text().trim();
              const price_total = parseNumber(priceText);
              const dataStatus = $item.attr('data-status');
              const statusMap: Record<string, string> = {
                '1': 'wolne',
                '2': 'rezerwacja',
                '3': 'dostępne',
                '4': 'sprzedane'
              };
              const status = statusMap[dataStatus || ''] || 'nieznany';
              
              parkingSpaces.push({
                number,
                price_total,
                status
              });
            }
          } catch (e) {
            console.error('[Parking Scraper] Error parsing item:', e);
          }
        });
        
        if (!hasNewItems) break;
        page++;
      } catch (error) {
        console.error(`[Parking Scraper] Error on page ${page}:`, error);
        break;
      }
    }
    
    console.log(`[Parking Scraper] Successfully scraped ${parkingSpaces.length} parking spaces from ${page - 1} pages`);
    return parkingSpaces;
  } catch (error) {
    console.error('[Parking Scraper] Error:', error);
    return [];
  }
}

/**
 * Scrape storage units (komórki lokatorskie) from ROBYG investment page with pagination
 */
export async function scrapeStorageUnits(url: string): Promise<StorageUnit[]> {
  try {
    const storageUnits: StorageUnit[] = [];
    const seenNumbers = new Set<string>();
    let page = 1;
    const maxPages = 50;
    
    while (page <= maxPages) {
      try {
        const pageUrl = page === 1 ? `${url}/view=table` : `${url}/page=${page}/view=table`;
        console.log(`[Storage Scraper] Fetching page ${page}: ${pageUrl}`);
        
        const response = await axios.get(pageUrl, {
          timeout: 30000,
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
          }
        });
        
        const $ = cheerio.load(response.data);
        const storageItems = $('#komorki-lokatorskie-lista div.item[data-status]');
        
        console.log(`[Storage Scraper] Found ${storageItems.length} storage units on page ${page}`);
        
        let hasNewItems = false;
        
        storageItems.each((_, item) => {
          try {
            const $item = $(item);
            const number = $item.find('div.number').text().trim();
            
            if (number && !seenNumbers.has(number)) {
              seenNumbers.add(number);
              hasNewItems = true;
              
              const areaText = $item.find('div.area-usable').text().trim();
              const area_usable = areaText ? parseNumber(areaText) : null;
              const priceText = $item.find('div.price-pln').text().trim();
              const price_total = parseNumber(priceText);
              const priceM2Text = $item.find('div.price-m2').text().trim();
              const price_per_m2 = priceM2Text ? parseNumber(priceM2Text) : null;
              const dataStatus = $item.attr('data-status');
              const statusMap: Record<string, string> = {
                '1': 'wolne',
                '2': 'rezerwacja',
                '3': 'dostępne',
                '4': 'sprzedane'
              };
              const status = statusMap[dataStatus || ''] || 'nieznany';
              
              storageUnits.push({
                number,
                area_usable,
                price_total,
                price_per_m2,
                status
              });
            }
          } catch (e) {
            console.error('[Storage Scraper] Error parsing item:', e);
          }
        });
        
        if (!hasNewItems) break;
        page++;
      } catch (error) {
        console.error(`[Storage Scraper] Error on page ${page}:`, error);
        break;
      }
    }
    
    console.log(`[Storage Scraper] Successfully scraped ${storageUnits.length} storage units from ${page - 1} pages`);
    return storageUnits;
  } catch (error) {
    console.error('[Storage Scraper] Error:', error);
    return [];
  }
}

