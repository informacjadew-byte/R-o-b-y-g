import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertUser, users, savedInvestments, SavedInvestment, InsertSavedInvestment } from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = 'admin';
      updateSet.role = 'admin';
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

// Saved Investments queries
export async function getSavedInvestments(userId: number): Promise<SavedInvestment[]> {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get saved investments: database not available");
    return [];
  }

  try {
    return await db.select().from(savedInvestments).where(eq(savedInvestments.userId, userId));
  } catch (error) {
    console.error("[Database] Failed to get saved investments:", error);
    return [];
  }
}

export async function createSavedInvestment(userId: number, name: string, url: string): Promise<SavedInvestment | null> {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot create saved investment: database not available");
    return null;
  }

  try {
    const result = await db.insert(savedInvestments).values({ userId, name, url, buildingRule: 'dot_1' });
    const id = result[0].insertId as number;
    return { id, userId, name, url, buildingRule: 'dot_1', createdAt: new Date(), updatedAt: new Date() };
  } catch (error) {
    console.error("[Database] Failed to create saved investment:", error);
    return null;
  }
}

export async function updateSavedInvestment(id: number, userId: number, name: string, url: string, buildingRule?: string): Promise<boolean> {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot update saved investment: database not available");
    return false;
  }

  try {
    const updateData: any = { name, url };
    if (buildingRule) {
      updateData.buildingRule = buildingRule;
    }
    await db.update(savedInvestments).set(updateData).where(eq(savedInvestments.id, id));
    return true;
  } catch (error) {
    console.error("[Database] Failed to update saved investment:", error);
    return false;
  }
}

export async function updateBuildingRule(id: number, buildingRule: string): Promise<boolean> {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot update building rule: database not available");
    return false;
  }

  try {
    await db.update(savedInvestments).set({ buildingRule }).where(eq(savedInvestments.id, id));
    return true;
  } catch (error) {
    console.error("[Database] Failed to update building rule:", error);
    return false;
  }
}

export async function deleteSavedInvestment(id: number): Promise<boolean> {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot delete saved investment: database not available");
    return false;
  }

  try {
    await db.delete(savedInvestments).where(eq(savedInvestments.id, id));
    return true;
  } catch (error) {
    console.error("[Database] Failed to delete saved investment:", error);
    return false;
  }
}

// TODO: add feature queries here as your schema grows.
