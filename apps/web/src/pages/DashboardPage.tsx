import { Seo } from "@/components/seo/Seo";
import { useAuth } from "@/hooks/useAuth";

export default function DashboardPage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6">
      <Seo title="Dashboard" description="Protected insights and analytics." />
      <div className="rounded-3xl border border-black/10 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-black">
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300">
          Welcome back{user?.username ? `, ${user.username}` : ""}. Review your assigned
          states, districts, and survey activity.
        </p>
        <div className="mt-6 grid gap-4 md:grid-cols-3">
          {["Draft surveys", "Submitted", "Verified"].map((label) => (
            <div key={label} className="rounded-2xl border border-black/10 p-4 dark:border-white/10">
              <p className="text-xs uppercase tracking-wide text-neutral-500 dark:text-neutral-400">
                {label}
              </p>
              <p className="mt-2 text-2xl font-semibold">0</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

