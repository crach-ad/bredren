import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/config";
import { createClient } from "@/lib/db/supabase-server";
import {
  getPendingApprovals,
  approveAction,
  rejectAction,
  logToolExecution,
} from "@/lib/mcp/policy";
import { getTool } from "@/lib/mcp/tools";
import { getValidAccessToken, TokenRefreshError } from "@/lib/auth/refresh-token";

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const workspaceId = request.nextUrl.searchParams.get("workspaceId");

    if (!workspaceId) {
      return NextResponse.json(
        { error: "workspaceId is required" },
        { status: 400 }
      );
    }

    // Verify workspace ownership
    const supabase = createClient();
    const { data: workspace } = await supabase
      .from("workspaces")
      .select("id")
      .eq("id", workspaceId)
      .eq("user_id", (session.user as any).id)
      .single();

    if (!workspace) {
      return NextResponse.json(
        { error: "Workspace not found" },
        { status: 404 }
      );
    }

    const approvals = await getPendingApprovals(workspaceId);

    return NextResponse.json({ approvals });
  } catch (error) {
    console.error("Get approvals error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);

    if (!session?.user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { approvalId, workspaceId, action } = await request.json();

    if (!approvalId || !workspaceId || !action) {
      return NextResponse.json(
        { error: "approvalId, workspaceId, and action are required" },
        { status: 400 }
      );
    }

    if (!["approve", "reject"].includes(action)) {
      return NextResponse.json(
        { error: "action must be 'approve' or 'reject'" },
        { status: 400 }
      );
    }

    // Verify workspace ownership
    const supabase = createClient();
    const { data: workspace } = await supabase
      .from("workspaces")
      .select("id")
      .eq("id", workspaceId)
      .eq("user_id", (session.user as any).id)
      .single();

    if (!workspace) {
      return NextResponse.json(
        { error: "Workspace not found" },
        { status: 404 }
      );
    }

    if (action === "reject") {
      await rejectAction(approvalId, workspaceId);
      await logToolExecution(
        workspaceId,
        "unknown",
        {},
        { rejected: true },
        "rejected",
        approvalId
      );

      return NextResponse.json({
        success: true,
        message: "Action rejected",
      });
    }

    // Approve and execute
    const { toolName, toolParams } = await approveAction(
      approvalId,
      workspaceId
    );

    const tool = getTool(toolName);

    if (!tool) {
      return NextResponse.json(
        { error: `Tool ${toolName} not found` },
        { status: 400 }
      );
    }

    // Get a valid (auto-refreshed) OAuth token
    let accessToken: string;
    try {
      accessToken = await getValidAccessToken((session.user as any).id);
    } catch (error) {
      if (error instanceof TokenRefreshError) {
        return NextResponse.json({ error: error.message }, { status: 401 });
      }
      throw error;
    }

    // Execute the tool
    try {
      const result = await tool.execute(toolParams, {
        workspaceId,
        workspaceName: "",
        userId: (session.user as any).id,
        accessToken,
      });

      await logToolExecution(
        workspaceId,
        toolName,
        toolParams,
        result,
        "success",
        approvalId
      );

      return NextResponse.json({
        success: true,
        result,
      });
    } catch (execError) {
      await logToolExecution(
        workspaceId,
        toolName,
        toolParams,
        { error: (execError as Error).message },
        "error",
        approvalId
      );

      return NextResponse.json(
        { error: (execError as Error).message },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error("Approval action error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
