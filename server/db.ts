import { desc, eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import {
  InsertUser,
  executionLogs,
  InsertExecutionLog,
  quantSignals,
  InsertQuantSignal,
  strategyMetrics,
  users,
  strategies,
  InsertStrategy,
} from "../drizzle/schema";
import { ENV } from "./_core/env";

let _db: ReturnType<typeof drizzle> | null = null;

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

// ─── User helpers ────────────────────────────────────────────────────────────

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) { console.warn("[Database] Cannot upsert user: database not available"); return; }

  const values: InsertUser = { openId: user.openId };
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

  if (user.lastSignedIn !== undefined) { values.lastSignedIn = user.lastSignedIn; updateSet.lastSignedIn = user.lastSignedIn; }
  if (user.role !== undefined) { values.role = user.role; updateSet.role = user.role; }
  else if (user.openId === ENV.ownerOpenId) { values.role = "admin"; updateSet.role = "admin"; }
  if (!values.lastSignedIn) values.lastSignedIn = new Date();
  if (Object.keys(updateSet).length === 0) updateSet.lastSignedIn = new Date();

  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: updateSet });
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

// ─── Quant Signal helpers ─────────────────────────────────────────────────────

export async function saveQuantSignal(signal: InsertQuantSignal) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.insert(quantSignals).values(signal);
  return result;
}

export async function getLatestSignals(limit = 10) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(quantSignals).orderBy(desc(quantSignals.createdAt)).limit(limit);
}

export async function getSignalsByTicker(ticker: string, limit = 5) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select()
    .from(quantSignals)
    .where(eq(quantSignals.ticker, ticker))
    .orderBy(desc(quantSignals.createdAt))
    .limit(limit);
}

// ─── Execution Log helpers ────────────────────────────────────────────────────

export async function saveExecutionLog(log: InsertExecutionLog) {
  const db = await getDb();
  if (!db) return null;
  await db.insert(executionLogs).values(log);
}

export async function getRecentExecutionLogs(limit = 50) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(executionLogs).orderBy(desc(executionLogs.createdAt)).limit(limit);
}

// ─── Strategy Metrics helpers ─────────────────────────────────────────────────

export async function getLatestStrategyMetrics() {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select().from(strategyMetrics).orderBy(desc(strategyMetrics.recordedAt)).limit(1);
  return result.length > 0 ? result[0] : null;
}

export async function saveStrategyMetrics(metrics: typeof strategyMetrics.$inferInsert) {
  const db = await getDb();
  if (!db) return;
  await db.insert(strategyMetrics).values(metrics);
}

// ─── Strategy helpers ─────────────────────────────────────────────────────────

export async function getStrategies() {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(strategies).orderBy(desc(strategies.createdAt));
}

export async function saveStrategy(strategy: InsertStrategy) {
  const db = await getDb();
  if (!db) return null;
  return db.insert(strategies).values(strategy);
}

export async function updateStrategyStatus(id: number, isActive: number) {
  const db = await getDb();
  if (!db) return;
  await db.update(strategies).set({ isActive }).where(eq(strategies.id, id));
}

export async function deleteStrategy(id: number) {
  const db = await getDb();
  if (!db) return;
  await db.delete(strategies).where(eq(strategies.id, id));
}

export async function getStrategyById(id: number) {
  const db = await getDb();
  if (!db) return null;
  const result = await db.select().from(strategies).where(eq(strategies.id, id)).limit(1);
  return result.length > 0 ? result[0] : null;
}
