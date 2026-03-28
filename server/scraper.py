#!/usr/bin/env python3
"""
ROBYG Apartments Scraper
========================
Profesjonalny skrypt do scrapowania szczegółowych danych mieszkań ze strony ROBYG.

Funkcje:
- Pobieranie listy wszystkich mieszkań z inwestycji
- Ekstrakcja szczegółowych danych każdego mieszkania
- Pobieranie danych JSON z atrybutu data-filters
- Eksport do JSON, CSV, Excel
- Obsługa błędów i retry
- Logowanie operacji
- Progress bar

Użycie:
    python robyg_apartments_scraper.py --url <URL> --output apartments.json
    python robyg_apartments_scraper.py --url <URL> --format csv --output apartments.csv
    python robyg_apartments_scraper.py --url <URL> --detailed

Autor: Analiza ROBYG API
Data: 2026-02-19
"""

import requests
from bs4 import BeautifulSoup
import json
import csv
import re
import logging
import argparse
from datetime import datetime
from typing import List, Dict, Optional
import time
from pathlib import Path

# Konfiguracja logowania
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(levelname)s - %(message)s',
    handlers=[
        logging.FileHandler('robyg_scraper.log'),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)


class ROBYGScraper:
    """Scraper do pobierania danych o mieszkaniach z ROBYG"""
    
    def __init__(self, base_url: str, delay: float = 1.0):
        """
        Inicjalizacja scrapera
        
        Args:
            base_url: URL strony z inwestycją
            delay: Opóźnienie między zapytaniami (w sekundach)
        """
        self.base_url = base_url
        self.delay = delay
        self.session = requests.Session()
        self.session.headers.update({
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'pl-PL,pl;q=0.9,en;q=0.8',
        })
        
    def _make_request(self, url: str, retries: int = 3) -> Optional[requests.Response]:
        """
        Wykonuje zapytanie HTTP z obsługą retry
        
        Args:
            url: URL do pobrania
            retries: Liczba prób w przypadku błędu
            
        Returns:
            Response object lub None w przypadku błędu
        """
        for attempt in range(retries):
            try:
                logger.info(f"Pobieranie: {url} (próba {attempt + 1}/{retries})")
                response = self.session.get(url, timeout=30)
                response.raise_for_status()
                time.sleep(self.delay)
                return response
            except requests.RequestException as e:
                logger.warning(f"Błąd podczas pobierania {url}: {e}")
                if attempt < retries - 1:
                    time.sleep(self.delay * 2)
                else:
                    logger.error(f"Nie udało się pobrać {url} po {retries} próbach")
                    return None
        return None
    
    def get_metadata(self, soup: BeautifulSoup) -> Dict:
        """
        Pobiera metadane z atrybutów data-*
        
        Args:
            soup: Obiekt BeautifulSoup
            
        Returns:
            Słownik z metadanymi
        """
        module = soup.find('div', class_='module-properties-list')
        if not module:
            logger.warning("Nie znaleziono module-properties-list")
            return {}
        
        metadata = {
            'module_id': module.get('data-id'),
            'investment_id': module.get('data-investment-id'),
            'locale': module.get('data-locale'),
            'type_id': module.get('data-type-id'),
            'view': module.get('data-view'),
        }
        
        logger.info(f"Pobrano metadane: Investment ID = {metadata.get('investment_id')}")
        return metadata
    
    def get_filters_data(self, html: str) -> Dict:
        """
        Ekstrahuje dane JSON z atrybutu data-filters
        
        Args:
            html: Kod HTML strony
            
        Returns:
            Słownik z danymi filtrów
        """
        try:
            match = re.search(r"data-filters='({.*?})'", html, re.DOTALL)
            if match:
                data = json.loads(match.group(1))
                logger.info(f"Pobrano dane filtrów: {len(data.get('branches', []))} branches")
                return data
            else:
                logger.warning("Nie znaleziono data-filters w HTML")
                return {}
        except json.JSONDecodeError as e:
            logger.error(f"Błąd parsowania JSON z data-filters: {e}")
            return {}
    
    def parse_apartment_basic(self, item: BeautifulSoup) -> Dict:
        """
        Parsuje podstawowe dane mieszkania z listy
        
        Args:
            item: Element HTML z danymi mieszkania
            
        Returns:
            Słownik z danymi mieszkania
        """
        apartment = {}
        
        # URL z atrybutu data-url
        data_url = item.get('data-url')
        if data_url:
            apartment['url'] = 'https://robyg.pl' + data_url if not data_url.startswith('http') else data_url
        
        # Numer mieszkania
        number_link = item.find('a', href=re.compile(r'/katalog-mieszkan|/lokal/'))
        if number_link:
            apartment['number'] = number_link.text.strip()
        
        # Powierzchnia użytkowa
        area_elem = item.find('div', class_='area-usable')
        if area_elem:
            area_text = area_elem.get_text(strip=True)
            # Usuwać spacje i znaleźć liczbę
            area_text = area_text.replace('\xa0', ' ').replace(' ', '')
            match = re.search(r'([\d,\.]+)', area_text)
            if match:
                area_str = match.group(1).replace(',', '.')
                apartment['area_usable'] = float(area_str)
        
        # Powierzchnie dodatkowe
        additional_areas = []
        areas_additional = item.find('div', class_='areas-additional')
        if areas_additional:
            for area_div in areas_additional.find_all('div'):
                text = area_div.get_text(strip=True)
                # Np. "Ogród 13.51 m²"
                match = re.search(r'(\w+)\s*([\d.]+)', text)
                if match:
                    additional_areas.append({
                        'type': match.group(1),
                        'area': float(match.group(2))
                    })
        apartment['additional_areas'] = additional_areas
        
        # Piętro
        floor_elem = item.find('div', class_='floor')
        if floor_elem:
            floor_text = floor_elem.get_text(strip=True)
            # Szukaj pierwszej liczby
            match = re.search(r'(\d+)', floor_text)
            if match:
                apartment['floor'] = int(match.group(1))
            else:
                # Jeśli nie ma liczby, może być "parter" = 0
                if 'parter' in floor_text.lower():
                    apartment['floor'] = 0
        
        # Liczba pokoi
        rooms_elem = item.find('div', class_='rooms')
        if rooms_elem:
            rooms_text = rooms_elem.get_text(strip=True)
            match = re.search(r'(\d+)', rooms_text)
            if match:
                apartment['rooms'] = int(match.group(1))
        
        # Status z atrybutu data-status
        data_status = item.get('data-status')
        if data_status:
            status_map = {'1': 'wolne', '2': 'rezerwacja', '3': 'dostępne', '4': 'sprzedane'}
            apartment['status_code'] = data_status
            apartment['status'] = status_map.get(data_status, 'nieznany')
        
        # Cena
        price_elem = item.find('div', class_='price')
        if price_elem:
            price_text = price_elem.get_text(strip=True)
            apartment['price_text'] = price_text
            
            # Cena całkowita
            total_match = re.search(r'([\d\s]+)[,.](\d{2})\s*zł', price_text)
            if total_match:
                price_str = total_match.group(1).replace(' ', '').replace(',', '')
                apartment['price_total'] = float(price_str)
            
            # Cena za m²
            per_m2_match = re.search(r'([\d\s]+)[,.](\d{2})\s*zł/m', price_text)
            if per_m2_match:
                price_m2_str = per_m2_match.group(1).replace(' ', '').replace(',', '')
                apartment['price_per_m2'] = float(price_m2_str)
        
        # Status (tekst)
        status_elem = item.find('div', class_='status')
        if status_elem:
            status_text = status_elem.get_text(strip=True).lower()
            if status_text and not apartment.get('status'):
                apartment['status'] = status_text
        
        # Promocje
        promo_elem = item.find('button', string=re.compile(r'promocje', re.I))
        apartment['has_promotion'] = promo_elem is not None
        
        return apartment
    
    def get_apartments_list(self) -> List[Dict]:
        """
        Pobiera listę wszystkich mieszkań z głównej strony
        
        Returns:
            Lista słowników z danymi mieszkań
        """
        logger.info(f"Rozpoczynam pobieranie listy mieszkań z: {self.base_url}")
        
        response = self._make_request(self.base_url)
        if not response:
            logger.error("Nie udało się pobrać strony głównej")
            return []
        
        soup = BeautifulSoup(response.content, 'html.parser')
        
        # Szukamy elementów z mieszkaniami
        # Struktura: <div class="item" data-url="...">
        items = soup.find_all('div', class_='item', attrs={'data-url': True})
        
        logger.info(f"Znaleziono {len(items)} elementów z mieszkaniami")
        
        apartments = []
        for idx, item in enumerate(items, 1):
            try:
                apartment = self.parse_apartment_basic(item)
                if apartment.get('number'):
                    apartment['scraped_at'] = datetime.now().isoformat()
                    apartments.append(apartment)
                    logger.debug(f"[{idx}/{len(items)}] Pobrano: {apartment.get('number')}")
            except Exception as e:
                logger.error(f"Błąd podczas parsowania mieszkania {idx}: {e}")
        
        logger.info(f"Pomyślnie pobrano {len(apartments)} mieszkań")
        return apartments
    
    def get_apartment_details(self, apartment_url: str) -> Dict:
        """
        Pobiera szczegółowe dane pojedynczego mieszkania
        
        Args:
            apartment_url: URL do strony szczegółów mieszkania
            
        Returns:
            Słownik ze szczegółowymi danymi
        """
        logger.info(f"Pobieranie szczegółów: {apartment_url}")
        
        response = self._make_request(apartment_url)
        if not response:
            return {}
        
        soup = BeautifulSoup(response.content, 'html.parser')
        details = {}
        
        # Opis
        description_elem = soup.find('div', class_=re.compile(r'description|content'))
        if description_elem:
            details['description'] = description_elem.get_text(strip=True)
        
        # Parametry techniczne
        params = {}
        param_rows = soup.find_all(['div', 'tr'], class_=re.compile(r'param|detail'))
        for row in param_rows:
            label = row.find(['span', 'th'], class_=re.compile(r'label|name'))
            value = row.find(['span', 'td'], class_=re.compile(r'value|data'))
            if label and value:
                params[label.get_text(strip=True)] = value.get_text(strip=True)
        details['parameters'] = params
        
        # Zdjęcia/wizualizacje
        images = []
        img_elements = soup.find_all('img', src=re.compile(r'jpg|jpeg|png|webp', re.I))
        for img in img_elements:
            src = img.get('src')
            if src and 'images/webpage' in src:
                if not src.startswith('http'):
                    src = 'https://robyg.pl' + src
                images.append(src)
        details['images'] = images[:10]  # Maksymalnie 10 zdjęć
        
        return details
    
    def scrape_all(self, include_details: bool = False) -> Dict:
        """
        Główna metoda - pobiera wszystkie dane
        
        Args:
            include_details: Czy pobierać szczegóły każdego mieszkania
            
        Returns:
            Słownik z kompletnymi danymi
        """
        logger.info("=" * 60)
        logger.info("Rozpoczynam scraping ROBYG")
        logger.info("=" * 60)
        
        # Pobierz stronę główną
        response = self._make_request(self.base_url)
        if not response:
            return {}
        
        soup = BeautifulSoup(response.content, 'html.parser')
        html = response.text
        
        # Zbierz wszystkie dane
        result = {
            'scraped_at': datetime.now().isoformat(),
            'url': self.base_url,
            'metadata': self.get_metadata(soup),
            'filters_data': self.get_filters_data(html),
            'apartments': self.get_apartments_list(),
        }
        
        # Pobierz szczegóły jeśli wymagane
        if include_details:
            logger.info("Pobieranie szczegółowych danych mieszkań...")
            for idx, apartment in enumerate(result['apartments'], 1):
                if apartment.get('url'):
                    logger.info(f"[{idx}/{len(result['apartments'])}] Szczegóły: {apartment['number']}")
                    details = self.get_apartment_details(apartment['url'])
                    apartment['details'] = details
        
        logger.info("=" * 60)
        logger.info(f"Scraping zakończony! Pobrano {len(result['apartments'])} mieszkań")
        logger.info("=" * 60)
        
        return result
    
    def export_json(self, data: Dict, filepath: str):
        """Eksportuje dane do JSON"""
        logger.info(f"Zapisywanie do JSON: {filepath}")
        with open(filepath, 'w', encoding='utf-8') as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
        logger.info(f"✓ Zapisano: {filepath}")
    
    def export_csv(self, data: Dict, filepath: str):
        """Eksportuje dane do CSV"""
        logger.info(f"Zapisywanie do CSV: {filepath}")
        
        apartments = data.get('apartments', [])
        if not apartments:
            logger.warning("Brak mieszkań do eksportu")
            return
        
        # Przygotuj nagłówki
        fieldnames = [
            'number', 'area_usable', 'floor', 'rooms', 
            'price_total', 'price_per_m2', 'status', 
            'has_promotion', 'url', 'scraped_at'
        ]
        
        with open(filepath, 'w', encoding='utf-8', newline='') as f:
            writer = csv.DictWriter(f, fieldnames=fieldnames, extrasaction='ignore')
            writer.writeheader()
            
            for apt in apartments:
                # Dodaj powierzchnie dodatkowe jako string
                if apt.get('additional_areas'):
                    areas_str = '; '.join([f"{a['type']}: {a['area']}m²" for a in apt['additional_areas']])
                    apt['additional_areas_text'] = areas_str
                
                writer.writerow(apt)
        
        logger.info(f"✓ Zapisano: {filepath}")
    
    def export_excel(self, data: Dict, filepath: str):
        """Eksportuje dane do Excel"""
        try:
            import openpyxl
            from openpyxl.styles import Font, PatternFill
        except ImportError:
            logger.error("Brak biblioteki openpyxl. Zainstaluj: pip install openpyxl")
            return
        
        logger.info(f"Zapisywanie do Excel: {filepath}")
        
        wb = openpyxl.Workbook()
        
        # Arkusz 1: Mieszkania
        ws_apartments = wb.active
        ws_apartments.title = "Mieszkania"
        
        # Nagłówki
        headers = [
            'Numer', 'Powierzchnia [m²]', 'Piętro', 'Pokoje', 
            'Cena [zł]', 'Cena/m² [zł]', 'Status', 'Promocja', 'URL'
        ]
        ws_apartments.append(headers)
        
        # Formatowanie nagłówków
        header_fill = PatternFill(start_color="366092", end_color="366092", fill_type="solid")
        header_font = Font(bold=True, color="FFFFFF")
        for cell in ws_apartments[1]:
            cell.fill = header_fill
            cell.font = header_font
        
        # Dane
        for apt in data.get('apartments', []):
            ws_apartments.append([
                apt.get('number'),
                apt.get('area_usable'),
                apt.get('floor'),
                apt.get('rooms'),
                apt.get('price_total'),
                apt.get('price_per_m2'),
                apt.get('status'),
                'Tak' if apt.get('has_promotion') else 'Nie',
                apt.get('url')
            ])
        
        # Arkusz 2: Metadane
        ws_meta = wb.create_sheet("Metadane")
        metadata = data.get('metadata', {})
        ws_meta.append(['Klucz', 'Wartość'])
        for key, value in metadata.items():
            ws_meta.append([key, value])
        
        wb.save(filepath)
        logger.info(f"✓ Zapisano: {filepath}")


def main():
    """Główna funkcja programu"""
    parser = argparse.ArgumentParser(
        description='Scraper danych mieszkań z ROBYG',
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog="""
Przykłady użycia:
  %(prog)s --url "https://robyg.pl/gdansk/inwestycje/nadmotlawie-apartments"
  %(prog)s --url "https://robyg.pl/gdansk/inwestycje/nadmotlawie-apartments" --format csv
  %(prog)s --url "https://robyg.pl/gdansk/inwestycje/nadmotlawie-apartments" --detailed
  %(prog)s --url "https://robyg.pl/gdansk/inwestycje/nadmotlawie-apartments" --format excel --output dane.xlsx
        """
    )
    
    parser.add_argument(
        '--url',
        type=str,
        default='https://robyg.pl/gdansk/inwestycje/nadmotlawie-apartments',
        help='URL strony z inwestycją'
    )
    
    parser.add_argument(
        '--format',
        choices=['json', 'csv', 'excel'],
        default='json',
        help='Format wyjściowy (domyślnie: json)'
    )
    
    parser.add_argument(
        '--output',
        type=str,
        help='Ścieżka do pliku wyjściowego (domyślnie: robyg_apartments_TIMESTAMP.FORMAT)'
    )
    
    parser.add_argument(
        '--detailed',
        action='store_true',
        help='Pobierz szczegółowe dane każdego mieszkania (wolniejsze)'
    )
    
    parser.add_argument(
        '--delay',
        type=float,
        default=1.0,
        help='Opóźnienie między zapytaniami w sekundach (domyślnie: 1.0)'
    )
    
    args = parser.parse_args()
    
    # Utwórz scraper
    scraper = ROBYGScraper(args.url, delay=args.delay)
    
    # Pobierz dane
    data = scraper.scrape_all(include_details=args.detailed)
    
    if not data:
        logger.error("Nie udało się pobrać danych")
        return
    
    # Określ nazwę pliku wyjściowego
    if args.output:
        output_file = args.output
    else:
        timestamp = datetime.now().strftime('%Y%m%d_%H%M%S')
        extensions = {'json': 'json', 'csv': 'csv', 'excel': 'xlsx'}
        output_file = f"robyg_apartments_{timestamp}.{extensions[args.format]}"
    
    # Eksportuj dane
    if args.format == 'json':
        scraper.export_json(data, output_file)
    elif args.format == 'csv':
        scraper.export_csv(data, output_file)
    elif args.format == 'excel':
        scraper.export_excel(data, output_file)
    
    # Podsumowanie
    print("\n" + "=" * 60)
    print("PODSUMOWANIE")
    print("=" * 60)
    print(f"URL:              {args.url}")
    print(f"Pobrano mieszkań: {len(data.get('apartments', []))}")
    print(f"Format:           {args.format}")
    print(f"Plik wyjściowy:   {output_file}")
    print(f"Szczegóły:        {'Tak' if args.detailed else 'Nie'}")
    print("=" * 60)


if __name__ == '__main__':
    main()
