# Project TODO

## Completed
- [x] Zintegrować scraper z tRPC backend
- [x] Przywrócić działanie aplikacji po upgrade
- [x] Dodać endpoint scrapowania w routers.ts
- [x] Zaktualizować frontend do używania tRPC zamiast fetch
- [x] Naprawić scraper TypeScript - zwraca 0 mieszkań zamiast 321
- [x] Zweryfikować selektory HTML dla struktury tabeli
- [x] Przetestować paginację (17 stron)
- [x] Zapisać checkpoint po naprawie

## Completed (PDF Feature)
- [x] Pobieranie planów mieszkań (PDF) z ROBYG - axios scraper
- [x] Zapisywanie linków PDF w bazie danych
- [x] Dodanie kolumny "Plan PDF" w Excel z klikalnymi hiperlinkami
- [x] Filtrowanie - pobieranie PDF tylko dla dostępnych i zarezerwowanych mieszkań

## Completed (Parkingowe i Komórki)
- [x] Analiza struktury HTML dla parkingów i komórek
- [x] Dodanie tabel w bazie danych (parkingSpaces, storageUnits)
- [x] Rozszerzenie scrapera (scrapeParkingSpaces, scrapeStorageUnits)
- [x] Dodanie procedur tRPC (scrapeParkings, scrapeStorages)
- [x] Dodanie filtrów i tabel w UI
- [x] Testowanie - wszystko działa! (20 parkingów, 20 komórek)


## Completed (Authentication)
- [x] Dodanie procedur tRPC dla autentykacji (login, logout, isAuthenticated)
- [x] Ustawienie zmiennej środowiskowej SCRAPER_PASSWORD na "1964"
- [x] Dodanie formularza logowania w Home.tsx
- [x] Implementacja state management dla autentykacji
- [x] Dodanie przycisków logowania/wylogowania
- [x] Napisanie testów autentykacji (5 testów - wszystkie przeszły)
- [x] Testowanie pełnego przepływu logowania w przeglądarce


## Completed (Change Password Feature)
- [x] Dodanie procedury tRPC changePassword
- [x] Implementacja UI dialogu zmiany hasła
- [x] Zmiana tytułu z "ROBYG Scraper" na "ROBYG"
- [x] Zmiana tekstu przy logowaniu (usunięcie słowa "scraper")
- [x] Testowanie zmiany hasła - wszystkie scenariusze przeszły


## Completed (Daily Email Reports)
- [x] Dodanie kolumn do bazy danych (scheduledTime, recipientEmail, isScheduled)
- [x] Integracja Gmail SMTP (anatolisawczuk22@gmail.com)
- [x] Procedury tRPC dla harmonogramu wysyłki
- [x] UI do zarządzania harmonogramem wysyłki (dialog z godziną i emailem)
- [x] Implementacja cron job'a (node-cron, sprawdza co minutę)
- [x] emailService.ts - wysyłanie emaili przez Gmail
- [x] scheduler.ts - automatyczne wysyłanie o ustawionej godzinie
- [x] Archiwum wygenerowanych ceników (tabela email_reports)


## Completed (Instant Send Feature)
- [x] Dodanie procedury tRPC sendEmailNow do natychmiastowego wysyłania
- [x] Dodanie przycisku "Wyślij teraz" w dialogu harmonogramu
- [x] Naprawienie błędów w emailService.ts i scheduler.ts


## In Progress (Email Logic Refactoring)
- [x] Zmienić logikę wysyłki email zaplanowanej - korzystać z tej samej logiki co przyciski na panelu
- [x] Email wysyłać 2 pliki: Aktualizacja Cennika (41 kolumn) + Promocje (8 kolumn)
- [x] Pliki w emailu mają tę samą nazwę co pobierane z przycisków (NazwaInwestycji_YYYY-MM-DD_HH-mm-ss.xlsx i NazwaInwestycji_YYYY-MM-DD_HH-mm-ss_promocje.xlsx)
- [x] Refaktoryzować funkcje generowania Excel aby były wspólne dla panelu i emaila


## Bug Fix (Building Rule for Rytm Mokotów)
- [x] Sprawdzić buildingRule dla "Rytm Mokotów" w bazie danych (ustawiony na slash_2 - prawidłowo)
- [x] Naprawić funkcję extractBuilding w emailService - slash_2 powinno zwracać parts[1] zamiast parts.slice(0, 2).join('/')
- [x] Przetestować pobieranie pliku z prawidłowym budynkiem


## Bug Fix (Harmonogram wysyłki - niekompletna oferta)
- [x] Znaleźć gdzie harmonogram ma limit na liczbę wierszy lub timeout
- [x] Sprawdzić funkcję scraping'u - czy ma limit pobierania (znaleziono: hasMore: apartments.length >= 20)
- [x] Naprawic harmonogram aby pobierał pełną ofertę - zmieniono hasMore na apartments.length > 0
- [x] Przetestować harmonogram - powinien wysyłać identyczne dane co "Wyślij teraz"
