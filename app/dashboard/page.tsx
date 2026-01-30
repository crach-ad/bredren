import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/config";
import { createClient } from "@/lib/db/supabase-server";
import { ChatInterface } from "@/components/chat/ChatInterface";

export default async function DashboardPage() {
  const session = await getServerSession(authOptions);
  const supabase = createClient();

  // Get workspace
  const { data: workspace } = await supabase
    .from("workspaces")
    .select("*")
    .eq("user_id", (session?.user as any).id)
    .single();

  // Get recent chat messages
  const { data: messages } = await supabase
    .from("chat_messages")
    .select("*")
    .eq("workspace_id", workspace?.id)
    .order("created_at", { ascending: true })
    .limit(50);

  return (
    <ChatInterface
      workspaceId={workspace?.id || ""}
      initialMessages={
        messages?.map((m) => ({
          id: m.id,
          role: m.role as "user" | "assistant",
          content: m.content,
          toolCalls: m.tool_calls,
          createdAt: m.created_at,
        })) || []
      }
    />
  );
}
