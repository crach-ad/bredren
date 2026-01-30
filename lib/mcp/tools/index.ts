import { gmailTools } from "./gmail";
import { tasksTools } from "./tasks";
import { docsTools } from "./docs";
import { calendarTools } from "./calendar";

export interface Tool {
  name: string;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, unknown>;
    required?: string[];
  };
  requiresApproval: boolean;
  execute: (
    input: Record<string, unknown>,
    context: ToolContext
  ) => Promise<unknown>;
}

export interface ToolContext {
  workspaceId: string;
  workspaceName: string;
  userId: string;
  accessToken: string;
}

// Combine all tools
export const tools: Tool[] = [
  ...gmailTools,
  ...tasksTools,
  ...docsTools,
  ...calendarTools,
];

// Get tools by name
export function getTool(name: string): Tool | undefined {
  return tools.find((t) => t.name === name);
}

// Check if a tool requires approval
export function requiresApproval(toolName: string): boolean {
  const tool = getTool(toolName);
  return tool?.requiresApproval ?? false;
}

// Get all tools that require approval
export function getApprovalRequiredTools(): string[] {
  return tools.filter((t) => t.requiresApproval).map((t) => t.name);
}
