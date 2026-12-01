import type { MeResponse } from "../types/api";

export const ADMIN_ROLES = ["ROLE_ADMIN", "ADMIN"] as const;

const LOCAL_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const ZONELESS_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/;

export function isAdministrator(session: MeResponse | null): boolean {
  return session?.roles.some((role) =>
    ADMIN_ROLES.some((administratorRole) => administratorRole === role),
  ) ?? false;
}

export function adminDateToApi(value: string): string | null {
  const normalized = value.trim();
  if (!LOCAL_DATE_TIME.test(normalized)) return null;

  const [datePart, timePart] = normalized.split("T");
  const [year, month, day] = datePart.split("-").map(Number);
  const [hour, minute] = timePart.split(":").map(Number);
  const date = new Date(year, month - 1, day, hour, minute);
  if (Number.isNaN(date.getTime())
    || date.getFullYear() !== year
    || date.getMonth() !== month - 1
    || date.getDate() !== day
    || date.getHours() !== hour
    || date.getMinutes() !== minute) {
    return null;
  }
  return date.toISOString().slice(0, 19);
}

export function adminDateInput(value: string | null): string {
  if (!value) return "";

  const date = new Date(ZONELESS_DATE_TIME.test(value) ? `${value}Z` : value);
  if (Number.isNaN(date.getTime())) return "";

  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
