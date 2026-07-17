/**
 * Booking-source presentation: labels, legacy dot tokens, and highlighted badges.
 *
 * Known platforms use their brand color. Unknown/custom sources still render with
 * a readable, stable color derived from the platform name, so future OTA names do
 * not need UI code changes just to show up cleanly.
 */
import type { BookingSource } from "./database.types";

interface SourceBrand {
  label: string;
  color: string;
}

export interface SourceDisplayMeta {
  label: string;
  color: string;
  background: string;
  border: string;
}

const SOURCE_BRANDS: Record<string, SourceBrand> = {
  walk_in: { label: "Walk-in", color: "#8A8580" },
  call: { label: "Call", color: "#8A8580" },
  direct: { label: "Direct", color: "#3D9960" },
  airbnb: { label: "Airbnb", color: "#FF385C" },
  booking: { label: "Booking.com", color: "#003B95" },
  agoda: { label: "Agoda", color: "#FF5A00" },
  mmt: { label: "MakeMyTrip", color: "#E7262E" },
  expedia: { label: "Expedia", color: "#00355F" },
  goibibo: { label: "Goibibo", color: "#E24628" },
  hotels_com: { label: "Hotels.com", color: "#D32F2F" },
  oyo: { label: "OYO", color: "#EE2E24" },
  tripadvisor: { label: "Tripadvisor", color: "#00AF87" },
  vrbo: { label: "Vrbo", color: "#245ABC" },
};

const SOURCE_ALIASES: Record<string, string> = {
  "booking.com": "booking",
  booking_com: "booking",
  make_my_trip: "mmt",
  make_mytrip: "mmt",
  makemytrip: "mmt",
  ingommt: "mmt",
  walkin: "walk_in",
  walk_in: "walk_in",
  walk_inn: "walk_in",
  walk_in_guest: "walk_in",
  hotels: "hotels_com",
  "hotels.com": "hotels_com",
  hotels_com: "hotels_com",
  go_ibibo: "goibibo",
};

export const SOURCE_LABEL: Record<BookingSource, string> = {
  walk_in: SOURCE_BRANDS.walk_in.label,
  call: SOURCE_BRANDS.call.label,
  direct: SOURCE_BRANDS.direct.label,
  airbnb: SOURCE_BRANDS.airbnb.label,
  booking: SOURCE_BRANDS.booking.label,
  agoda: SOURCE_BRANDS.agoda.label,
  mmt: SOURCE_BRANDS.mmt.label,
};

export const SOURCE_DOT: Record<BookingSource, string> = {
  walk_in: "bg-ch-manual",
  call: "bg-ch-manual",
  direct: "bg-ch-direct",
  airbnb: "bg-ch-airbnb",
  booking: "bg-ch-booking",
  agoda: "bg-ch-agoda",
  mmt: "bg-ch-mmt",
};

export function getSourceDisplayMeta(source: string): SourceDisplayMeta {
  const raw = source.trim() || "direct";
  const key = sourceKey(raw);
  const brand = SOURCE_BRANDS[key];
  const palette = brand ? paletteFromHex(brand.color) : paletteFromName(key);

  return {
    label: brand?.label ?? titleFromSource(raw),
    ...palette,
  };
}

function sourceKey(source: string): string {
  const key = source.trim().toLowerCase().replace(/[\s-]+/g, "_");
  return SOURCE_ALIASES[key] ?? key;
}

function paletteFromHex(hex: string): Omit<SourceDisplayMeta, "label"> {
  const rgb = hexToRgb(hex);
  if (!rgb) return paletteFromName(hex);
  return {
    color: hex,
    background: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.1)`,
    border: `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.28)`,
  };
}

function paletteFromName(name: string): Omit<SourceDisplayMeta, "label"> {
  const hue = hashHue(name);
  return {
    color: `hsl(${hue} 58% 34%)`,
    background: `hsl(${hue} 58% 34% / 0.1)`,
    border: `hsl(${hue} 58% 34% / 0.28)`,
  };
}

function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const match = /^#([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!match) return null;
  return {
    r: parseInt(match[1], 16),
    g: parseInt(match[2], 16),
    b: parseInt(match[3], 16),
  };
}

function hashHue(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) >>> 0;
  }
  return hash % 360;
}

function titleFromSource(source: string): string {
  return source
    .trim()
    .replace(/[_-]+/g, " ")
    .replace(/\s+/g, " ")
    .split(" ")
    .filter(Boolean)
    .map((part) =>
      part.length <= 3 && part === part.toUpperCase()
        ? part
        : part.charAt(0).toUpperCase() + part.slice(1).toLowerCase(),
    )
    .join(" ");
}
