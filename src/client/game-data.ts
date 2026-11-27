import type { Data, Json } from "../shared/types";
export function getString(data: Data, key: string, fallback = ""): string {
  const value = data[key];
  return typeof value === "string" ? value : fallback;
}
export function getNumber(data: Data, key: string, fallback = 0): number {
  const value = data[key];
  return typeof value === "number" ? value : fallback;
}
export function getArray(data: Data, key: string): Json[] {
  const value = data[key];
  return Array.isArray(value) ? value : [];
}
export function getObject(data: Data, key: string): Data {
  const value = data[key];
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value
    : {};
}
