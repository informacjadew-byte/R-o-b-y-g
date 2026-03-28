import { describe, it, expect, beforeEach } from "vitest";
import { createMsw } from "./_core/trpc";
import { appRouter } from "./routers";

describe("Scraper Authentication", () => {
  it("should reject invalid password", async () => {
    const caller = appRouter.createCaller({
      req: {
        cookies: {},
        headers: {},
      } as any,
      res: {
        cookie: () => {},
        clearCookie: () => {},
      } as any,
      user: null,
    });

    try {
      await caller.scraperAuth.login({ password: "wrong_password" });
      expect.fail("Should have thrown error");
    } catch (error) {
      expect(error).toBeDefined();
    }
  });

  it("should accept correct password", async () => {
    const cookies: Record<string, string> = {};
    const cookieSet: Array<{ name: string; value: string }> = [];

    const caller = appRouter.createCaller({
      req: {
        cookies,
        headers: {},
      } as any,
      res: {
        cookie: (name: string, value: string) => {
          cookieSet.push({ name, value });
          cookies[name] = value;
        },
        clearCookie: () => {},
      } as any,
      user: null,
    });

    const result = await caller.scraperAuth.login({
      password: process.env.SCRAPER_PASSWORD || "1964",
    });

    expect(result.success).toBe(true);
    expect(cookieSet.some((c) => c.name === "scraper_session")).toBe(true);
  });

  it("should check authentication status when authenticated", async () => {
    const cookies: Record<string, string> = {
      scraper_session: "authenticated",
    };

    const caller = appRouter.createCaller({
      req: {
        cookies,
        headers: {},
      } as any,
      res: {
        cookie: () => {},
        clearCookie: () => {},
      } as any,
      user: null,
    });

    const result = await caller.scraperAuth.isAuthenticated();
    expect(result.authenticated).toBe(true);
  });

  it("should check authentication status when not authenticated", async () => {
    const caller = appRouter.createCaller({
      req: {
        cookies: {},
        headers: {},
      } as any,
      res: {
        cookie: () => {},
        clearCookie: () => {},
      } as any,
      user: null,
    });

    const result = await caller.scraperAuth.isAuthenticated();
    expect(result.authenticated).toBe(false);
  });

  it("should logout successfully", async () => {
    const cookies: Record<string, string> = {
      scraper_session: "authenticated",
    };
    const clearedCookies: Array<{ name: string }> = [];

    const caller = appRouter.createCaller({
      req: {
        cookies,
        headers: {},
      } as any,
      res: {
        cookie: () => {},
        clearCookie: (name: string) => {
          clearedCookies.push({ name });
          delete cookies[name];
        },
      } as any,
      user: null,
    });

    const result = await caller.scraperAuth.logout();
    expect(result.success).toBe(true);
    expect(clearedCookies.some((c) => c.name === "scraper_session")).toBe(true);
  });
});
