# 🚀 Instrukcja Wdrażania na Railway

## Wymagania

- Konto na [Railway.app](https://railway.app)
- Repozytorium GitHub (publiczne lub prywatne)
- Zmienne środowiskowe (patrz poniżej)

---

## 📋 Kroki Wdrażania

### 1. Przygotuj Repozytorium GitHub

```bash
# Jeśli nie masz jeszcze repo
git init
git add .
git commit -m "Initial commit - ROBYG Scraper with code-based authentication"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/robyg-scraper-web.git
git push -u origin main
```

### 2. Zaloguj się na Railway

Przejdź na [railway.app](https://railway.app) i zaloguj się.

### 3. Utwórz Nowy Projekt

1. Kliknij **"New Project"**
2. Wybierz **"Deploy from GitHub"**
3. Autoryzuj GitHub i wybierz repozytorium `robyg-scraper-web`
4. Railway automatycznie wykryje Node.js i zainstaluje zależności

### 4. Skonfiguruj Zmienne Środowiskowe

W Railway, przejdź do **Variables** i dodaj:

```
DATABASE_URL=mysql://user:password@host:port/database
JWT_SECRET=twoj_tajny_klucz_jwt_min_32_znaki
SCRAPER_PASSWORD=twoj_kod_dostepu_do_aplikacji
GMAIL_USER=twoj_email@gmail.com
GMAIL_APP_PASSWORD=haslo_aplikacji_gmail
NODE_ENV=production
```

**Gdzie zdobyć zmienne:**

- **DATABASE_URL** - Utwórz MySQL na Railway (+ MySQL plugin)
- **JWT_SECRET** - Wygeneruj losowy string (min 32 znaki)
- **SCRAPER_PASSWORD** - Ustaw silny kod dostępu
- **GMAIL_USER** - Twój email Gmail
- **GMAIL_APP_PASSWORD** - Wygeneruj w [Google Account Settings](https://myaccount.google.com/apppasswords)

### 5. Dodaj MySQL Database

1. W Railway, kliknij **"+ Add"**
2. Wybierz **"MySQL"**
3. Railway automatycznie wygeneruje `DATABASE_URL`
4. Skopiuj `DATABASE_URL` do zmiennych środowiskowych

### 6. Skonfiguruj Build & Start Commands

Railway powinien automatycznie wykryć:
- **Build:** `pnpm install && pnpm build`
- **Start:** `node dist/index.js`

Jeśli nie, dodaj do `package.json`:

```json
{
  "scripts": {
    "build": "vite build && esbuild server/_core/index.ts --platform=node --packages=external --bundle --format=esm --outdir=dist",
    "start": "node dist/index.js"
  }
}
```

### 7. Deploy

Railway automatycznie deployuje po push'u do `main`. Możesz też kliknąć **"Deploy"** ręcznie.

---

## 🔐 Zmienne Środowiskowe - Szczegóły

### DATABASE_URL

Format: `mysql://username:password@host:port/database`

Przykład:
```
mysql://root:password123@mysql.railway.internal:3306/robyg_db
```

### SCRAPER_PASSWORD

Kod dostępu do aplikacji. Użytkownik będzie musiał wpisać ten kod w formularzu logowania.

Rekomendacja: Silny kod, np. `Robyg2024!Scraper#Secure`

### GMAIL_APP_PASSWORD

1. Przejdź na [myaccount.google.com/apppasswords](https://myaccount.google.com/apppasswords)
2. Wybierz **Mail** i **Windows Computer** (lub inne urządzenie)
3. Google wygeneruje 16-znakowe hasło
4. Skopiuj to hasło do `GMAIL_APP_PASSWORD`

---

## ✅ Weryfikacja Wdrażania

Po wdrażaniu, sprawdź:

1. **Czy aplikacja się startuje?**
   - Przejdź do URL aplikacji na Railway
   - Powinna wyświetlić się strona logowania

2. **Czy logowanie działa?**
   - Wpisz kod dostępu (wartość z `SCRAPER_PASSWORD`)
   - Kliknij "Zaloguj się"
   - Powinna wyświetlić się strona główna scraper'a

3. **Czy scraper działa?**
   - Wpisz URL inwestycji ROBYG
   - Kliknij "Pobierz ofertę"
   - Powinna wyświetlić się lista mieszkań

4. **Czy scheduler wysyła emaile?**
   - Ustaw zaplanowany email na konkretny czas
   - Czekaj na zaplanowaną godzinę
   - Email powinien przybyć na skonfigurowany adres

---

## 🐛 Troubleshooting

### "Build failed"

```
Error: Cannot find module 'exceljs'
```

Rozwiązanie: Uruchom `pnpm install` lokalnie i wrzuć `pnpm-lock.yaml` na GitHub.

### "Database connection failed"

```
Error: connect ECONNREFUSED
```

Rozwiązanie: Sprawdź czy `DATABASE_URL` jest poprawny. Railway MySQL powinien być dostępny wewnętrznie.

### "Gmail authentication failed"

```
Error: Invalid login credentials
```

Rozwiązanie: 
1. Sprawdź czy `GMAIL_USER` i `GMAIL_APP_PASSWORD` są poprawne
2. Wygeneruj nowe hasło aplikacji w Google Account Settings
3. Upewnij się, że 2FA jest włączone na Gmail

### "Scheduler nie wysyła emaili"

Sprawdź:
1. Czy `isScheduled: true` dla inwestycji
2. Czy `scheduledTime` pasuje do aktualnego czasu
3. Czy `recipientEmail` jest poprawny
4. Sprawdź logi Railway (kliknij projekt → Logs)

---

## 📊 Monitoring

W Railway możesz monitorować:

1. **Logs** - Kliknij projekt → Logs (szukaj `[Scheduler]` i `[Email]`)
2. **Metrics** - CPU, Memory, Network usage
3. **Database** - Liczba rekordów, rozmiar bazy

---

## 🔄 Aktualizacja Aplikacji

Aby zaktualizować aplikację:

1. Zrób zmiany lokalnie
2. Commit i push na GitHub:
   ```bash
   git add .
   git commit -m "Update: [opis zmian]"
   git push origin main
   ```
3. Railway automatycznie deployuje nową wersję

---

## 💾 Backup Bazy Danych

Railway automatycznie tworzy backupy MySQL. Aby pobrać backup:

1. W Railway, kliknij MySQL plugin
2. Kliknij **"Backups"**
3. Pobierz najnowszy backup

---

## 🎯 Checklist Przed Produkcją

- [ ] `SCRAPER_PASSWORD` to silny kod (nie `scraper123`)
- [ ] `JWT_SECRET` to losowy string min 32 znaki
- [ ] `GMAIL_APP_PASSWORD` to hasło aplikacji (nie główne hasło Gmail)
- [ ] `DATABASE_URL` wskazuje na Railway MySQL
- [ ] Aplikacja się startuje bez błędów
- [ ] Logowanie działa z kodem dostępu
- [ ] Scraper pobiera dane
- [ ] Scheduler wysyła emaile

---

## 📞 Wsparcie

Jeśli coś nie działa:

1. Sprawdź logi Railway (Logs tab)
2. Sprawdź zmienne środowiskowe (Variables tab)
3. Sprawdź czy MySQL jest uruchomiony
4. Spróbuj redeploy'u (kliknij projekt → Deploy)

---

**Wersja:** 1.0  
**Data:** 2026-03-29  
**Aplikacja:** ROBYG Scraper Web (Code-based Authentication)
