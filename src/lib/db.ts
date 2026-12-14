import type { Database } from "./supabase/database.types";

type Tables = Database["public"]["Tables"];
export type Row<T extends keyof Tables> = Tables[T]["Row"];
export type Insert<T extends keyof Tables> = Tables[T]["Insert"];

/**
 * For tables whose space_id is derived by a database trigger (and which clients
 * are not granted to write), the generated types still list it as required.
 */
export function derived<T extends keyof Tables>(_table: T, row: Omit<Insert<T>, "space_id">): Insert<T> {
  return row as Insert<T>;
}
