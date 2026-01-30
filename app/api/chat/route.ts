import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/config";
import { chatWithTools, Message } from "@/lib/ai/claude";
import { createClient } from "@/lib/db/supabase-server";
import { logToolExecution } from "@/lib/mcp/policy";
import { getValidAccessToken, TokenRefreshError } from "@/lib/auth/refresh-token";
import { createLogger } from "@/lib/logger";

const log = createLogger("chat-api");

export async function POST(request: NextRequest) {
  const requestId = crypto.randomUUID().slice(0, 8);

  try {
    const session = await getServerSession(authOptions);

    if (!session?.user) {
      log.warn("Unauthorized request", { requestId });
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const userId = (session.user as any).id;
    const { messages, workspaceId } = await request.json();

    log.info("Chat request received", {
      requestId,
      userId,
      workspaceId,
      messageCount: messages?.length,
    });

    if (!messages || !Array.isArray(messages)) {
      return NextResponse.json(
        { error: "Messages array is required" },
        { status: 400 }
      );
    }

    const supabase = createClient();

    // Get workspace
    const { data: workspace, error: workspaceError } = await supabase
      .from("workspaces")
      .select("*")
      .eq("id", workspaceId)
      .eq("user_id", userId)
      .single();

    if (workspaceError || !workspace) {
      log.warn("Workspace not found", { requestId, workspaceId, userId, error: workspaceError?.message });
      return NextResponse.json(
        { error: "Workspace not found" },
        { status: 404 }
      );
    }

    // Get a valid (auto-refreshed) OAuth token
    let accessToken: string;
    try {
      log.info("Refreshing access token", { requestId, userId });
      accessToken = await getValidAccessToken(userId);
      log.info("Access token ready", { requestId });
    } catch (error) {
      if (error instanceof TokenRefreshError) {
        log.error("Token refresh failed", error, { requestId, userId });
        return NextResponse.json({ error: error.message }, { status: 401 });
      }
      throw error;
    }

    // Save user message
    const userMessage = messages[messages.length - 1];
    if (userMessage.role === "user") {
      await supabase.from("chat_messages").insert({
        workspace_id: workspaceId,
        role: "user",
        content: userMessage.content,
      });
    }

    // Call Claude with tools
    log.info("Calling chatWithTools", { requestId, workspaceId });
    const result = await chatWithTools(
      messages as Message[],
      {
        workspaceId,
        workspaceName: workspace.name,
        userId,
        accessToken,
      }
    );

    log.info("chatWithTools completed", {
      requestId,
      toolCallCount: result.toolCalls.length,
      responseLength: result.response.length,
    });

    // Log tool calls to audit log
    for (const toolCall of result.toolCalls) {
      const isError =
        toolCall.result &&
        typeof toolCall.result === "object" &&
        "error" in (toolCall.result as Record<string, unknown>);

      const status = isError ? "error" : "success";

      if (isError) {
        log.error(`Tool call failed: ${toolCall.name}`, undefined, {
          requestId,
          input: toolCall.input,
          result: toolCall.result,
        });
      }

      await logToolExecution(
        workspaceId,
        toolCall.name,
        toolCall.input,
        toolCall.result,
        status as "success" | "error"
      );
    }

    // Save assistant message
    await supabase.from("chat_messages").insert({
      workspace_id: workspaceId,
      role: "assistant",
      content: result.response,
      tool_calls: result.toolCalls.length > 0 ? result.toolCalls : null,
    });

    log.info("Chat request completed", { requestId });

    return NextResponse.json({
      response: result.response,
      toolCalls: result.toolCalls,
    });
  } catch (error) {
    log.error("Unhandled chat API error", error, { requestId });
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
