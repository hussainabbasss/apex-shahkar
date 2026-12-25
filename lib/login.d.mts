import type { SupabaseClient } from "@supabase/supabase-js";
export const LOGIN_PATTERN: RegExp;
export function cleanLogin(id: unknown): string;
export function loginEmail(id: string): string;
export function setupLink(db: SupabaseClient, id: string, origin: string): Promise<string>;
