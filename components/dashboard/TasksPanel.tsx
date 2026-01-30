"use client";

import { useState } from "react";
import { CheckCircle, Circle, Clock, Plus, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatDistanceToNow } from "date-fns";

interface Task {
  id: string;
  title: string;
  description: string | null;
  status: string;
  due_date: string | null;
  source: string | null;
  created_at: string;
}

interface TasksPanelProps {
  tasks: Task[];
  workspaceId: string;
}

export function TasksPanel({ tasks: initialTasks, workspaceId }: TasksPanelProps) {
  const [tasks, setTasks] = useState(initialTasks);
  const [filter, setFilter] = useState<string>("all");
  const [newTaskTitle, setNewTaskTitle] = useState("");

  const filteredTasks = tasks.filter((task) => {
    if (filter === "all") return true;
    return task.status === filter;
  });

  const updateTaskStatus = async (taskId: string, status: string) => {
    try {
      const response = await fetch("/api/tasks", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId, status, workspaceId }),
      });

      if (response.ok) {
        setTasks((prev) =>
          prev.map((t) => (t.id === taskId ? { ...t, status } : t))
        );
      }
    } catch (error) {
      console.error("Failed to update task:", error);
    }
  };

  const createTask = async () => {
    if (!newTaskTitle.trim()) return;

    try {
      const response = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTaskTitle,
          workspaceId,
        }),
      });

      if (response.ok) {
        const { task } = await response.json();
        setTasks((prev) => [task, ...prev]);
        setNewTaskTitle("");
      }
    } catch (error) {
      console.error("Failed to create task:", error);
    }
  };

  const deleteTask = async (taskId: string) => {
    try {
      const response = await fetch("/api/tasks", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId, workspaceId }),
      });

      if (response.ok) {
        setTasks((prev) => prev.filter((t) => t.id !== taskId));
      }
    } catch (error) {
      console.error("Failed to delete task:", error);
    }
  };

  return (
    <div className="h-full flex flex-col bg-white dark:bg-slate-900">
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-700">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Tasks
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Manage your tasks and to-dos
        </p>
      </div>

      {/* Filters */}
      <div className="px-6 py-3 border-b border-slate-200 dark:border-slate-700 flex gap-2">
        {["all", "pending", "in_progress", "completed"].map((f) => (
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
            {f === "all"
              ? "All"
              : f === "in_progress"
              ? "In Progress"
              : f.charAt(0).toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      {/* New Task Input */}
      <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-700">
        <div className="flex gap-2">
          <input
            type="text"
            value={newTaskTitle}
            onChange={(e) => setNewTaskTitle(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && createTask()}
            placeholder="Add a new task..."
            className="flex-1 px-4 py-2 bg-slate-100 dark:bg-slate-800 border-none rounded-lg text-sm text-slate-900 dark:text-white placeholder-slate-500 outline-none focus:ring-2 focus:ring-primary-500"
          />
          <button
            onClick={createTask}
            disabled={!newTaskTitle.trim()}
            className="px-4 py-2 bg-primary-500 text-white rounded-lg hover:bg-primary-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Add
          </button>
        </div>
      </div>

      {/* Tasks List */}
      <div className="flex-1 overflow-y-auto p-6">
        {filteredTasks.length === 0 ? (
          <div className="text-center py-12 text-slate-500 dark:text-slate-400">
            {filter === "all"
              ? "No tasks yet. Create one above!"
              : `No ${filter.replace("_", " ")} tasks.`}
          </div>
        ) : (
          <div className="space-y-2">
            {filteredTasks.map((task) => (
              <div
                key={task.id}
                className={cn(
                  "flex items-start gap-3 p-4 rounded-lg border transition-colors",
                  task.status === "completed"
                    ? "bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700"
                    : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-primary-300 dark:hover:border-primary-700"
                )}
              >
                <button
                  onClick={() =>
                    updateTaskStatus(
                      task.id,
                      task.status === "completed" ? "pending" : "completed"
                    )
                  }
                  className="mt-0.5"
                >
                  {task.status === "completed" ? (
                    <CheckCircle className="w-5 h-5 text-green-500" />
                  ) : task.status === "in_progress" ? (
                    <Clock className="w-5 h-5 text-yellow-500" />
                  ) : (
                    <Circle className="w-5 h-5 text-slate-400" />
                  )}
                </button>

                <div className="flex-1 min-w-0">
                  <p
                    className={cn(
                      "font-medium",
                      task.status === "completed"
                        ? "text-slate-500 dark:text-slate-400 line-through"
                        : "text-slate-900 dark:text-white"
                    )}
                  >
                    {task.title}
                  </p>
                  {task.description && (
                    <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                      {task.description}
                    </p>
                  )}
                  <div className="flex items-center gap-3 mt-2 text-xs text-slate-500 dark:text-slate-400">
                    {task.due_date && (
                      <span>
                        Due{" "}
                        {formatDistanceToNow(new Date(task.due_date), {
                          addSuffix: true,
                        })}
                      </span>
                    )}
                    {task.source && (
                      <span className="px-2 py-0.5 bg-slate-100 dark:bg-slate-700 rounded">
                        From {task.source}
                      </span>
                    )}
                  </div>
                </div>

                <button
                  onClick={() => deleteTask(task.id)}
                  className="p-1 text-slate-400 hover:text-red-500 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
