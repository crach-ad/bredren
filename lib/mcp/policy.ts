import { createClient } from "@/lib/db/supabase-server";
import { requiresApproval } from "./tools";

export interface ApprovalRequest {
  workspaceId: string;
  toolName: string;
  toolParams: Record<string, unknown>;
  previewData?: Record<string, unknown>;
}

export interface ApprovalResult {
  approved: boolean;
  approvalId?: string;
  reason?: string;
}

/**
 * Check if a tool call requires approval and create a pending approval if needed
 */
export async function checkApproval(
  request: ApprovalRequest
): Promise<ApprovalResult> {
  if (!requiresApproval(request.toolName)) {
    return { approved: true };
  }

  const supabase = createClient();

  // Create pending approval
  const { data, error } = await supabase
    .from("pending_approvals")
    .insert({
      workspace_id: request.workspaceId,
      tool_name: request.toolName,
      tool_params: request.toolParams,
      preview_data: request.previewData || null,
      status: "pending",
    })
    .select()
    .single();

  if (error) {
    throw new Error(`Failed to create approval request: ${error.message}`);
  }

  return {
    approved: false,
    approvalId: data.id,
    reason: `This action requires your approval. Approval ID: ${data.id}`,
  };
}

/**
 * Get a pending approval by ID
 */
export async function getApproval(approvalId: string, workspaceId: string) {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("pending_approvals")
    .select("*")
    .eq("id", approvalId)
    .eq("workspace_id", workspaceId)
    .single();

  if (error) {
    throw new Error(`Failed to get approval: ${error.message}`);
  }

  return data;
}

/**
 * Approve a pending action
 */
export async function approveAction(
  approvalId: string,
  workspaceId: string
): Promise<{
  toolName: string;
  toolParams: Record<string, unknown>;
}> {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("pending_approvals")
    .update({
      status: "approved",
      resolved_at: new Date().toISOString(),
    })
    .eq("id", approvalId)
    .eq("workspace_id", workspaceId)
    .eq("status", "pending")
    .select()
    .single();

  if (error || !data) {
    throw new Error("Approval not found or already resolved");
  }

  return {
    toolName: data.tool_name,
    toolParams: data.tool_params as Record<string, unknown>,
  };
}

/**
 * Reject a pending action
 */
export async function rejectAction(
  approvalId: string,
  workspaceId: string
): Promise<void> {
  const supabase = createClient();

  const { error } = await supabase
    .from("pending_approvals")
    .update({
      status: "rejected",
      resolved_at: new Date().toISOString(),
    })
    .eq("id", approvalId)
    .eq("workspace_id", workspaceId)
    .eq("status", "pending");

  if (error) {
    throw new Error(`Failed to reject action: ${error.message}`);
  }
}

/**
 * Get all pending approvals for a workspace
 */
export async function getPendingApprovals(workspaceId: string) {
  const supabase = createClient();

  const { data, error } = await supabase
    .from("pending_approvals")
    .select("*")
    .eq("workspace_id", workspaceId)
    .eq("status", "pending")
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(`Failed to get pending approvals: ${error.message}`);
  }

  return data;
}

/**
 * Log a tool execution to the audit log
 */
export async function logToolExecution(
  workspaceId: string,
  toolName: string,
  toolParams: Record<string, unknown>,
  result: unknown,
  status: "success" | "error" | "rejected",
  approvalId?: string
): Promise<void> {
  const supabase = createClient();

  const { error } = await supabase.from("audit_logs").insert({
    workspace_id: workspaceId,
    tool_name: toolName,
    tool_params: toolParams,
    result: result as Record<string, unknown>,
    status,
    approval_id: approvalId || null,
  });

  if (error) {
    console.error("Failed to log tool execution:", error);
  }
}
