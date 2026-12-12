import "server-only";

type SP = Record<string, string | string[] | undefined>;

export const PAGE_SIZE = 50;

/** First value of a query param, trimmed and length-capped. */
export const param = (sp: SP, key: string, max = 80) => (typeof sp[key] === "string" ? (sp[key] as string).trim().slice(0, max) : "");

/** 1-based page number, clamped to 1..1000. */
export const pageOf = (sp: SP) => Math.min(Math.max(Number.parseInt(param(sp, "page", 4), 10) || 1, 1), 1000);

/** ILIKE pattern with %, _ and \ escaped. */
export const likeOf = (q: string) => `%${q.replace(/[\\%_]/g, "\\$&")}%`;
