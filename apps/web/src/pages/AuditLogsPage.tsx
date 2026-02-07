import { Seo } from "@/components/seo/Seo";

export default function AuditLogsPage() {
  return (
    <div className="space-y-6">
      <Seo title="Audit Logs" description="Track critical actions and changes." />
      <div className="rounded-3xl border border-black/10 bg-white p-6 dark:border-white/10 dark:bg-black">
        <h1 className="text-2xl font-semibold">Audit Logs</h1>
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300">
          Audit log entries will appear here for review and compliance.
        </p>
      </div>
    </div>
  );
}

