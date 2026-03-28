import nodemailer from 'nodemailer';
import { getDb } from './db';
import { eq } from 'drizzle-orm';
import { emailReports, savedInvestments } from '../drizzle/schema';
import { scrapeRobyg } from './scraper';
import ExcelJS from 'exceljs';


const createTransporter = () => {
  const gmailUser = process.env.GMAIL_USER;
  const gmailPassword = process.env.GMAIL_APP_PASSWORD;

  if (!gmailUser || !gmailPassword) {
    throw new Error('Gmail credentials not configured');
  }

  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: gmailUser,
      pass: gmailPassword,
    },
  });
};

// Helper function to extract building from apartment number
function extractBuilding(number: string, rule: string): string {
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
    if (slashIndex === 1) return parts[0];
    if (slashIndex === 2) return parts[1];  // Zwróć drugi segment (np. 1B z RM/1B/F/0/1)
  }
  return number;
}

export async function generateExcelBuffer(apartments: any[], investmentName: string, buildingRule: string = 'dot_1') {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Result 1');

  // Define columns - dokładnie jak w szablonie cennika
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

  // Filter only dostępne and zarezerwowane (jak na panelu w /api/export/excel-template)
  const filtered = apartments.filter((apt: any) => 
    apt.status === 'dostępne' || apt.status === 'zarezerwowane'
  );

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

  return await workbook.xlsx.writeBuffer();
}

export async function sendScheduledEmail(investmentId: number, recipientEmail: string) {
  try {
    const db = await getDb();
    if (!db) throw new Error('Database connection failed');

    const investmentResults = await db.select().from(savedInvestments).where(eq(savedInvestments.id, investmentId)).limit(1);
    const investment = investmentResults.length > 0 ? investmentResults[0] : null;

    if (!investment) {
      throw new Error(`Investment ${investmentId} not found`);
    }

    console.log(`[Email] Scraping ${investment.name} from ${investment.url}`);
    const scrapeResult = await scrapeRobyg(investment.url);

    if (!scrapeResult.success) {
      throw new Error(`Scraping failed: ${scrapeResult.error}`);
    }

    // Pobierz pliki z tych samych funkcji co panel - dla spójności
    const excelBuffer = await generateExcelBuffer(
      scrapeResult.apartments,
      investment.name,
      investment.buildingRule || 'dot_1'
    );

    // Generate promotions file - użyj funkcji z panelu
    const promotionsBuffer = await generatePromotionsExcelBuffer(
      scrapeResult.apartments,
      investment.name,
      investment.buildingRule || 'dot_1'
    );

    const transporter = createTransporter();
    
    // Get Polish time (UTC+1 or UTC+2 during DST)
    const now = new Date();
    const polishTime = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Warsaw' }));
    const timestamp = polishTime.toLocaleString('pl-PL');
    
    // Generate filename with date, time and investment name - dokładnie jak na panelu
    const dateStr = polishTime.toISOString().split('T')[0];
    const timeStr = now.toTimeString().split(' ')[0].replace(/:/g, '-');
    const investmentName = investment.name;
    const filename = `${investmentName}_${dateStr}_${timeStr}.xlsx`;
    const filenamePromocje = `${investmentName}_${dateStr}_${timeStr}_promocje.xlsx`;

    await transporter.sendMail({
      from: process.env.GMAIL_USER,
      to: recipientEmail,
      subject: `[ROBYG] ${investment.name} - Raport z ${timestamp}`,
      html: `
        <h2>Raport ROBYG - ${investment.name}</h2>
        <p>Wygenerowano: ${timestamp}</p>
        <p>Liczba mieszkań: ${scrapeResult.apartments.filter((a: any) => a.status !== 'nieznane').length}</p>
        <p>Dostępnych: ${scrapeResult.apartments.filter((a: any) => a.status === 'dostępne' && a.status !== 'nieznane').length}</p>
        <p>Plik Excel zawiera pełną listę mieszkań.</p>
      `,
      attachments: [
        {
          filename: filename,
          content: Buffer.from(excelBuffer as any),
          contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
        {
          filename: filenamePromocje,
          content: Buffer.from(promotionsBuffer as any),
          contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        },
      ],
    });

    // Use Polish time for database
    const polishTimeNow = polishTime;
    
    await db.insert(emailReports).values({
      investmentId: investmentId,
      recipientEmail: recipientEmail,
      sentAt: polishTimeNow,
      apartmentCount: scrapeResult.apartments.length,
      status: 'sent',
    } as any);

    console.log(`[Email] Report sent to ${recipientEmail} for ${investment.name}`);
    return { success: true, message: 'Email sent successfully' };
  } catch (error) {
    console.error('[Email] Error:', error);
    throw error;
  }
}

export async function checkAndSendScheduledEmails() {
  try {
    let db = await getDb();
    if (!db) {
      console.log('[Scheduler] Database not connected yet, retrying...');
      // Retry after 1 second
      await new Promise(resolve => setTimeout(resolve, 1000));
      db = await getDb();
      if (!db) {
        console.log('[Scheduler] Database still not available, skipping this check');
        return;
      }
    }

    // Use Polish time for scheduler
    const now = new Date();
    const polishNow = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/Warsaw' }));
    const currentTime = `${String(polishNow.getHours()).padStart(2, '0')}:${String(polishNow.getMinutes()).padStart(2, '0')}`;

    const investments = await db.select().from(savedInvestments).where(eq(savedInvestments.isScheduled, true));

    for (const inv of investments) {
      if (inv.scheduledTime === currentTime && inv.recipientEmail) {
        console.log(`[Scheduler] Sending email for ${inv.name} at ${currentTime}`);
        try {
          await sendScheduledEmail(inv.id, inv.recipientEmail);
        } catch (error) {
          console.error(`[Scheduler] Failed to send email for ${inv.name}:`, error);
        }
      }
    }
  } catch (error) {
    console.error('[Scheduler] Error checking scheduled emails:', error);
  }
}


// Funkcja do generowania Excela z promocjami
export async function generatePromotionsExcelBuffer(apartments: any[], investmentName: string, buildingRule: string = 'dot_1'): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Promocje');

  // Define columns - format promocji (8 kolumn jak na panelu)
  const headers = [
    'Inwestycja', 'Budynek', 'Lokal', 'Cena przed rabatem', 'Cena po rabacie', 'Minimalna cena opis marketing', '', 'Data do'
  ];
  
  worksheet.columns = headers.map((header, idx) => ({
    header,
    key: `col${idx}`,
    width: 15
  }));

  // Filtruj tylko dostępne z promocją (price_lowest_30days > price_total) - jak na panelu
  const promotions = apartments.filter((apt: any) => {
    const hasPromotion = apt.price_lowest_30days && apt.price_lowest_30days > apt.price_total;
    return apt.status === 'dostępne' && hasPromotion;
  });

  // Oblicz koniec miesiąca
  const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Warsaw' }));
  const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  const endDateStr = lastDayOfMonth.toISOString().split('T')[0]; // Format: YYYY-MM-DD

  // Add data
  promotions.forEach((apt: any) => {
    const building = extractBuilding(apt.number, buildingRule);
    
    const rowData: any = {};
    const priceBeforeDiscount = apt.price_lowest_30days;
    const priceAfterDiscount = apt.price_total;
    const minPrice = apt.price_lowest_30days;
    
    rowData['col0'] = investmentName;        // Inwestycja
    rowData['col1'] = building;              // Budynek
    rowData['col2'] = apt.number;            // Lokal
    rowData['col3'] = priceBeforeDiscount;   // Cena przed rabatem
    rowData['col4'] = priceAfterDiscount;    // Cena po rabacie
    rowData['col5'] = minPrice;              // Minimalna cena opis marketing
    rowData['col6'] = '';                    // (puste)
    rowData['col7'] = endDateStr;            // Data do (koniec miesiąca)
    
    worksheet.addRow(rowData);
  });

  // Format header row
  worksheet.getRow(1).font = { bold: true };
  worksheet.getRow(1).fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FFD3D3D3' },
  };

  const buffer = await workbook.xlsx.writeBuffer();
  return buffer;  // Return Buffer, not base64
}

// Eksport funkcji dla tRPC
export async function exportPromotionsExcel(investmentId: number) {
  try {
    const db = await getDb();
    if (!db) throw new Error('Database connection failed');

    const investmentResults = await db.select().from(savedInvestments).where(eq(savedInvestments.id, investmentId)).limit(1);
    const investment = investmentResults.length > 0 ? investmentResults[0] : null;

    if (!investment) {
      throw new Error(`Investment ${investmentId} not found`);
    }

    console.log(`[Promotions] Exporting promotions for ${investment.name}`);
    const scrapeResult = await scrapeRobyg(investment.url);

    if (!scrapeResult.success) {
      throw new Error(scrapeResult.error || 'Scraping failed');
    }

    // Filtruj tylko mieszkania z promocją (price_lowest_30days < price_total)
    const promotions = scrapeResult.apartments.filter((apt: any) => 
      apt.price_lowest_30days && apt.price_lowest_30days < apt.price_total
    );

    // Przygotuj dane promocji w formacie Excel
    const promotionsForExcel = promotions.map((apt: any) => ({
      ...apt,
      price_promotional: apt.price_lowest_30days // Cena promocyjna to najniższa z 30 dni
    }));

    const excelBuffer = await generatePromotionsExcelBuffer(
      promotionsForExcel,
      investment.name,
      investment.buildingRule || 'dot_1'
    );

    // Generuj nazwę pliku z datą od-do
    // Użyj polskiego czasu
    const now = new Date(new Date().toLocaleString('en-US', { timeZone: 'Europe/Warsaw' }));
    const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    
    const fromDate = `${String(now.getDate()).padStart(2, '0')}.${String(now.getMonth() + 1).padStart(2, '0')}`;
    const toDate = `${String(lastDayOfMonth.getDate()).padStart(2, '0')}.${String(lastDayOfMonth.getMonth() + 1).padStart(2, '0')}`;
    const filename = `${investment.name}_Promocje_${fromDate}-${toDate}.xlsx`;

    return {
      success: true,
      bufferBase64: (excelBuffer as any).toString('base64'),
      filename: filename,
      promotionCount: promotions.length
    };
  } catch (error) {
    console.error('[Promotions] Error:', error);
    throw error;
  }
}
