import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth/config";
import { createClient } from "@/lib/db/supabase-server";

export default async function SettingsPage() {
  const session = await getServerSession(authOptions);
  const supabase = createClient();

  const { data: workspace } = await supabase
    .from("workspaces")
    .select("*")
    .eq("user_id", (session?.user as any).id)
    .single();

  return (
    <div className="h-full bg-white dark:bg-slate-900 overflow-y-auto">
      {/* Header */}
      <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-700">
        <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
          Settings
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Manage your workspace settings
        </p>
      </div>

      <div className="p-6 space-y-8 max-w-2xl">
        {/* Workspace Info */}
        <section>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
            Workspace
          </h3>
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Workspace Name
              </label>
              <input
                type="text"
                defaultValue={workspace?.name}
                className="w-full px-4 py-2 bg-slate-100 dark:bg-slate-800 border-none rounded-lg text-sm text-slate-900 dark:text-white outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1">
                Workspace ID
              </label>
              <input
                type="text"
                value={workspace?.id}
                disabled
                className="w-full px-4 py-2 bg-slate-100 dark:bg-slate-800 border-none rounded-lg text-sm text-slate-500 dark:text-slate-400"
              />
            </div>
          </div>
        </section>

        {/* Tool Permissions */}
        <section>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
            Tool Permissions
          </h3>
          <div className="space-y-3">
            {["gmail", "docs", "tasks", "calendar"].map((tool) => (
              <label
                key={tool}
                className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800 rounded-lg cursor-pointer"
              >
                <div>
                  <p className="font-medium text-slate-900 dark:text-white capitalize">
                    {tool === "gmail"
                      ? "Gmail"
                      : tool === "docs"
                      ? "Google Docs"
                      : tool === "tasks"
                      ? "Tasks"
                      : "Google Calendar"}
                  </p>
                  <p className="text-sm text-slate-500 dark:text-slate-400">
                    {tool === "gmail"
                      ? "Read and send emails"
                      : tool === "docs"
                      ? "Create and edit documents"
                      : tool === "tasks"
                      ? "Manage tasks and to-dos"
                      : "View and create events"}
                  </p>
                </div>
                <input
                  type="checkbox"
                  defaultChecked={
                    (workspace?.tool_permissions as any)?.[tool] ?? true
                  }
                  className="w-5 h-5 text-primary-500 rounded"
                />
              </label>
            ))}
          </div>
        </section>

        {/* Connected Accounts */}
        <section>
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
            Connected Accounts
          </h3>
          <div className="p-4 bg-slate-50 dark:bg-slate-800 rounded-lg flex items-center justify-between">
            <div className="flex items-center gap-3">
              <svg className="w-6 h-6" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                />
              </svg>
              <div>
                <p className="font-medium text-slate-900 dark:text-white">
                  Google
                </p>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {session?.user?.email}
                </p>
              </div>
            </div>
            <span className="px-3 py-1 bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400 text-sm font-medium rounded-full">
              Connected
            </span>
          </div>
        </section>

        {/* Danger Zone */}
        <section>
          <h3 className="text-sm font-semibold text-red-600 dark:text-red-400 mb-4">
            Danger Zone
          </h3>
          <div className="p-4 border border-red-200 dark:border-red-800 rounded-lg">
            <p className="text-sm text-slate-600 dark:text-slate-400 mb-3">
              Deleting your workspace will permanently remove all data including
              tasks, chat history, and audit logs.
            </p>
            <button className="px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600 transition-colors text-sm">
              Delete Workspace
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
