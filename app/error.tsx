'use client';

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  const message = error instanceof Error ? error.message : 'The page could not be loaded.';
  return (
    <div className="mx-auto max-w-xl rounded border border-red-300 bg-red-50 p-6">
      <h1 className="text-lg font-semibold text-red-800">Something went wrong</h1>
      <p className="mt-2 text-sm text-red-800">{message}</p>
      <p className="mt-2 text-sm text-slate-600">
        If every page fails, the shared database may be unreachable or paused, or AR_WORKSPACE_ID may be wrong.
      </p>
      <button onClick={() => retry()} className="mt-4 rounded bg-slate-800 px-3 py-1.5 text-sm text-white">
        Try again
      </button>
    </div>
  );
}
