import { describe, it, expect } from 'vitest';
import nodemailer from 'nodemailer';

describe('Gmail Configuration', () => {
  it('should verify Gmail credentials', async () => {
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: process.env.GMAIL_USER,
        pass: process.env.GMAIL_APP_PASSWORD,
      },
    });

    try {
      const verified = await transporter.verify();
      expect(verified).toBe(true);
    } catch (error) {
      throw new Error(`Gmail verification failed: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  });

  it('should have Gmail environment variables set', () => {
    expect(process.env.GMAIL_USER).toBeDefined();
    expect(process.env.GMAIL_APP_PASSWORD).toBeDefined();
    expect(process.env.GMAIL_USER).toContain('@gmail.com');
  });
});
