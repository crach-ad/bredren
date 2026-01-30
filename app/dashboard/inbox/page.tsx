export default function InboxPage() {
  return (
    <div className="h-full bg-white dark:bg-slate-900 flex items-center justify-center">
      <div className="text-center">
        <div className="w-16 h-16 bg-slate-100 dark:bg-slate-800 rounded-full flex items-center justify-center mx-auto mb-4">
          <span className="text-3xl">📧</span>
        </div>
        <h2 className="text-xl font-semibold text-slate-900 dark:text-white mb-2">
          Inbox
        </h2>
        <p className="text-slate-500 dark:text-slate-400 max-w-md">
          View and manage your emails here. Use the chat to ask Bredren to
          search, summarize, or draft replies to your emails.
        </p>
      </div>
    </div>
  );
}
