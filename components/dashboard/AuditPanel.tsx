"use client";

import { useState } from "react";
import { formatDistanceToNow, format } from "date-fns";
import { CheckCircle, XCircle, AlertCircle, ChevronDown, ChevronUp } from "lucide-react";
import { cn } from "@/lib/utils";

interface AuditLog {
  id: string;
  tool_name: string;
  tool_params: any;
  result: any;
  status: string;
  approval_id: string | null;
  created_at: string;
}

interface AuditPanelProps {
  logs: AuditLog[];
}

export function AuditPanel({ logs }: AuditPanelProps) {
  const [expandedLog, setExpandedLog] = useState<string | null>(null);
  const [filter, setFilter] = useState<string>("all");

  const filteredLogs = logs.filter((log) => {
    if (filter === "all") return true;
    return log.status === filter;
  });

  const statusIcons = {
    success: <CheckCircle className="w-5 h-5 text-green-500" />,
    error: <XCircle className="w-5 h-5 text-red-500" />,
    rejected: <AlertCircle className="w-5 h-5 text-yellow-500" />,
  };

  return (
    <div className="h-full flex flex-col bg-white dark:bg-slate-900">
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-700">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Audit Log
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Track all tool executions and actions
        </p>
      </div>

      {/* Filters */}
      <div className="px-6 py-3 border-b border-slate-200 dark:border-slate-700 flex gap-2">
        {["all", "success", "error", "rejected"].map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={cn(
              "px-3 py-1.5 rounded-full text-sm font-medium transition-colors",
              filter === f
                ? "bg-primary-100 text-primary-700 dark:bg-primary-900/50 dark:text-primary-300"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            )}
          >
            {f.charAt(0).toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      {/* Logs List */}
      <div className="flex-1 overflow-y-auto">
        {filteredLogs.length === 0 ? (
          <div className="text-center py-12 text-slate-500 dark:text-slate-400">
            No audit logs found.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-700">
            {filteredLogs.map((log) => (
              <div key={log.id} className="px-6 py-4">
                <button
                  onClick={() =>
                    setExpandedLog(expandedLog === log.id ? null : log.id)
                  }
                  className="w-full flex items-center justify-between text-left"
                >
                  <div className="flex items-center gap-3">
                    {statusIcons[log.status as keyof typeof statusIcons]}
                    <div>
                      <p className="font-medium text-slate-900 dark:text-white">
                        {log.tool_name}
                      </p>
                      <p className="text-sm text-slate-500 dark:text-slate-400">
                        {formatDistanceToNow(new Date(log.created_at), {
                          addSuffix: true,
                        })}
                        {" • "}
                        {format(new Date(log.created_at), "MMM d, yyyy h:mm a")}
                      </p>
                    </div>
                  </div>
                  {expandedLog === log.id ? (
                    <ChevronUp className="w-5 h-5 text-slate-400" />
                  ) : (
                    <ChevronDown className="w-5 h-5 text-slate-400" />
                  )}
                </button>

                {expandedLog === log.id && (
                  <div className="mt-4 space-y-3">
                    <div>
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                        Parameters:
                      </p>
                      <pre className="text-xs bg-slate-100 dark:bg-slate-800 rounded p-3 overflow-x-auto">
                        {JSON.stringify(log.tool_params, null, 2)}
                      </pre>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1">
                        Result:
                      </p>
                      <pre className="text-xs bg-slate-100 dark:bg-slate-800 rounded p-3 overflow-x-auto max-h-40 overflow-y-auto">
                        {JSON.stringify(log.result, null, 2)}
                      </pre>
                    </div>
                    {log.approval_id && (
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Approval ID: {log.approval_id}
                      </p>
                    )}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
