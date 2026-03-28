import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { z } from "zod";
import { COOKIE_NAME } from "../shared/const";
import { scrapeRobyg, scrapeParkingSpaces, scrapeStorageUnits } from "./scraper";
import { scrapePdfUrls } from "./pdfScraper";

import { getDb, getSavedInvestments, createSavedInvestment, updateSavedInvestment, deleteSavedInvestment, updateBuildingRule } from "./db";
import { apartments, parkingSpaces, storageUnits, savedInvestments, emailReports } from "../drizzle/schema";
import { eq } from "drizzle-orm";
import { protectedProcedure } from "./_core/trpc";

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return {
        success: true,
      } as const;
    }),
  }),

  scraperAuth: router({
    login: publicProcedure
      .input(z.object({ password: z.string() }))
      .mutation(({ input, ctx }) => {
        const correctPassword = process.env.SCRAPER_PASSWORD;
        if (!correctPassword) {
          throw new Error("Scraper password not configured");
        }
        
        if (input.password !== correctPassword) {
          throw new Error("Invalid password");
        }
        
        // Set session cookie
        const cookieOptions = getSessionCookieOptions(ctx.req);
        ctx.res.cookie("scraper_session", "authenticated", {
          ...cookieOptions,
          maxAge: 24 * 60 * 60 * 1000, // 24 hours
        });
        
        return { success: true };
      }),
    
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie("scraper_session", { ...cookieOptions, maxAge: -1 });
      return { success: true };
    }),
    
    isAuthenticated: publicProcedure.query(({ ctx }) => {
      try {
        const session = ctx?.req?.cookies?.scraper_session;
        return { authenticated: session === "authenticated" };
      } catch (error) {
        return { authenticated: false };
      }
    }),
    
    changePassword: publicProcedure
      .input(z.object({ 
        changeAccessPassword: z.string(),
        newPassword: z.string(),
        confirmPassword: z.string()
      }))
      .mutation(({ input, ctx }) => {
        const changeAccessPassword = process.env.CHANGE_PASSWORD_ACCESS || "1987BMW";
        
        if (input.changeAccessPassword !== changeAccessPassword) {
          throw new Error("Invalid change access password");
        }
        
        if (input.newPassword !== input.confirmPassword) {
          throw new Error("Passwords do not match");
        }
        
        if (input.newPassword.length < 4) {
          throw new Error("Password must be at least 4 characters");
        }
        
        // Update environment variable (in-memory only for this session)
        process.env.SCRAPER_PASSWORD = input.newPassword;
        
        return { success: true, message: "Password changed successfully" };
      }),
  }),

  scraper: router({
    scrape: publicProcedure
      .input(z.object({ url: z.string().url() }))
      .mutation(async ({ input }) => {
        const result = await scrapeRobyg(input.url);
        return result;
      }),
    scrapePdfs: publicProcedure
      .input(z.object({ 
        apartments: z.array(z.object({
          number: z.string(),
          url: z.string()
        })),
        investmentUrl: z.string()
      }))
      .mutation(async ({ input }) => {
        const results = await scrapePdfUrls(input.apartments);
        
        const db = await getDb();
        if (db) {
          for (const result of results) {
            if (result.pdfUrl) {
              await db.insert(apartments)
                .values({
                  number: result.number,
                  investmentUrl: input.investmentUrl,
                  url: result.apartmentUrl,
                  pdfUrl: result.pdfUrl,
                })
                .onDuplicateKeyUpdate({
                  set: {
                    pdfUrl: result.pdfUrl,
                    url: result.apartmentUrl,
                  }
                });
            }
          }
        }
        
        return { success: true, results };
      }),
    scrapeParkings: publicProcedure
      .input(z.object({ url: z.string().url(), investmentTitle: z.string() }))
      .mutation(async ({ input }) => {
        const parkings = await scrapeParkingSpaces(input.url);
        
        const db = await getDb();
        if (db && parkings.length > 0) {
          for (const parking of parkings) {
            await db.insert(parkingSpaces)
              .values({
                number: parking.number,
                investmentUrl: input.url,
                investmentTitle: input.investmentTitle,
                priceTotal: parking.price_total,
                status: parking.status,
              })
              .onDuplicateKeyUpdate({
                set: {
                  priceTotal: parking.price_total,
                  status: parking.status,
                }
              });
          }
        }
        
        return { success: true, count: parkings.length, parkings };
      }),
    scrapeStorages: publicProcedure
      .input(z.object({ url: z.string().url(), investmentTitle: z.string() }))
      .mutation(async ({ input }) => {
        const storages = await scrapeStorageUnits(input.url);
        
        const db = await getDb();
        if (db && storages.length > 0) {
          for (const storage of storages) {
            await db.insert(storageUnits)
              .values({
                number: storage.number,
                investmentUrl: input.url,
                investmentTitle: input.investmentTitle,
                areaUsable: storage.area_usable,
                priceTotal: storage.price_total,
                pricePerM2: storage.price_per_m2,
                status: storage.status,
              })
              .onDuplicateKeyUpdate({
                set: {
                  areaUsable: storage.area_usable,
                  priceTotal: storage.price_total,
                  pricePerM2: storage.price_per_m2,
                  status: storage.status,
                }
              });
          }
        }
        
        return { success: true, count: storages.length, storages };
      }),
  }),

  investments: router({
    // Get all saved investments for current user
    list: protectedProcedure.query(async ({ ctx }) => {
      return await getSavedInvestments(ctx.user.id);
    }),

    // Create new saved investment
    create: protectedProcedure
      .input(z.object({
        name: z.string().min(1, "Name is required"),
        url: z.string().url("Invalid URL"),
      }))
      .mutation(async ({ input, ctx }) => {
        const investment = await createSavedInvestment(ctx.user.id, input.name, input.url);
        if (!investment) {
          throw new Error("Failed to create saved investment");
        }
        return investment;
      }),

    // Update saved investment
    update: protectedProcedure
      .input(z.object({
        id: z.number(),
        name: z.string().min(1, "Name is required"),
        url: z.string().url("Invalid URL"),
      }))
      .mutation(async ({ input, ctx }) => {
        const success = await updateSavedInvestment(input.id, ctx.user.id, input.name, input.url);
        if (!success) {
          throw new Error("Failed to update saved investment");
        }
        return { success: true };
      }),

    // Delete saved investment
    delete: protectedProcedure
      .input(z.object({ id: z.number() }))
      .mutation(async ({ input }) => {
        const success = await deleteSavedInvestment(input.id);
        if (!success) {
          throw new Error("Failed to delete saved investment");
        }
        return { success: true };
      }),

    // Update building rule for saved investment
    updateBuildingRule: protectedProcedure
      .input(z.object({
        id: z.number(),
        buildingRule: z.string().min(1, "Building rule is required"),
      }))
      .mutation(async ({ input }) => {
        const success = await updateBuildingRule(input.id, input.buildingRule);
        if (!success) {
          throw new Error("Failed to update building rule");
        }
        return { success: true };
      }),
  }),

  schedule: router({
    updateSchedule: publicProcedure
      .input(z.object({
        investmentId: z.number(),
        isScheduled: z.boolean(),
        scheduledTime: z.string().regex(/^\d{2}:\d{2}$/),
        recipientEmail: z.string().email(),
      }))
      .mutation(async ({ input }) => {
        const db = await getDb();
        if (!db) throw new Error("Database connection failed");
        
        await db.update(savedInvestments)
          .set({
            isScheduled: input.isScheduled,
            scheduledTime: input.scheduledTime,
            recipientEmail: input.recipientEmail,
          })
          .where(eq(savedInvestments.id, input.investmentId));
        
        return { success: true };
      }),
    
    getSchedule: publicProcedure
      .input(z.object({ investmentId: z.number() }))
      .query(async ({ input }) => {
        const db = await getDb();
        if (!db) throw new Error("Database connection failed");
        
        const investment = await db.select().from(savedInvestments).where(eq(savedInvestments.id, input.investmentId));
        
        return investment && investment[0] ? {
          isScheduled: investment[0].isScheduled,
          scheduledTime: investment[0].scheduledTime,
          recipientEmail: investment[0].recipientEmail,
        } : null;
      }),
    
    sendEmailNow: publicProcedure
      .input(z.object({ investmentId: z.number(), recipientEmail: z.string().email() }))
      .mutation(async ({ input }) => {
        const { sendScheduledEmail } = await import('./emailService');
        try {
          await sendScheduledEmail(input.investmentId, input.recipientEmail);
          return { success: true, message: 'Email wysłany pomyślnie!' };
        } catch (error: any) {
          return { success: false, message: error.message };
        }
      }),
    
    exportPromotions: publicProcedure
      .input(z.object({ investmentId: z.number() }))
      .mutation(async ({ input }) => {
        const { exportPromotionsExcel } = await import('./emailService');
        try {
          const result = await exportPromotionsExcel(input.investmentId);
          return { 
            success: true, 
            message: `Promocje wyeksportowane! (${result.promotionCount} mieszkań)`,
            filename: result.filename,
            bufferBase64: result.bufferBase64
          };
        } catch (error: any) {
          return { success: false, message: error.message };
        }
      }),
  }),

});

export type AppRouter = typeof appRouter;
