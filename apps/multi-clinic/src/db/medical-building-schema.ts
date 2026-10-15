import { sql } from "drizzle-orm";
import { boolean,check,index,pgTable,text,timestamp,uniqueIndex,uuid } from "drizzle-orm/pg-core";
export const medicalBuildings=pgTable('medical_buildings',{
 id:uuid('id').defaultRandom().primaryKey(),
 name:text('name').notNull(),city:text('city').notNull(),address:text('address').notNull(),
 active:boolean('active').notNull().default(true),
 createdAt:timestamp('created_at',{withTimezone:true}).notNull().defaultNow(),
 updatedAt:timestamp('updated_at',{withTimezone:true}).notNull().defaultNow(),
},t=>[
 check('medical_buildings_text_check',sql`length(trim(${t.name}))>0 AND length(trim(${t.city}))>0 AND length(trim(${t.address}))>0`),
 uniqueIndex('medical_buildings_identity_unique').on(t.name,t.city,t.address),
 index('medical_buildings_city_active_idx').on(t.city,t.active),
]);
