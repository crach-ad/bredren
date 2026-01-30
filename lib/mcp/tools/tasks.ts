import { Tool, ToolContext } from "./index";
import { createClient } from "@/lib/db/supabase-server";

export const tasksTools: Tool[] = [
  {
    name: "tasks_create",
    description: "Create a new task in the workspace",
    inputSchema: {
      type: "object",
      properties: {
        title: {
          type: "string",
          description: "The task title",
        },
        description: {
          type: "string",
          description: "Optional task description",
        },
        dueDate: {
          type: "string",
          description: "Optional due date in ISO 8601 format",
        },
        source: {
          type: "string",
          description: "Source of the task (e.g., 'chat', 'email')",
        },
        sourceId: {
          type: "string",
          description: "ID of the source (e.g., email ID if from email)",
        },
      },
      required: ["title"],
    },
    requiresApproval: false,
    execute: async (input, context: ToolContext) => {
      const { title, description, dueDate, source, sourceId } = input as {
        title: string;
        description?: string;
        dueDate?: string;
        source?: string;
        sourceId?: string;
      };

      const supabase = createClient();

      const { data, error } = await supabase
        .from("tasks")
        .insert({
          workspace_id: context.workspaceId,
          title,
          description: description || null,
          status: "pending",
          due_date: dueDate || null,
          source: source || "chat",
          source_id: sourceId || null,
        })
        .select()
        .single();

      if (error) {
        throw new Error(`Failed to create task: ${error.message}`);
      }

      return {
        success: true,
        task: data,
        message: `Task "${title}" created successfully.`,
      };
    },
  },
  {
    name: "tasks_list",
    description: "List tasks in the workspace with optional filters",
    inputSchema: {
      type: "object",
      properties: {
        status: {
          type: "string",
          enum: ["pending", "in_progress", "completed"],
          description: "Filter by status",
        },
        limit: {
          type: "number",
          description: "Maximum number of tasks to return (default: 20)",
        },
      },
    },
    requiresApproval: false,
    execute: async (input, context: ToolContext) => {
      const { status, limit = 20 } = input as {
        status?: string;
        limit?: number;
      };

      const supabase = createClient();

      let query = supabase
        .from("tasks")
        .select("*")
        .eq("workspace_id", context.workspaceId)
        .order("created_at", { ascending: false })
        .limit(limit);

      if (status) {
        query = query.eq("status", status);
      }

      const { data, error } = await query;

      if (error) {
        throw new Error(`Failed to list tasks: ${error.message}`);
      }

      return {
        tasks: data,
        count: data.length,
      };
    },
  },
  {
    name: "tasks_update",
    description: "Update a task's status or details",
    inputSchema: {
      type: "object",
      properties: {
        taskId: {
          type: "string",
          description: "The ID of the task to update",
        },
        title: {
          type: "string",
          description: "New title for the task",
        },
        description: {
          type: "string",
          description: "New description for the task",
        },
        status: {
          type: "string",
          enum: ["pending", "in_progress", "completed"],
          description: "New status for the task",
        },
        dueDate: {
          type: "string",
          description: "New due date in ISO 8601 format",
        },
      },
      required: ["taskId"],
    },
    requiresApproval: false,
    execute: async (input, context: ToolContext) => {
      const { taskId, title, description, status, dueDate } = input as {
        taskId: string;
        title?: string;
        description?: string;
        status?: string;
        dueDate?: string;
      };

      const supabase = createClient();

      const updates: Record<string, any> = {};
      if (title !== undefined) updates.title = title;
      if (description !== undefined) updates.description = description;
      if (status !== undefined) {
        updates.status = status;
        if (status === "completed") {
          updates.completed_at = new Date().toISOString();
        }
      }
      if (dueDate !== undefined) updates.due_date = dueDate;

      const { data, error } = await supabase
        .from("tasks")
        .update(updates)
        .eq("id", taskId)
        .eq("workspace_id", context.workspaceId)
        .select()
        .single();

      if (error) {
        throw new Error(`Failed to update task: ${error.message}`);
      }

      return {
        success: true,
        task: data,
        message: "Task updated successfully.",
      };
    },
  },
  {
    name: "tasks_delete",
    description: "Delete a task",
    inputSchema: {
      type: "object",
      properties: {
        taskId: {
          type: "string",
          description: "The ID of the task to delete",
        },
      },
      required: ["taskId"],
    },
    requiresApproval: false,
    execute: async (input, context: ToolContext) => {
      const { taskId } = input as { taskId: string };

      const supabase = createClient();

      const { error } = await supabase
        .from("tasks")
        .delete()
        .eq("id", taskId)
        .eq("workspace_id", context.workspaceId);

      if (error) {
        throw new Error(`Failed to delete task: ${error.message}`);
      }

      return {
        success: true,
        message: "Task deleted successfully.",
      };
    },
  },
];
