import { BookingDetail } from "@/components/bookings/BookingDetail";

// `params` is a Promise under Next 15's async request APIs.
export default async function BookingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <BookingDetail id={id} />;
}
