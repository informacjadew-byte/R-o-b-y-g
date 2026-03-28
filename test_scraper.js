import axios from 'axios';
import * as cheerio from 'cheerio';

const url = 'https://robyg.pl/gdansk/inwestycje/nadmotlawie-apartments/page=1/view=table';

axios.get(url, {
  headers: { 'User-Agent': 'Mozilla/5.0' },
  timeout: 30000
}).then(response => {
  const $ = cheerio.load(response.data);
  const rows = $('table tbody tr');
  
  console.log('Znaleziono wierszy:', rows.length);
  
  if (rows.length > 0) {
    const firstRow = $(rows[0]);
    console.log('\n=== Pierwszy wiersz ===');
    console.log('HTML:', firstRow.html().substring(0, 500));
    
    const numberCell = firstRow.find('td.number a');
    console.log('\nNumer:', numberCell.text().trim());
    console.log('Href:', numberCell.attr('href'));
  }
}).catch(err => console.error('Błąd:', err.message));
