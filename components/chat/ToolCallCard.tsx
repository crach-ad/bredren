"use client";

import { cn } from "@/lib/utils";
import {
  Mail,
  FileText,
  CheckSquare,
  Calendar,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { useState } from "react";

interface ToolCallCardProps {
  toolCall: {
    name: string;
    input: Record<string, unknown>;
    result: unknown;
  };
}

const toolIcons: Record<string, typeof Mail> = {
  gmail_search: Mail,
  gmail_read: Mail,
  gmail_draft_reply: Mail,
  gmail_send: Mail,
  docs_search: FileText,
  docs_read: FileText,
  docs_create: FileText,
  docs_update: FileText,
  docs_share: FileText,
  docs_delete: FileText,
  tasks_create: CheckSquare,
  tasks_list: CheckSquare,
  tasks_update: CheckSquare,
  tasks_delete: CheckSquare,
  calendar_list_events: Calendar,
  calendar_get_event: Calendar,
  calendar_create_event: Calendar,
  calendar_update_event: Calendar,
  calendar_delete_event: Calendar,
};

const toolLabels: Record<string, string> = {
  gmail_search: "Searched emails",
  gmail_read: "Read email",
  gmail_draft_reply: "Created draft reply",
  gmail_send: "Sent email",
  docs_search: "Searched documents",
  docs_read: "Read document",
  docs_create: "Created document",
  docs_update: "Updated document",
  docs_share: "Shared document",
  docs_delete: "Deleted document",
  tasks_create: "Created task",
  tasks_list: "Listed tasks",
  tasks_update: "Updated task",
  tasks_delete: "Deleted task",
  calendar_list_events: "Listed events",
  calendar_get_event: "Retrieved event",
  calendar_create_event: "Created event",
  calendar_update_event: "Updated event",
  calendar_delete_event: "Deleted event",
};

export function ToolCallCard({ toolCall }: ToolCallCardProps) {
  const [isExpanded, setIsExpanded] = useState(false);
  const Icon = toolIcons[toolCall.name] || CheckSquare;
  const label = toolLabels[toolCall.name] || toolCall.name;

  const isSuccess =
    typeof toolCall.result === "object" &&
    toolCall.result !== null &&
    "success" in toolCall.result
      ? (toolCall.result as any).success
      : true;

  return (
    <div
      className={cn(
        "rounded-lg border text-sm",
        isSuccess
          ? "border-green-200 bg-green-50 dark:border-green-800 dark:bg-green-900/20"
          : "border-red-200 bg-red-50 dark:border-red-800 dark:bg-red-900/20"
      )}
    >
      <button
        onClick={() => setIsExpanded(!isExpanded)}
        className="flex items-center justify-between w-full px-3 py-2 text-left"
      >
        <div className="flex items-center gap-2">
          <Icon
            className={cn(
              "w-4 h-4",
              isSuccess
                ? "text-green-600 dark:text-green-400"
                : "text-red-600 dark:text-red-400"
            )}
          />
          <span
            className={cn(
              "font-medium",
              isSuccess
                ? "text-green-800 dark:text-green-200"
                : "text-red-800 dark:text-red-200"
            )}
          >
            {label}
          </span>
        </div>
        {isExpanded ? (
          <ChevronUp className="w-4 h-4 text-slate-500" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-500" />
        )}
      </button>

      {isExpanded && (
        <div className="px-3 pb-3 space-y-2">
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Input:
            </p>
            <pre className="text-xs bg-white dark:bg-slate-900 rounded p-2 overflow-x-auto">
              {JSON.stringify(toolCall.input, null, 2)}
            </pre>
          </div>
          <div>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
              Result:
            </p>
            <pre className="text-xs bg-white dark:bg-slate-900 rounded p-2 overflow-x-auto max-h-40 overflow-y-auto">
              {JSON.stringify(toolCall.result, null, 2)}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
