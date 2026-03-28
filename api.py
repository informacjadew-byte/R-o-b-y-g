#!/usr/bin/env python3
"""
API endpoint dla ROBYG Scraper
"""

from flask import Flask, request, jsonify, send_file
from flask_cors import CORS
from scraper import ROBYGScraper
import csv
import io
import json
import pandas as pd

app = Flask(__name__)
CORS(app)

@app.route('/api/scrape', methods=['POST'])
def scrape():
    data = request.get_json()
    url = data.get('url')
    
    if not url:
        return jsonify({'error': 'URL is required'}), 400
    
    scraper = ROBYGScraper(url)
    result = scraper.scrape()
    
    return jsonify(result)

@app.route('/api/export/csv', methods=['POST'])
def export_csv():
    data = request.get_json()
    apartments = data.get('apartments', [])
    
    output = io.StringIO()
    if apartments:
        fieldnames = ['number', 'area_usable', 'floor', 'rooms', 'price_total', 'price_per_m2', 'status', 'url']
        writer = csv.DictWriter(output, fieldnames=fieldnames)
        writer.writeheader()
        
        for apt in apartments:
            row = {k: apt.get(k, '') for k in fieldnames}
            writer.writerow(row)
    
    output.seek(0)
    return send_file(
        io.BytesIO(output.getvalue().encode('utf-8')),
        mimetype='text/csv',
        as_attachment=True,
        download_name='robyg_mieszkania.csv'
    )

@app.route('/api/export/excel', methods=['POST'])
def export_excel():
    data = request.get_json()
    apartments = data.get('apartments', [])
    
    # Filtruj tylko dostępne i zarezerwowane
    filtered_apartments = [
        apt for apt in apartments 
        if apt.get('status') in ['dostępne', 'rezerwacja', 'wolne']
    ]
    
    # Twórz DataFrame
    if not filtered_apartments:
        return jsonify({'error': 'Brak mieszkań do eksportu'}), 400
    
    df = pd.DataFrame(filtered_apartments)
    
    # Wyodrębnij budynek z numeru (np. "J.0M03" -> "J", "I.1M10" -> "I")
    df['building'] = df['number'].str.extract(r'^([A-Z]+)\.')
    
    # Pobierz nazwę inwestycji z metadanych
    investment_name = data.get('metadata', {}).get('investment_name', 'ROBYG')
    df['investment'] = investment_name
    
    # Stwórz nowy DataFrame z kolumnami w odpowiedniej kolejności
    # Kolejność: Inwestycja, Budynek, Lokal, Powierzchnia, Piętro, Pokoje, Rzut lokalu (pusty), Cena, Status, Najniższa cena 30 dni, Ogrody/Balkony/Tarasy/Loggie
    result_df = pd.DataFrame({
        'Inwestycja': df['investment'],
        'Budynek': df['building'],
        'Lokal': df['number'],
        'Powierzchnia': df['area_usable'],
        'Piętro': df['floor'],
        'Pokoje': df['rooms'],
        'Rzut lokalu': '',  # Puste pole
        'Cena': df['price_total'],
        'Status': df['status'],
        'Najniższa cena 30 dni': df.get('price_lowest_30days', None),
        'Ogródek metraż': df.get('garden_area', None),
        'Balkon metraż': df.get('balcony_area', None),
        'Taras metraż': df.get('terrace_area', None),
        'Loggia metraż': df.get('loggia_area', None)
    })
    
    df = result_df
    
    # Zapisz do Excel
    output = io.BytesIO()
    with pd.ExcelWriter(output, engine='openpyxl') as writer:
        df.to_excel(writer, index=False, sheet_name='Mieszkania')
        
        # Formatowanie
        worksheet = writer.sheets['Mieszkania']
        for column in worksheet.columns:
            max_length = 0
            column_letter = column[0].column_letter
            for cell in column:
                try:
                    if len(str(cell.value)) > max_length:
                        max_length = len(str(cell.value))
                except:
                    pass
            adjusted_width = min(max_length + 2, 50)
            worksheet.column_dimensions[column_letter].width = adjusted_width
    
    output.seek(0)
    return send_file(
        output,
        mimetype='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        as_attachment=True,
        download_name='robyg_mieszkania_dostepne.xlsx'
    )

@app.route('/api/export/json', methods=['POST'])
def export_json():
    data = request.get_json()
    
    output = json.dumps(data, ensure_ascii=False, indent=2)
    
    return send_file(
        io.BytesIO(output.encode('utf-8')),
        mimetype='application/json',
        as_attachment=True,
        download_name='robyg_mieszkania.json'
    )

if __name__ == '__main__':
    app.run(host='0.0.0.0', port=5000, debug=True)
