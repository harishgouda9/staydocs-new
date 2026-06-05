import { redirect } from "next/navigation";

// Root entry → the Today tab is the app's home (03-APP-FLOW §1).
export default function RootPage() {
  redirect("/today");
}
