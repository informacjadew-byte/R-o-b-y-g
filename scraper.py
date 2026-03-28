#!/usr/bin/env python3
"""
ROBYG Apartments Scraper - Wersja dla aplikacji webowej
"""

import requests
from bs4 import BeautifulSoup
import json
import re
from datetime import datetime
from typing import List, Dict

class ROBYGScraper:
    def __init__(self, base_url: str):
        self.base_url = base_url
        self.session = requests.Session()
        self.session.headers.update({
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
        })
    
    def get_metadata(self, soup: BeautifulSoup) -> Dict:
        module = soup.find('div', class_='module-properties-list')
        if not module:
            return {}
        
        return {
            'module_id': module.get('data-id'),
            'investment_id': module.get('data-investment-id'),
            'locale': module.get('data-locale'),
        }
    
    def get_filters_data(self, html: str) -> Dict:
        try:
            match = re.search(r"data-filters='({.*?})'", html, re.DOTALL)
            if match:
                return json.loads(match.group(1))
        except:
            pass
        return {}
    
    def parse_apartment(self, item: BeautifulSoup) -> Dict:
        apartment = {}
        
        data_url = item.get('data-url')
        if data_url:
            apartment['url'] = 'https://robyg.pl' + data_url
        
        number_link = item.find('a', href=re.compile(r'/katalog-mieszkan|/lokal/'))
        if number_link:
            apartment['number'] = number_link.text.strip()
        
        area_elem = item.find('div', class_='area-usable')
        if area_elem:
            area_text = area_elem.get_text(strip=True).replace('\xa0', '').replace(' ', '')
            match = re.search(r'([\d,\.]+)', area_text)
            if match:
                apartment['area_usable'] = float(match.group(1).replace(',', '.'))
        
        # Powierzchnie dodatkowe - wyodrębnij osobno każdy typ
        garden_area = None
        balcony_area = None
        terrace_area = None
        loggia_area = None
        
        areas_additional = item.find('div', class_='areas-additional')
        if areas_additional:
            for area_div in areas_additional.find_all('div'):
                text = area_div.get_text(strip=True)
                if 'Ogród' in text:
                    match = re.search(r'([0-9.]+)\s*m', text)
                    if match:
                        garden_area = float(match.group(1))
                elif 'Balkon' in text:
                    match = re.search(r'([0-9.]+)\s*m', text)
                    if match:
                        balcony_area = float(match.group(1))
                elif 'Taras' in text:
                    match = re.search(r'([0-9.]+)\s*m', text)
                    if match:
                        terrace_area = float(match.group(1))
                elif 'Loggia' in text:
                    match = re.search(r'([0-9.]+)\s*m', text)
                    if match:
                        loggia_area = float(match.group(1))
        
        apartment['garden_area'] = garden_area
        apartment['balcony_area'] = balcony_area
        apartment['terrace_area'] = terrace_area
        apartment['loggia_area'] = loggia_area
        
        floor_elem = item.find('div', class_='floor')
        if floor_elem:
            floor_text = floor_elem.get_text(strip=True)
            match = re.search(r'(\d+)', floor_text)
            if match:
                apartment['floor'] = int(match.group(1))
            elif 'parter' in floor_text.lower():
                apartment['floor'] = 0
        
        rooms_elem = item.find('div', class_='rooms')
        if rooms_elem:
            match = re.search(r'(\d+)', rooms_elem.get_text(strip=True))
            if match:
                apartment['rooms'] = int(match.group(1))
        
        data_status = item.get('data-status')
        if data_status:
            status_map = {'1': 'wolne', '2': 'rezerwacja', '3': 'dostępne', '4': 'sprzedane'}
            apartment['status'] = status_map.get(data_status, 'nieznany')
        
        price_elem = item.find('div', class_='price')
        if price_elem:
            price_text = price_elem.get_text(strip=True)
            
            total_match = re.search(r'([\d\s]+)[,.]\d{2}\s*zł', price_text)
            if total_match:
                price_str = total_match.group(1).replace(' ', '').replace(',', '')
                apartment['price_total'] = float(price_str)
            
            per_m2_match = re.search(r'([\d\s]+)[,.]\d{2}\s*zł/m', price_text)
            if per_m2_match:
                price_m2_str = per_m2_match.group(1).replace(' ', '').replace(',', '')
                apartment['price_per_m2'] = float(price_m2_str)
        
        # Najniższa cena z ostatnich 30 dni
        omnibus_elem = item.find('div', class_='price-omnibus')
        if omnibus_elem:
            omnibus_text = omnibus_elem.get_text(strip=True)
            omnibus_match = re.search(r'([\d\s]+)[,.]\d{2}\s*zł', omnibus_text)
            if omnibus_match:
                omnibus_price_str = omnibus_match.group(1).replace(' ', '').replace(',', '')
                apartment['price_lowest_30days'] = float(omnibus_price_str)
        
        return apartment
    
    def scrape_page(self, page: int = 1) -> tuple:
        """Scrape single page and return (apartments, has_more)"""
        if page == 1:
            url = self.base_url
        else:
            # Add pagination to URL
            separator = '/' if not self.base_url.endswith('/') else ''
            url = f"{self.base_url}{separator}page={page}/view=table"
        
        response = self.session.get(url, timeout=30)
        response.raise_for_status()
        
        soup = BeautifulSoup(response.content, 'html.parser')
        items = soup.find_all('div', class_='item', attrs={'data-url': True})
        
        apartments = []
        for item in items:
            apt = self.parse_apartment(item)
            if apt.get('number'):
                apt['scraped_at'] = datetime.now().isoformat()
                apartments.append(apt)
        
        # Check if there are more pages (if we got apartments, there might be more)
        has_more = len(apartments) >= 20
        
        return apartments, has_more, soup
    
    def scrape(self) -> Dict:
        try:
            all_apartments = []
            page = 1
            metadata = {}
            filters_data = {}
            
            while True:
                apartments, has_more, soup = self.scrape_page(page)
                
                if page == 1:
                    # Get metadata only from first page
                    metadata = self.get_metadata(soup)
                    response = self.session.get(self.base_url, timeout=30)
                    filters_data = self.get_filters_data(response.text)
                
                all_apartments.extend(apartments)
                
                if not has_more or len(apartments) == 0:
                    break
                
                page += 1
                
                # Safety limit to prevent infinite loops
                if page > 50:
                    break
            
            return {
                'success': True,
                'scraped_at': datetime.now().isoformat(),
                'url': self.base_url,
                'pages_scraped': page,
                'metadata': metadata,
                'filters_data': filters_data,
                'apartments': all_apartments,
                'count': len(all_apartments)
            }
        except Exception as e:
            return {
                'success': False,
                'error': str(e)
            }

if __name__ == '__main__':
    import sys
    url = sys.argv[1] if len(sys.argv) > 1 else 'https://robyg.pl/gdansk/inwestycje/nadmotlawie-apartments'
    scraper = ROBYGScraper(url)
    result = scraper.scrape()
    print(json.dumps(result, ensure_ascii=False, indent=2))
