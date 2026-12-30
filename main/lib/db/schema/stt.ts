import { sql } from "drizzle-orm";
import {
  check,
  integer,
  pgTable,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";
import { profiles } from "./identity";

export const sttSettings = pgTable(
  "stt_settings",
  {
    id: integer("id").primaryKey().default(1),
    groqApiKeyEnc: text("groq_api_key_enc"),
    vpsApiKeyEnc: text("vps_api_key_enc"),
    vpsUrl: text("vps_url"),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedBy: uuid("updated_by").references(() => profiles.id, {
      onDelete: "set null",
    }),
  },
  (table) => [check("stt_settings_singleton_check", sql`${table.id} = 1`)],
);

export type SttSettingsRow = typeof sttSettings.$inferSelect;
export type NewSttSettingsRow = typeof sttSettings.$inferInsert;
