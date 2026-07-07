import { EditBookingScreen } from "@/components/bookings/EditBookingScreen";

// `params` is a Promise under Next 15's async request APIs.
export default async function EditBookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <EditBookingScreen id={id} />;
}
