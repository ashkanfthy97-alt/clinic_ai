/**
 * Loads .env.local / .env (Next.js convention) into process.env.
 *
 * Import this module FIRST in every standalone db script, before any
 * module that reads DATABASE_URL at evaluation time (e.g. ./index).
 * ESM guarantees imports evaluate in listed order.
 */
import nextEnv from "@next/env";

nextEnv.loadEnvConfig(process.cwd());
