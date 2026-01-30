import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { authOptions } from "@/lib/auth/config";
import { createClient } from "@/lib/db/supabase-server";
import { Sidebar } from "@/components/dashboard/Sidebar";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getServerSession(authOptions);

  if (!session?.user) {
    redirect("/");
  }

  const supabase = createClient();

  // Get user's workspace
  const { data: workspace } = await supabase
    .from("workspaces")
    .select("*")
    .eq("user_id", (session.user as any).id)
    .single();

  if (!workspace) {
    // Create default workspace
    const { data: newWorkspace } = await supabase
      .from("workspaces")
      .insert({
        user_id: (session.user as any).id,
        name: "My Workspace",
        slug: `workspace-${(session.user as any).id.slice(0, 8)}`,
        tool_permissions: {
          gmail: true,
          docs: true,
          tasks: true,
          calendar: true,
        },
      })
      .select()
      .single();

    if (!newWorkspace) {
      throw new Error("Failed to create workspace");
    }
  }

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-900">
      <Sidebar user={session.user} workspace={workspace!} />
      <main className="flex-1 overflow-hidden">{children}</main>
    </div>
  );
}
