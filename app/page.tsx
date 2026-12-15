import { redirect } from "next/navigation";

import ChatApp from "@/components/ChatApp";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Home() {
  const user = await getCurrentUser();

  if (!user) redirect("/login");

  return <ChatApp initialUser={user} />;
}
