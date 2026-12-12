// Prints the SQL Better Auth needs for lib/auth.ts (does not execute it). Paste into the shared migrate.js.
import { getMigrations } from "better-auth/db/migration";
import { auth } from "../lib/auth.ts";
const { compileMigrations, toBeCreated, toBeAdded } = await getMigrations(auth.options);
console.error("tables to create:", toBeCreated.map((t) => t.table).join(", ") || "none", "| columns to add:", toBeAdded.length);
console.log(await compileMigrations());
process.exit(0);
