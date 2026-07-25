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

// Billing (0003_billing.sql; 'half_yearly' added in 0007_per_property_plans.sql).
export type PlanType = "monthly" | "half_yearly" | "annual";
export type SubStatus = "pending" | "active" | "expired";

// Plan tier (0006_channex.sql). plan_type is the billing period; plan_tier is
// which paid plan an active subscription grants.
export type PlanTier = "free" | "pro" | "max";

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
      profiles: {
        Row: {
          id: string;
          active_property_id: string | null;
          updated_at: string;
        };
        Insert: {
          id: string;
          active_property_id?: string | null;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["profiles"]["Insert"]>;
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
          /** Guest agreed at check-in to a message after checkout (0011). */
          feedback_opt_in: boolean;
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
          feedback_opt_in?: boolean;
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
          property_id: string | null;
          month: string;
          scan_count: number;
        };
        Insert: {
          id?: string;
          owner_id: string;
          property_id?: string | null;
          month: string;
          scan_count?: number;
        };
        Update: Partial<Database["public"]["Tables"]["ocr_usage"]["Insert"]>;
        Relationships: [];
      };
      channels: {
        Row: {
          id: string;
          property_id: string;
          channel_type: BookingSource;
          ical_url: string;
          // { mode: "room" | "room_type"; room_ids: string[] }
          room_mapping: Record<string, unknown>;
          export_token: string;
          last_synced_at: string | null;
          sync_error: string | null;
          auto_sync_enabled: boolean;
          sync_method: string; // 'ical' | 'channex' (0006_channex.sql)
          created_at: string;
        };
        Insert: {
          id?: string;
          property_id: string;
          channel_type: BookingSource;
          ical_url: string;
          room_mapping?: Record<string, unknown>;
          export_token?: string;
          last_synced_at?: string | null;
          sync_error?: string | null;
          auto_sync_enabled?: boolean;
          sync_method?: string; // 'ical' | 'channex' (0006_channex.sql)
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["channels"]["Insert"]>;
        Relationships: [];
      };
      sync_conflicts: {
        Row: {
          id: string;
          property_id: string;
          channel_id: string | null;
          room_id: string | null;
          incoming_uid: string | null;
          incoming_guest: string | null;
          incoming_check_in: string | null;
          incoming_check_out: string | null;
          conflicting_booking_id: string | null;
          status: string;
          raw_event: Record<string, unknown> | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          property_id: string;
          channel_id?: string | null;
          room_id?: string | null;
          incoming_uid?: string | null;
          incoming_guest?: string | null;
          incoming_check_in?: string | null;
          incoming_check_out?: string | null;
          conflicting_booking_id?: string | null;
          status?: string;
          raw_event?: Record<string, unknown> | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["sync_conflicts"]["Insert"]>;
        Relationships: [];
      };
      notifications: {
        Row: {
          id: string;
          owner_id: string;
          /** Null = account-level (billing/renewal) — shows on every property. */
          property_id: string | null;
          type: string;
          title: string;
          body: string | null;
          related_entity_id: string | null;
          related_entity_type: string | null;
          read: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          property_id?: string | null;
          type: string;
          title: string;
          body?: string | null;
          related_entity_id?: string | null;
          related_entity_type?: string | null;
          read?: boolean;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["notifications"]["Insert"]>;
        Relationships: [];
      };
      subscriptions: {
        Row: {
          id: string;
          owner_id: string;
          property_id: string | null;
          plan: PlanType | null;
          status: SubStatus;
          tier: PlanTier;
          razorpay_order_id: string | null;
          razorpay_payment_id: string | null;
          period_start: string | null;
          period_end: string | null;
          created_at: string | null;
          updated_at: string | null;
        };
        Insert: {
          id?: string;
          owner_id: string;
          property_id?: string | null;
          plan?: PlanType | null;
          status?: SubStatus;
          tier?: PlanTier;
          razorpay_order_id?: string | null;
          razorpay_payment_id?: string | null;
          period_start?: string | null;
          period_end?: string | null;
          created_at?: string | null;
          updated_at?: string | null;
        };
        Update: Partial<Database["public"]["Tables"]["subscriptions"]["Insert"]>;
        Relationships: [];
      };
      whatsapp_recipients: {
        Row: {
          id: string;
          property_id: string;
          name: string | null;
          phone_e164: string;
          active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          property_id: string;
          name?: string | null;
          phone_e164: string;
          active?: boolean;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["whatsapp_recipients"]["Insert"]>;
        Relationships: [];
      };
      whatsapp_settings: {
        Row: {
          property_id: string;
          enabled: boolean;
          send_time_local: string;
          timezone: string;
          updated_at: string;
        };
        Insert: {
          property_id: string;
          enabled?: boolean;
          send_time_local?: string;
          timezone?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["whatsapp_settings"]["Insert"]>;
        Relationships: [];
      };
      whatsapp_log: {
        Row: {
          id: string;
          property_id: string;
          recipient_phone: string;
          send_date: string;
          status: string;
          provider_message_id: string | null;
          error: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          property_id: string;
          recipient_phone: string;
          send_date: string;
          status: string;
          provider_message_id?: string | null;
          error?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["whatsapp_log"]["Insert"]>;
        Relationships: [];
      };
      // Guest feedback requests, Max only (0011_guest_feedback.sql).
      feedback_settings: {
        Row: {
          property_id: string;
          enabled: boolean;
          send_time_local: string;
          google_review_url: string | null;
          timezone: string;
          updated_at: string;
        };
        Insert: {
          property_id: string;
          enabled?: boolean;
          send_time_local?: string;
          google_review_url?: string | null;
          timezone?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["feedback_settings"]["Insert"]>;
        Relationships: [];
      };
      feedback_log: {
        Row: {
          id: string;
          property_id: string;
          booking_id: string | null;
          /** Masked (first name + last 4 digits) — never the full phone. */
          guest_ref: string;
          send_date: string;
          status: string;
          provider_message_id: string | null;
          error: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          property_id: string;
          booking_id?: string | null;
          guest_ref: string;
          send_date: string;
          status: string;
          provider_message_id?: string | null;
          error?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["feedback_log"]["Insert"]>;
        Relationships: [];
      };
      channex_connections: {
        Row: {
          property_id: string;
          channex_property_id: string;
          status: string; // 'setup' | 'active' | 'error' | 'disabled'
          active_channel_types: BookingSource[];
          last_full_sync_at: string | null;
          sync_error: string | null;
          created_at: string;
        };
        Insert: {
          property_id: string;
          channex_property_id: string;
          status?: string;
          active_channel_types?: BookingSource[];
          last_full_sync_at?: string | null;
          sync_error?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["channex_connections"]["Insert"]>;
        Relationships: [];
      };
      channex_room_types: {
        Row: {
          id: string;
          property_id: string;
          name: string;
          room_ids: string[];
          occupancy: number;
          base_rate: number;
          channex_room_type_id: string | null;
          channex_rate_plan_id: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          property_id: string;
          name: string;
          room_ids: string[];
          occupancy?: number;
          base_rate: number;
          channex_room_type_id?: string | null;
          channex_rate_plan_id?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["channex_room_types"]["Insert"]>;
        Relationships: [];
      };
      channex_outbox: {
        Row: {
          id: number;
          property_id: string;
          kind: string; // 'availability' | 'restrictions'
          date_from: string;
          date_to: string;
          channex_room_type_id: string | null;
          status: string; // 'pending' | 'sent' | 'failed'
          attempts: number;
          next_attempt_at: string;
          created_at: string;
        };
        Insert: {
          id?: number;
          property_id: string;
          kind: string;
          date_from: string;
          date_to: string;
          channex_room_type_id?: string | null;
          status?: string;
          attempts?: number;
          next_attempt_at?: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["channex_outbox"]["Insert"]>;
        Relationships: [];
      };
      channex_booking_revisions: {
        Row: {
          revision_id: string;
          channex_booking_id: string;
          property_id: string | null;
          kind: string | null;
          staydocs_booking_id: string | null;
          outcome: string;
          raw: Record<string, unknown> | null;
          processed_at: string;
        };
        Insert: {
          revision_id: string;
          channex_booking_id: string;
          property_id?: string | null;
          kind?: string | null;
          staydocs_booking_id?: string | null;
          outcome: string;
          raw?: Record<string, unknown> | null;
          processed_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["channex_booking_revisions"]["Insert"]>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      owns_property: { Args: { p_property_id: string }; Returns: boolean };
      owns_room: { Args: { p_room_id: string }; Returns: boolean };
      // Atomic per-property, per-month scan increment (0007). Returns the new count.
      increment_ocr_usage: { Args: { p_property_id: string }; Returns: number };
      // Pro check — true if ANY of the owner's properties is paid (0003; 0007 rewire).
      current_user_is_pro: { Args: Record<string, never>; Returns: boolean };
      // Caller's active plan tier, or 'free' when no active row (0006_channex.sql).
      current_user_tier: { Args: Record<string, never>; Returns: PlanTier };
      // A specific property's active tier / paid state, or 'free'/false (0007).
      property_tier: { Args: { p_property_id: string }; Returns: PlanTier };
      property_is_paid: { Args: { p_property_id: string }; Returns: boolean };
    };
    Enums: {
      booking_status: BookingStatus;
      booking_source: BookingSource;
      plan_type: PlanType;
      sub_status: SubStatus;
      plan_tier: PlanTier;
    };
    CompositeTypes: Record<string, never>;
  };
}
