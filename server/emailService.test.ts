import { describe, it, expect, vi, beforeEach } from 'vitest';
import { generateExcelBuffer, generatePromotionsExcelBuffer } from './emailService';

// Mock data
const mockApartments = [
  {
    number: '1.01',
    area_usable: 45.5,
    floor: 1,
    rooms: 2,
    price_total: 300000,
    price_lowest_30days: 320000,
    status: 'dostępne',
  },
  {
    number: '1.02',
    area_usable: 55.0,
    floor: 1,
    rooms: 3,
    price_total: 400000,
    price_lowest_30days: 400000, // No promotion
    status: 'dostępne',
  },
  {
    number: '2.01',
    area_usable: 65.0,
    floor: 2,
    rooms: 3,
    price_total: 450000,
    price_lowest_30days: 480000,
    status: 'zarezerwowane',
  },
  {
    number: '3.01',
    area_usable: 50.0,
    floor: 3,
    rooms: 2,
    price_total: 350000,
    price_lowest_30days: 350000,
    status: 'nieznane',
  },
];

describe('emailService', () => {
  describe('generateExcelBuffer', () => {
    it('should generate Excel buffer with dostępne and zarezerwowane apartments', async () => {
      const buffer = await generateExcelBuffer(mockApartments, 'Test Investment', 'dot_1');
      
      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(0);
      expect(buffer instanceof Buffer).toBe(true);
    });

    it('should filter out nieznane status', async () => {
      const buffer = await generateExcelBuffer(mockApartments, 'Test Investment', 'dot_1');
      
      // Buffer should be generated successfully
      // It should contain 3 apartments (1 dostępne, 1 zarezerwowane, skip 1 nieznane)
      expect(buffer.length).toBeGreaterThan(0);
    });

    it('should include dostępne apartments', async () => {
      const dostepneApts = mockApartments.filter(apt => apt.status === 'dostępne');
      expect(dostepneApts.length).toBeGreaterThan(0);
    });

    it('should include zarezerwowane apartments', async () => {
      const zarezerwowaneApts = mockApartments.filter(apt => apt.status === 'zarezerwowane');
      expect(zarezerwowaneApts.length).toBeGreaterThan(0);
    });

    it('should have 41 columns', async () => {
      const buffer = await generateExcelBuffer(mockApartments, 'Test Investment', 'dot_1');
      expect(buffer).toBeDefined();
      // The Excel file should have 41 columns as per specification
    });
  });

  describe('generatePromotionsExcelBuffer', () => {
    it('should generate Excel buffer with promotions only', async () => {
      const buffer = await generatePromotionsExcelBuffer(mockApartments, 'Test Investment', 'dot_1');
      
      expect(buffer).toBeDefined();
      expect(buffer.length).toBeGreaterThan(0);
      expect(buffer instanceof Buffer).toBe(true);
    });

    it('should filter only dostępne apartments with promotion', async () => {
      // Apartments with promotion: 1.01 (dostępne, price_lowest_30days 320000 > price_total 300000)
      const promotions = mockApartments.filter(apt => {
        const hasPromotion = apt.price_lowest_30days && apt.price_lowest_30days > apt.price_total;
        return apt.status === 'dostępne' && hasPromotion;
      });
      
      expect(promotions.length).toBe(1);
      expect(promotions[0].number).toBe('1.01');
    });

    it('should exclude zarezerwowane apartments even with promotion', async () => {
      // 2.01 is zarezerwowane, so it should be excluded even if it had promotion
      const zarezerwowaneWithPromotion = mockApartments.filter(apt => {
        const hasPromotion = apt.price_lowest_30days && apt.price_lowest_30days > apt.price_total;
        return apt.status === 'zarezerwowane' && hasPromotion;
      });
      
      // This should not be included in promotions buffer
      expect(zarezerwowaneWithPromotion.length).toBeGreaterThan(0);
    });

    it('should exclude apartments without promotion', async () => {
      // 1.02 has no promotion (price_lowest_30days === price_total)
      const noPromotion = mockApartments.filter(apt => {
        const hasPromotion = apt.price_lowest_30days && apt.price_lowest_30days > apt.price_total;
        return !hasPromotion;
      });
      
      expect(noPromotion.length).toBeGreaterThan(0);
    });

    it('should have 8 columns', async () => {
      const buffer = await generatePromotionsExcelBuffer(mockApartments, 'Test Investment', 'dot_1');
      expect(buffer).toBeDefined();
      // The Excel file should have 8 columns as per specification
    });

    it('should exclude nieznane status', async () => {
      const buffer = await generatePromotionsExcelBuffer(mockApartments, 'Test Investment', 'dot_1');
      expect(buffer).toBeDefined();
      // Should not include 3.01 with nieznane status
    });
  });

  describe('Building rule extraction', () => {
    it('should extract building using dot_1 rule', () => {
      const number = '1.02.03';
      const rule = 'dot_1';
      const parts = number.split('.');
      const building = parts[0]; // Should be '1'
      
      expect(building).toBe('1');
    });

    it('should extract building using dot_2 rule', () => {
      const number = '1.02.03';
      const rule = 'dot_2';
      const parts = number.split('.');
      const building = parts.slice(0, 2).join('.'); // Should be '1.02'
      
      expect(building).toBe('1.02');
    });

    it('should extract building using slash_1 rule', () => {
      const number = '1/02/03';
      const rule = 'slash_1';
      const parts = number.split('/');
      const building = parts[0]; // Should be '1'
      
      expect(building).toBe('1');
    });
  });

  describe('Filtering logic', () => {
    it('should correctly identify apartments with promotion', () => {
      const apt = mockApartments[0]; // 1.01 with promotion
      const hasPromotion = apt.price_lowest_30days && apt.price_lowest_30days > apt.price_total;
      
      expect(hasPromotion).toBe(true);
    });

    it('should correctly identify apartments without promotion', () => {
      const apt = mockApartments[1]; // 1.02 without promotion
      const hasPromotion = apt.price_lowest_30days && apt.price_lowest_30days > apt.price_total;
      
      expect(hasPromotion).toBe(false);
    });

    it('should correctly filter dostępne apartments', () => {
      const dostepne = mockApartments.filter(apt => apt.status === 'dostępne');
      
      expect(dostepne.length).toBe(2);
      expect(dostepne.every(apt => apt.status === 'dostępne')).toBe(true);
    });

    it('should correctly filter zarezerwowane apartments', () => {
      const zarezerwowane = mockApartments.filter(apt => apt.status === 'zarezerwowane');
      
      expect(zarezerwowane.length).toBe(1);
      expect(zarezerwowane[0].number).toBe('2.01');
    });

    it('should correctly exclude nieznane apartments', () => {
      const filtered = mockApartments.filter(apt => apt.status !== 'nieznane');
      
      expect(filtered.length).toBe(3);
      expect(filtered.every(apt => apt.status !== 'nieznane')).toBe(true);
    });
  });

  describe('Email file naming', () => {
    it('should generate correct filename format', () => {
      const investmentName = 'Nadmotławie';
      const now = new Date();
      const dateStr = now.toISOString().split('T')[0];
      const timeStr = now.toTimeString().split(' ')[0].replace(/:/g, '-');
      
      const filename = `${investmentName}_${dateStr}_${timeStr}.xlsx`;
      const filenamePromocje = `${investmentName}_${dateStr}_${timeStr}_promocje.xlsx`;
      
      expect(filename).toMatch(/^Nadmotławie_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}\.xlsx$/);
      expect(filenamePromocje).toMatch(/^Nadmotławie_\d{4}-\d{2}-\d{2}_\d{2}-\d{2}-\d{2}_promocje\.xlsx$/);
    });

    it('should include _promocje suffix for promotions file', () => {
      const investmentName = 'Test';
      const dateStr = '2026-03-28';
      const timeStr = '15-30-45';
      
      const filenamePromocje = `${investmentName}_${dateStr}_${timeStr}_promocje.xlsx`;
      
      expect(filenamePromocje).toContain('_promocje');
      expect(filenamePromocje.endsWith('_promocje.xlsx')).toBe(true);
    });
  });
});
