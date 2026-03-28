# ROBYG Scraper - Instrukcja użytkowania

## 🌐 Link do aplikacji

**Aplikacja webowa:** https://3000-iehcmywapp8l704du6auz-2677575b.us2.manus.computer

## 📖 Jak używać

### 1. Otwórz aplikację
Kliknij w link powyżej, aby otworzyć aplikację w przeglądarce.

### 2. Wybierz inwestycję ROBYG
- W polu "URL Inwestycji" wpisz lub wklej link do inwestycji ROBYG
- Przykład: `https://robyg.pl/gdansk/inwestycje/nadmotlawie-apartments`
- Możesz wybrać dowolną inwestycję z całej Polski!

### 3. Pobierz dane
- Kliknij przycisk **"Pobierz ofertę"**
- Aplikacja automatycznie pobierze wszystkie dostępne mieszkania
- Zobaczysz statystyki: liczba mieszkań, średnia cena, średnia powierzchnia

### 4. Eksportuj dane
Po pobraniu danych możesz je wyeksportować w dwóch formatach:
- **JSON** - pełne dane strukturalne (idealny do dalszej obróbki)
- **CSV** - tabela do otwarcia w Excel

## 📊 Jakie dane są pobierane?

Dla każdego mieszkania:
- ✅ Numer mieszkania (np. J.0M03)
- ✅ Powierzchnia użytkowa (m²)
- ✅ Liczba pokoi
- ✅ Piętro
- ✅ Cena całkowita (zł)
- ✅ Cena za m² (zł)
- ✅ Status (dostępne/rezerwacja/sprzedane)
- ✅ Link do szczegółów mieszkania
- ✅ Powierzchnie dodatkowe (ogród, taras, balkon, loggia)

## 🎯 Przykłady użycia

### Gdańsk - Nadmotławie Apartments
```
https://robyg.pl/gdansk/inwestycje/nadmotlawie-apartments
```

### Warszawa - przykładowa inwestycja
```
https://robyg.pl/warszawa/inwestycje/nazwa-inwestycji
```

### Kraków - przykładowa inwestycja
```
https://robyg.pl/krakow/inwestycje/nazwa-inwestycji
```

## 💡 Wskazówki

1. **Sprawdź URL** - upewnij się, że link zaczyna się od `https://robyg.pl/`
2. **Poczekaj chwilę** - pobieranie danych może zająć kilka sekund
3. **Sprawdź tabelę** - wszystkie mieszkania są wyświetlone w przejrzystej tabeli
4. **Kliknij numer mieszkania** - aby otworzyć szczegóły na stronie ROBYG

## 🔧 Techniczne

### Architektura
- **Frontend:** React + TypeScript + Tailwind CSS
- **Backend:** Python Flask + BeautifulSoup
- **Scraping:** Automatyczne parsowanie HTML

### Funkcje
- ✅ Responsywny design (działa na telefonie i komputerze)
- ✅ Statystyki w czasie rzeczywistym
- ✅ Eksport do wielu formatów
- ✅ Podgląd wszystkich mieszkań w tabeli
- ✅ Linki bezpośrednie do ROBYG

## ⚠️ Uwagi prawne

1. **Regulamin ROBYG** - sprawdź regulamin serwisu przed użyciem
2. **Użytek osobisty** - dane przeznaczone do celów informacyjnych
3. **Częstotliwość** - nie nadużywaj scrapowania (używaj z umiarem)
4. **Prawa autorskie** - dane mogą być chronione prawami autorskimi

## 🆘 Problemy?

### "Nie można połączyć się z API"
- Sprawdź połączenie internetowe
- Odśwież stronę (F5)
- Spróbuj ponownie za chwilę

### "Błąd podczas scrapowania"
- Sprawdź czy URL jest poprawny
- Upewnij się, że strona ROBYG jest dostępna
- Spróbuj innej inwestycji

### "Pobrano 0 mieszkań"
- Możliwe, że struktura strony się zmieniła
- Sprawdź czy na stronie ROBYG są mieszkania
- Zgłoś problem

## 📞 Kontakt

W razie problemów lub pytań:
- Sprawdź logi w konsoli przeglądarki (F12)
- Sprawdź czy API Flask działa (port 5000)

---

**Wersja:** 1.0  
**Data:** 2026-02-19  
**Autor:** ROBYG Scraper Web App
