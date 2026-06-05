import { EditBookingScreen } from "@/components/bookings/EditBookingScreen";

export default function EditBookingPage({ params }: { params: { id: string } }) {
  return <EditBookingScreen id={params.id} />;
}
