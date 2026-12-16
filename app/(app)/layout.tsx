import { Suspense } from "react";
import { redirect } from "next/navigation";
import { AppDataProvider } from "@/components/app/AppData";
import { AppShell } from "@/components/app/AppShell";
import { createClient } from "@/lib/supabase/server";

// Shared by Inbox, Library and Notes, and kept between them.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/");

  return (
    <Suspense>
      <AppDataProvider userEmail={data.user.email ?? undefined}>
        <AppShell>{children}</AppShell>
      </AppDataProvider>
    </Suspense>
  );
}
