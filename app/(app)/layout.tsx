import { redirect } from "next/navigation";
import { BottomNav } from "@/components/nav/BottomNav";
import { WhatsNew } from "@/components/ui/WhatsNew";
import { createClient } from "@/lib/supabase/server";
import styles from "./layout.module.css";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) redirect("/login");

  return (
    <div className={styles.shell}>
      <main className={styles.main}>{children}</main>
      <BottomNav />
      <WhatsNew />
    </div>
  );
}
