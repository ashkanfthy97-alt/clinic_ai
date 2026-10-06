import { sql } from "drizzle-orm";
import { boolean, check, index, integer, pgTable, timestamp, uuid, varchar } from "drizzle-orm/pg-core";

// Mirrors the additive provider admission migration; hashes only, no clinical payloads.
export const assistantProviderWindows = pgTable("assistant_provider_windows", {
  actorKey: varchar("actor_key", { length: 64 }).primaryKey(),
  attempts: integer("attempts").notNull(),
  windowUntil: timestamp("window_until", { withTimezone: true }).notNull(),
}, table => [
  check("assistant_provider_windows_attempts_check", sql`${table.attempts} > 0`),
  index("assistant_provider_windows_expiry_idx").on(table.windowUntil),
]);

export const assistantProviderOperations = pgTable("assistant_provider_operations", {
  leaseId: uuid("lease_id").primaryKey(),
  actorKey: varchar("actor_key", { length: 64 }).notNull(),
  operationKey: varchar("operation_key", { length: 64 }).notNull(),
  payloadKey: varchar("payload_key", { length: 64 }).notNull(),
  active: boolean("active").notNull().default(true),
  leaseUntil: timestamp("lease_until", { withTimezone: true }).notNull(),
  dedupeUntil: timestamp("dedupe_until", { withTimezone: true }).notNull(),
}, table => [
  index("assistant_provider_operations_actor_idx").on(table.actorKey),
  index("assistant_provider_operations_expiry_idx").on(table.dedupeUntil, table.leaseUntil),
]);
