import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/config";
import { createClient } from "@/lib/db/supabase-server";
import { TasksPanel } from "@/components/dashboard/TasksPanel";

export default async function TasksPage() {
  const session = await getServerSession(authOptions);
  const supabase = createClient();

  const { data: workspace } = await supabase
    .from("workspaces")
    .select("id")
    .eq("user_id", (session?.user as any).id)
    .single();

  const { data: tasks } = await supabase
    .from("tasks")
    .select("*")
    .eq("workspace_id", workspace?.id)
    .order("created_at", { ascending: false });

  return <TasksPanel tasks={tasks || []} workspaceId={workspace?.id || ""} />;
}
