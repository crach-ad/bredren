"use client";

import { signIn, useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

export default function Home() {
  const { data: session, status } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (session) {
      router.push("/dashboard");
    }
  }, [session, router]);

  if (status === "loading") {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-900 to-slate-800">
        <div className="animate-pulse text-white text-xl">Loading...</div>
      </div>
    );
  }

  return (
    <main className="min-h-screen flex flex-col items-center justify-center bg-gradient-to-br from-slate-900 to-slate-800 p-8">
      <div className="max-w-md w-full space-y-8 text-center">
        {/* Logo/Brand */}
        <div className="space-y-4">
          <h1 className="text-5xl font-bold text-white tracking-tight">
            Bredren
          </h1>
          <p className="text-xl text-slate-300">
            Your AI Administrative Operator
          </p>
        </div>

        {/* Description */}
        <div className="space-y-4 text-slate-400">
          <p>
            Manage your emails, documents, tasks, and calendar through natural
            conversation. Bredren handles the busywork so you can focus on what
            matters.
          </p>
        </div>

        {/* Features */}
        <div className="grid grid-cols-2 gap-4 text-sm text-slate-300">
          <div className="p-4 bg-slate-800/50 rounded-lg">
            <div className="text-2xl mb-2">📧</div>
            <div>Email Management</div>
          </div>
          <div className="p-4 bg-slate-800/50 rounded-lg">
            <div className="text-2xl mb-2">📄</div>
            <div>Document Creation</div>
          </div>
          <div className="p-4 bg-slate-800/50 rounded-lg">
            <div className="text-2xl mb-2">✅</div>
            <div>Task Tracking</div>
          </div>
          <div className="p-4 bg-slate-800/50 rounded-lg">
            <div className="text-2xl mb-2">📅</div>
            <div>Calendar Sync</div>
          </div>
        </div>

        {/* Sign In Button */}
        <button
          onClick={() => signIn("google", { callbackUrl: "/dashboard" })}
          className="w-full flex items-center justify-center gap-3 bg-white text-slate-900 font-semibold py-3 px-6 rounded-lg hover:bg-slate-100 transition-colors"
        >
          <svg className="w-5 h-5" viewBox="0 0 24 24">
            <path
              fill="currentColor"
              d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
            />
            <path
              fill="currentColor"
              d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
            />
            <path
              fill="currentColor"
              d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
            />
            <path
              fill="currentColor"
              d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
            />
          </svg>
          Continue with Google
        </button>

        {/* Footer */}
        <p className="text-sm text-slate-500">
          By signing in, you agree to grant Bredren access to your Gmail and
          Google Drive for administrative assistance.
        </p>
      </div>
    </main>
  );
}
