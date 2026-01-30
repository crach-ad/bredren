import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/config";
import { createClient } from "@/lib/db/supabase-server";
import { AuditPanel } from "@/components/dashboard/AuditPanel";

export default async function AuditPage() {
  const session = await getServerSession(authOptions);
  const supabase = createClient();

  const { data: workspace } = await supabase
    .from("workspaces")
    .select("id")
    .eq("user_id", (session?.user as any).id)
    .single();

  const { data: logs } = await supabase
    .from("audit_logs")
    .select("*")
    .eq("workspace_id", workspace?.id)
    .order("created_at", { ascending: false })
    .limit(100);

  return <AuditPanel logs={logs || []} />;
}
