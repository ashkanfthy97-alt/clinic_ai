import { pgTable, serial, varchar, integer, timestamp, boolean, uniqueIndex, index } from "drizzle-orm/pg-core";
import { clinics } from "./clinic-core-schema";
export const publicOtpChallenges = pgTable("public_otp_challenges", {
 id:varchar("id",{length:64}).primaryKey(),
 clinicId:integer("clinic_id").references(()=>clinics.id,{onDelete:"restrict"}),
 phone:varchar("phone",{length:20}).notNull(),
 phoneHash:varchar("phone_hash",{length:64}).notNull(),
 deviceHash:varchar("device_hash",{length:64}).notNull(),
 sourceHash:varchar("source_hash",{length:64}).notNull(),
 purpose:varchar("purpose",{length:16}).notNull(),
 codeHash:varchar("code_hash",{length:64}).notNull(),
 attempts:integer("attempts").notNull().default(0),
 delivered:boolean("delivered").notNull().default(false),
 expiresAt:timestamp("expires_at",{withTimezone:true}).notNull(),
 consumedAt:timestamp("consumed_at",{withTimezone:true}),
 createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[index("public_otp_phone_created_idx").on(t.phoneHash,t.createdAt),index("public_otp_device_created_idx").on(t.deviceHash,t.createdAt),index("public_otp_source_created_idx").on(t.sourceHash,t.createdAt)]);
export const publicBookingGrants = pgTable("public_booking_grants",{
 tokenHash:varchar("token_hash",{length:64}).primaryKey(),
 clinicId:integer("clinic_id").references(()=>clinics.id,{onDelete:"restrict"}),
 phone:varchar("phone",{length:20}).notNull(),
 deviceHash:varchar("device_hash",{length:64}).notNull(),
 purpose:varchar("purpose",{length:16}).notNull(),
 expiresAt:timestamp("expires_at",{withTimezone:true}).notNull(),
 consumedAt:timestamp("consumed_at",{withTimezone:true}),
});
export const patientBookingQuotas = pgTable("patient_booking_quotas",{
 id:serial("id").primaryKey(),
 clinicId:integer("clinic_id").references(()=>clinics.id,{onDelete:"restrict"}),
 day:varchar("day",{length:10}).notNull(),
 patientId:integer("patient_id").notNull(),
 phoneHash:varchar("phone_hash",{length:64}).notNull(),
 deviceHash:varchar("device_hash",{length:64}).notNull(),
 requestId:varchar("request_id",{length:64}).notNull(),
 appointmentId:integer("appointment_id").notNull(),
 createdAt:timestamp("created_at",{withTimezone:true}).notNull().defaultNow(),
},t=>[uniqueIndex("patient_booking_patient_day_unique").on(t.patientId,t.day),uniqueIndex("patient_booking_phone_day_unique").on(t.phoneHash,t.day),uniqueIndex("patient_booking_device_day_unique").on(t.deviceHash,t.day),uniqueIndex("patient_booking_device_request_unique").on(t.deviceHash,t.requestId)]);
