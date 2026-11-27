import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl rounded border border-slate-200 bg-white p-6">
      <h1 className="text-lg font-semibold">Not found</h1>
      <p className="mt-2 text-sm text-slate-600">That record does not exist in this workspace.</p>
      <Link href="/" className="mt-4 inline-block text-sm text-blue-700 underline">Back to the overview</Link>
    </div>
  );
}
