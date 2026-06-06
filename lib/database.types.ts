/**
 * Database types for the 0001_core schema (properties, rooms, bookings,
 * day_overrides). Mirrors supabase/migrations/0001_core.sql. Hand-written for
 * now; regenerate with `supabase gen types typescript` once the CLI is wired.
 */
export type BookingStatus = "confirmed" | "pending" | "cancelled";
export type BookingSource =
  | "walk_in"
  | "call"
  | "direct"
  | "airbnb"
  | "booking"
  | "agoda"
  | "mmt";

export interface Database {
  public: {
    Tables: {
      properties: {
        Row: {
          id: string;
          owner_id: string;
          name: string;
          location: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          name: string;
          location?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["properties"]["Insert"]>;
        Relationships: [];
      };
      rooms: {
        Row: {
          id: string;
          property_id: string;
          name: string;
          capacity: number;
          default_price: number;
          ical_export_token: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          property_id: string;
          name: string;
          capacity?: number;
          default_price?: number;
          ical_export_token?: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["rooms"]["Insert"]>;
        Relationships: [];
      };
      bookings: {
        Row: {
          id: string;
          client_id: string | null;
          room_id: string;
          guest_name: string;
          guest_phone: string | null;
          guest_email: string | null;
          total_guests: number | null;
          check_in: string;
          check_out: string;
          total_amount: number | null;
          paid_amount: number | null;
          source: BookingSource;
          channel_reservation_id: string | null;
          complimentary_breakfast: boolean | null;
          status: BookingStatus;
          notes: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          client_id?: string | null;
          room_id: string;
          guest_name: string;
          guest_phone?: string | null;
          guest_email?: string | null;
          total_guests?: number | null;
          check_in: string;
          check_out: string;
          total_amount?: number | null;
          paid_amount?: number | null;
          source?: BookingSource;
          channel_reservation_id?: string | null;
          complimentary_breakfast?: boolean | null;
          status?: BookingStatus;
          notes?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["bookings"]["Insert"]>;
        Relationships: [];
      };
      day_overrides: {
        Row: {
          id: string;
          room_id: string;
          date: string;
          price_override: number | null;
          is_blocked: boolean | null;
          note: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          room_id: string;
          date: string;
          price_override?: number | null;
          is_blocked?: boolean | null;
          note?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["day_overrides"]["Insert"]>;
        Relationships: [];
      };
      ocr_usage: {
        Row: {
          id: string;
          owner_id: string;
          month: string;
          scan_count: number;
        };
        Insert: {
          id?: string;
          owner_id: string;
          month: string;
          scan_count?: number;
        };
        Update: Partial<Database["public"]["Tables"]["ocr_usage"]["Insert"]>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      owns_property: { Args: { p_property_id: string }; Returns: boolean };
      owns_room: { Args: { p_room_id: string }; Returns: boolean };
      // Atomic per-month scan increment (0004_ocr_usage.sql). Returns the new count.
      increment_ocr_usage: { Args: Record<string, never>; Returns: number };
      // Pro check — ships with the billing migration (0003); absent until then.
      current_user_is_pro: { Args: Record<string, never>; Returns: boolean };
    };
    Enums: {
      booking_status: BookingStatus;
      booking_source: BookingSource;
    };
    CompositeTypes: Record<string, never>;
  };
}
