import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { startScheduler } from "../scheduler";
import authRoutes from "../authRoutes";

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  // OAuth callback under /api/oauth/callback
  registerOAuthRoutes(app);
  // Auth routes for code verification
  app.use("/api/auth", authRoutes);
  // Building rule extraction function
  const extractBuilding = (number: string, rule: string): string => {
    if (!number || !rule) return number;
    
    if (rule.startsWith('dot_')) {
      const dotIndex = parseInt(rule.split('_')[1]);
      const parts = number.split('.');
      if (dotIndex === 1) return parts[0];
      if (dotIndex === 2) return parts.slice(0, 2).join('.');
      if (dotIndex === 3) return parts.slice(0, 3).join('.');
    } else if (rule.startsWith('slash_')) {
      const slashIndex = parseInt(rule.split('_')[1]);
      const parts = number.split('/');
      if (slashIndex >= 1 && slashIndex <= 5) {
        return parts[slashIndex - 1] || '';
      }
    }
    return number;
  };

  // Excel export endpoint
  app.post("/api/export/excel", async (req, res) => {
    try {
      const ExcelJS = await import('exceljs');
      const { apartments, metadata, investmentUrl, parkings, storages } = req.body;
      const { getDb, getSavedInvestments } = await import('../db');
      const { apartments: apartmentsTable } = await import('../../drizzle/schema');
      const { eq } = await import('drizzle-orm');
      
      if (!apartments || !Array.isArray(apartments)) {
        return res.status(400).json({ error: 'Invalid data' });
      }
      
      // Filter only dostępne and zarezerwowane
      const filtered = apartments.filter((apt: any) => 
        apt.status === 'dostępne' || apt.status === 'zarezerwowane'
      );
      
      // Create workbook
      const workbook = new ExcelJS.default.Workbook();
      const apartmentsSheet = workbook.addWorksheet('Mieszkania');
      const parkingsSheet = workbook.addWorksheet('Parkingowe');
      const storagesSheet = workbook.addWorksheet('Komórki');
      
      // Mieszkania sheet
      const worksheet = apartmentsSheet;
      
      // Define columns
      worksheet.columns = [
        { header: 'Inwestycja', key: 'investment', width: 30 },
        { header: 'Budynek', key: 'building', width: 10 },
        { header: 'Lokal', key: 'number', width: 15 },
        { header: 'Powierzchnia', key: 'area', width: 15 },
        { header: 'Piętro', key: 'floor', width: 10 },
        { header: 'Pokoje', key: 'rooms', width: 10 },
        { header: 'Rzut lokalu', key: 'layout', width: 15 },
        { header: 'Cena', key: 'price', width: 15 },
        { header: 'Status', key: 'status', width: 15 },
        { header: 'Najniższa cena 30 dni', key: 'price_lowest', width: 20 },
        { header: 'Cena promocyjna', key: 'price_promotional', width: 20 },
        { header: 'Ogródek metraż', key: 'garden', width: 15 },
        { header: 'Balkon metraż', key: 'balcony', width: 15 },
        { header: 'Taras metraż', key: 'terrace', width: 15 },
        { header: 'Loggia metraż', key: 'loggia', width: 15 },
        { header: 'Plan PDF', key: 'pdfUrl', width: 60 },
      ];
      
      // Pobierz linki PDF z bazy danych
      const db = await getDb();
      const pdfMap = new Map<string, string>();
      
      if (db) {
        for (const apt of filtered) {
          const result = await db.select()
            .from(apartmentsTable)
            .where(eq(apartmentsTable.number, apt.number))
            .limit(1);
          
          if (result.length > 0 && result[0].pdfUrl) {
            pdfMap.set(apt.number, result[0].pdfUrl);
          }
        }
      }
      
      // Sprawdź czy inwestycja jest zapisana
      let investmentName = metadata?.title || '';
      let buildingRule = 'dot_1'; // Domyślna reguła
      
      if (investmentUrl && db) {
        // Pobierz wszystkie inwestycje z bazy (szukamy po URL)
        const { savedInvestments: savedInvestmentsTable } = await import('../../drizzle/schema');
        const allSaved = await db.select().from(savedInvestmentsTable);
        const saved = allSaved.find((inv: any) => inv.url === investmentUrl);
        if (saved) {
          investmentName = saved.name;
          buildingRule = saved.buildingRule || 'dot_1';
        }
      }
      
      // Add data
      filtered.forEach((apt: any, index: number) => {
        // Extract building using rule
        const building = extractBuilding(apt.number, buildingRule);
        const pdfUrl = pdfMap.get(apt.number) || '';
        
        // Jeśli obie ceny istnieją, price_lowest_30days to cena katalogowa, price_total to promocyjna
        const pricePromotional = apt.price_lowest_30days && apt.price_total 
          ? apt.price_total 
          : '';
        
        // Cena główna: jeśli obie ceny, to price_lowest_30days, inaczej price_total
        const mainPrice = apt.price_lowest_30days && apt.price_total 
          ? apt.price_lowest_30days 
          : apt.price_total;
        
        const row = worksheet.addRow({
          investment: investmentName,
          building,
          number: apt.number,
          area: apt.area_usable,
          floor: apt.floor,
          rooms: apt.rooms,
          layout: '', // Empty as per requirements
          price: mainPrice,
          status: apt.status,
          price_lowest: apt.price_lowest_30days || '',
          price_promotional: pricePromotional,
          garden: apt.garden_area || '',
          balcony: apt.balcony_area || '',
          terrace: apt.terrace_area || '',
          loggia: apt.loggia_area || '',
          pdfUrl: pdfUrl,
        });
        
        // Dodaj hiperlink do kolumny PDF
        if (pdfUrl) {
          const pdfCell = row.getCell('pdfUrl');
          pdfCell.value = {
            text: pdfUrl,
            hyperlink: pdfUrl,
          };
          pdfCell.font = { color: { argb: 'FF0000FF' }, underline: true };
        }
      });
      
      // Parkingowe sheet
      parkingsSheet.columns = [
        { header: 'Inwestycja', key: 'investment', width: 30 },
        { header: 'Numer', key: 'number', width: 15 },
        { header: 'Cena', key: 'price', width: 15 },
        { header: 'Status', key: 'status', width: 15 },
      ];
      
      const filteredParkings = (parkings || []).filter((p: any) => 
        p.status === 'dostępne' || p.status === 'zarezerwowane'
      );
      
      filteredParkings.forEach((parking: any) => {
        parkingsSheet.addRow({
          investment: investmentName,
          number: parking.number,
          price: parking.price_total,
          status: parking.status,
        });
      });
      
      // Komórki sheet
      storagesSheet.columns = [
        { header: 'Inwestycja', key: 'investment', width: 30 },
        { header: 'Numer', key: 'number', width: 15 },
        { header: 'Powierzchnia', key: 'area', width: 15 },
        { header: 'Cena', key: 'price', width: 15 },
        { header: 'Cena/m²', key: 'pricePerM2', width: 15 },
        { header: 'Status', key: 'status', width: 15 },
      ];
      
      const filteredStorages = (storages || []).filter((s: any) => 
        s.status === 'dostępne' || s.status === 'zarezerwowane'
      );
      
      filteredStorages.forEach((storage: any) => {
        storagesSheet.addRow({
          investment: investmentName,
          number: storage.number,
          area: storage.area_usable,
          price: storage.price_total,
          pricePerM2: storage.price_per_m2,
          status: storage.status,
        });
      });
      
      // Generate buffer
      const buffer = await workbook.xlsx.writeBuffer();
      
      // Send file
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename=robyg_mieszkania.xlsx');
      res.send(buffer);
    } catch (error: any) {
      console.error('[Excel Export] Error:', error);
      res.status(500).json({ error: error.message });
    }
  });

  // Export Excel template with data
  app.post("/api/export/excel-template", async (req, res) => {
    try {
      const ExcelJS = await import('exceljs');
      const { apartments, investmentUrl } = req.body;
      const { getDb } = await import('../db');
      const { savedInvestments: savedInvestmentsTable } = await import('../../drizzle/schema');
      const { eq } = await import('drizzle-orm');
      
      if (!apartments || !Array.isArray(apartments)) {
        return res.status(400).json({ error: 'Invalid data' });
      }
      
      // Filter only dostępne and zarezerwowane (all apartments, not just promotions)
      const filtered = apartments.filter((apt: any) => 
        apt.status === 'dostępne' || apt.status === 'zarezerwowane'
      );
      
      // Create workbook
      const workbook = new ExcelJS.default.Workbook();
      const worksheet = workbook.addWorksheet('Result 1');
      
      // Define columns - format z emailService (41 kolumn)
      const headers = [
        'Inwestycja', 'Budynek', 'Lokal', 'Powierzchnia', 'Piętro', 'Pokoje', 'Rzut lokalu', 'Cena', 'Status',
        'Wizualizacja 3D', 'Ogródek metraż', 'Balkon metraż', 'Taras metraż', 'Loggia metraż',
        'Ekspozycja na strony świata', 'Kuchnia', 'kategoria', 'vat', 'ranking', 'bez negocjacji',
        'off market', 'Garaż', 'Garaż - do negocjacji', 'Garaż - cena katalogowa', 'Garaż - cena promocyjna',
        'Garaż - data do', 'Parking naziemny', 'Parking naziemny - do negocjacji', 'Parking naziemny - cena katalogowa',
        'Parking naziemny - cena promocyjna', 'Parking naziemny - data do', 'Komórka lokatorska',
        'Komórka lokatorska - do negocjacji', 'Komórka lokatorska - cena katalogowa', 'Komórka lokatorska - cena promocyjna',
        'Komórka lokatorska - data do', 'Boks', 'Boks - do negocjacji', 'Boks - cena katalogowa',
        'Boks - cena promocyjna', 'Boks - data do'
      ];
      
      worksheet.columns = headers.map((header, idx) => ({
        header,
        key: `col${idx}`,
        width: 15
      }));
      
      // Sprawdź czy inwestycja jest zapisana
      let investmentName = '';
      let buildingRule = 'dot_1';
      
      if (investmentUrl) {
        try {
          const db = await getDb();
          if (db) {
            const allSaved = await db.select().from(savedInvestmentsTable);
            const saved = allSaved.find((inv: any) => inv.url === investmentUrl);
            if (saved) {
              investmentName = saved.name;
              buildingRule = saved.buildingRule || 'dot_1';
            }
          }
        } catch (e) {
          console.error('Error fetching investment:', e);
        }
      }
      
      // Add data
      filtered.forEach((apt: any) => {
        const building = extractBuilding(apt.number, buildingRule);
        const mainPrice = apt.price_lowest_30days && apt.price_total 
          ? apt.price_lowest_30days 
          : apt.price_total;
        
        const rowData: any = {};
        // Kolumna 1: Inwestycja
        rowData['col0'] = investmentName;
        // Kolumna 2: Budynek
        rowData['col1'] = building;
        // Kolumna 3: Lokal
        rowData['col2'] = apt.number;
        // Kolumna 4: Powierzchnia
        rowData['col3'] = apt.area_usable;
        // Kolumna 5: Piętro
        rowData['col4'] = apt.floor;
        // Kolumna 6: Pokoje
        rowData['col5'] = apt.rooms;
        // Kolumna 7: Rzut lokalu (puste)
        rowData['col6'] = '';
        // Kolumna 8: Cena
        rowData['col7'] = mainPrice;
        // Kolumna 9: Status
        rowData['col8'] = apt.status;
        // Reszta kolumn (10-41) pozostają puste
        for (let i = 9; i < 41; i++) {
          rowData[`col${i}`] = '';
        }
        
        worksheet.addRow(rowData);
      });
      
      // Format header row
      worksheet.getRow(1).font = { bold: true };
      worksheet.getRow(1).fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFD3D3D3' },
      };
      
      // Generate buffer
      const buffer = await workbook.xlsx.writeBuffer();
      
      // Send file
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename=robyg_cennik_aktualizacja.xlsx');
      res.send(buffer);
    } catch (error: any) {
      console.error('[Excel Template Export] Error:', error);
      res.status(500).json({ error: error.message });
    }
  });
  
  // Export promotions Excel
  app.post("/api/export/excel-promotions", async (req, res) => {
    try {
      const ExcelJS = await import('exceljs');
      const { apartments, investmentUrl } = req.body;
      const { getDb } = await import('../db');
      const { savedInvestments: savedInvestmentsTable } = await import('../../drizzle/schema');
      const { eq } = await import('drizzle-orm');
      
      if (!apartments || !Array.isArray(apartments)) {
        return res.status(400).json({ error: 'Invalid data' });
      }
      
      // Filter only dostępne z promocją
      const filtered = apartments.filter((apt: any) => {
        const hasPromotion = apt.price_lowest_30days && apt.price_lowest_30days > apt.price_total;
        return apt.status === 'dostępne' && hasPromotion;
      });
      
      // Create workbook
      const workbook = new ExcelJS.default.Workbook();
      const worksheet = workbook.addWorksheet('Result 1');
      
      // Define columns - nowy szablon promocji
      const headers = ['Inwestycja', 'Budynek', 'Lokal', 'Cena przed rabatem', 'Cena po rabacie', 'Minimalna cena opis marketing', '', 'Data do'];
      
      worksheet.columns = headers.map((header, idx) => ({
        header,
        key: `col${idx}`,
        width: 15
      }));
      
      // Sprawdź czy inwestycja jest zapisana
      let investmentName = '';
      let buildingRule = 'dot_1';
      
      if (investmentUrl) {
        try {
          const db = await getDb();
          if (db) {
            const allSaved = await db.select().from(savedInvestmentsTable);
            const saved = allSaved.find((inv: any) => inv.url === investmentUrl);
            if (saved) {
              investmentName = saved.name;
              buildingRule = saved.buildingRule || 'dot_1';
            }
          }
        } catch (e) {
          console.error('Error fetching investment:', e);
        }
      }
      
      // Add data
      filtered.forEach((apt: any) => {
        const building = extractBuilding(apt.number, buildingRule);
        const priceBeforeDiscount = apt.price_lowest_30days;
        const priceAfterDiscount = apt.price_total;
        const minPrice = apt.price_lowest_30days;
        
        // Oblicz datę na koniec miesiąca
        const today = new Date();
        const endOfMonth = new Date(today.getFullYear(), today.getMonth() + 1, 0);
        const dateString = endOfMonth.toISOString().split('T')[0]; // YYYY-MM-DD
        
        const rowData: any = {};
        // Kolumna 1: Inwestycja
        rowData['col0'] = investmentName;
        // Kolumna 2: Budynek
        rowData['col1'] = building;
        // Kolumna 3: Lokal
        rowData['col2'] = apt.number;
        // Kolumna 4: Cena przed rabatem
        rowData['col3'] = priceBeforeDiscount;
        // Kolumna 5: Cena po rabacie
        rowData['col4'] = priceAfterDiscount;
        // Kolumna 6: Minimalna cena opis marketing
        rowData['col5'] = minPrice;
        // Kolumna 7: (puste)
        rowData['col6'] = '';
        // Kolumna 8: Data do
        rowData['col7'] = dateString;
        
        worksheet.addRow(rowData);
      });
      
      // Generate buffer
      const buffer = await workbook.xlsx.writeBuffer();
      
      // Send file
      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', 'attachment; filename=robyg_promocje.xlsx');
      res.send(buffer);
    } catch (error: any) {
      console.error('[Excel Promotions Export] Error:', error);
      res.status(500).json({ error: error.message });
    }
  });
  
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
    startScheduler();
  });
}

startServer().catch(console.error);
