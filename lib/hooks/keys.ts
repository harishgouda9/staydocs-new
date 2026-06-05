/** React Query keys for booking data — one cache the form and Today both read. */
export const bookingKeys = {
  /** Rooms + non-cancelled current bookings (real fetch or demo store). */
  active: ["bookings", "active"] as const,
};
