import { int, mysqlEnum, mysqlTable, text, timestamp, varchar, boolean } from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
  /** Scraper password hash (bcrypt) */
  scraperPassword: varchar("scraperPassword", { length: 255 }),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

// TODO: Add your tables here

/**
 * Apartments table for storing scraped ROBYG apartment data
 */
export const apartments = mysqlTable("apartments", {
  id: int("id").autoincrement().primaryKey(),
  /** Investment URL (e.g., https://robyg.pl/gdansk/inwestycje/nadmotlawie-apartments) */
  investmentUrl: varchar("investmentUrl", { length: 512 }).notNull(),
  /** Investment title */
  investmentTitle: varchar("investmentTitle", { length: 255 }),
  /** Apartment number (e.g., J.0M03) */
  number: varchar("number", { length: 64 }).notNull(),
  /** Usable area in m² */
  areaUsable: int("areaUsable"),
  /** Floor number */
  floor: int("floor"),
  /** Number of rooms */
  rooms: int("rooms"),
  /** Total price in PLN */
  priceTotal: int("priceTotal"),
  /** Price per m² in PLN */
  pricePerM2: int("pricePerM2"),
  /** Lowest price in last 30 days */
  priceLowest30days: int("priceLowest30days"),
  /** Status (dostępne, zarezerwowane, sprzedane) */
  status: varchar("status", { length: 64 }),
  /** URL to apartment page */
  url: varchar("url", { length: 512 }),
  /** URL to PDF floor plan */
  pdfUrl: varchar("pdfUrl", { length: 512 }),
  /** Garden area in m² */
  gardenArea: int("gardenArea"),
  /** Balcony area in m² */
  balconyArea: int("balconyArea"),
  /** Terrace area in m² */
  terraceArea: int("terraceArea"),
  /** Loggia area in m² */
  loggiaArea: int("loggiaArea"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Apartment = typeof apartments.$inferSelect;
export type InsertApartment = typeof apartments.$inferInsert;

/**
 * Parking spaces table for storing scraped ROBYG parking data
 */
export const parkingSpaces = mysqlTable("parking_spaces", {
  id: int("id").autoincrement().primaryKey(),
  /** Investment URL */
  investmentUrl: varchar("investmentUrl", { length: 512 }).notNull(),
  /** Investment title */
  investmentTitle: varchar("investmentTitle", { length: 255 }),
  /** Parking space number (e.g., 6, 11, 13) */
  number: varchar("number", { length: 64 }).notNull(),
  /** Total price in PLN */
  priceTotal: int("priceTotal"),
  /** Status (dostępne, zarezerwowane, sprzedane) */
  status: varchar("status", { length: 64 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type ParkingSpace = typeof parkingSpaces.$inferSelect;
export type InsertParkingSpace = typeof parkingSpaces.$inferInsert;

/**
 * Storage units (komórki lokatorskie) table for storing scraped ROBYG storage data
 */
export const storageUnits = mysqlTable("storage_units", {
  id: int("id").autoincrement().primaryKey(),
  /** Investment URL */
  investmentUrl: varchar("investmentUrl", { length: 512 }).notNull(),
  /** Investment title */
  investmentTitle: varchar("investmentTitle", { length: 255 }),
  /** Storage unit number (e.g., K1, K2, K3) */
  number: varchar("number", { length: 64 }).notNull(),
  /** Usable area in m² */
  areaUsable: int("areaUsable"),
  /** Total price in PLN */
  priceTotal: int("priceTotal"),
  /** Price per m² in PLN */
  pricePerM2: int("pricePerM2"),
  /** Status (dostępne, zarezerwowane, sprzedane) */
  status: varchar("status", { length: 64 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type StorageUnit = typeof storageUnits.$inferSelect;
export type InsertStorageUnit = typeof storageUnits.$inferInsert;

/**
 * Saved investments table for storing user's favorite ROBYG investment URLs
 */
export const savedInvestments = mysqlTable("saved_investments", {
  id: int("id").autoincrement().primaryKey(),
  /** User ID (owner of the saved investment) */
  userId: int("userId").notNull(),
  /** Investment name (custom name given by user) */
  name: varchar("name", { length: 255 }).notNull(),
  /** Investment URL */
  url: varchar("url", { length: 512 }).notNull(),
  /** Building extraction rule (e.g., 'dot_1', 'slash_2') */
  buildingRule: varchar("buildingRule", { length: 64 }).default("dot_1").notNull(),
  /** Email scheduling enabled */
  isScheduled: boolean("isScheduled").default(false).notNull(),
  /** Scheduled time for daily email (HH:mm format, e.g., "06:00") */
  scheduledTime: varchar("scheduledTime", { length: 5 }).default("06:00"),
  /** Recipient email address for daily reports */
  recipientEmail: varchar("recipientEmail", { length: 320 }),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type SavedInvestment = typeof savedInvestments.$inferSelect;
export type InsertSavedInvestment = typeof savedInvestments.$inferInsert;
/**
 * Email reports archive table for storing generated price lists
 */
export const emailReports = mysqlTable("email_reports", {
  id: int("id").autoincrement().primaryKey(),
  /** Saved investment ID */
  investmentId: int("investmentId").notNull(),
  /** Recipient email */
  recipientEmail: varchar("recipientEmail", { length: 320 }).notNull(),
  /** S3 key where the Excel file is stored */
  excelFileKey: varchar("excelFileKey", { length: 512 }).notNull(),
  /** S3 URL to the Excel file */
  excelFileUrl: varchar("excelFileUrl", { length: 512 }).notNull(),
  /** Report status (pending, sent, failed) */
  status: mysqlEnum("status", ["pending", "sent", "failed"]).default("pending").notNull(),
  /** Error message if status is failed */
  errorMessage: text("errorMessage"),
  /** When the report was generated */
  generatedAt: timestamp("generatedAt").defaultNow().notNull(),
  /** When the report was sent */
  sentAt: timestamp("sentAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type EmailReport = typeof emailReports.$inferSelect;
export type InsertEmailReport = typeof emailReports.$inferInsert;
