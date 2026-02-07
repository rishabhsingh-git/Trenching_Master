import { Button } from "@/components/ui/Button";
import { Seo } from "@/components/seo/Seo";
import { buildOrganizationSchema } from "@/utils/seo";
import { env } from "@/lib/env";
import { ROUTES } from "@/constants/routes";
import { Link } from "@tanstack/react-router";

export default function HomePage() {
  return (
    <div className="space-y-12">
      <Seo
        title="Home"
        description="Enterprise-grade trenching surveys, master data, and verification workflows."
        structuredData={buildOrganizationSchema({
          name: "Trenching Master",
          description: "Enterprise trenching survey and master data platform.",
          url: env.VITE_SITE_URL,
        })}
      />
      <section className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
        <div className="space-y-6">
          <p className="text-xs uppercase tracking-[0.4em] text-neutral-500">
            Enterprise platform
          </p>
          <h1 className="text-3xl font-semibold sm:text-4xl">
            Trenching Master for nationwide survey operations.
          </h1>
          <p className="text-base text-neutral-600 dark:text-neutral-300">
            Manage master data, right of way, and Panchayat POP workflows across Indian states
            with secure role-based access and verification.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to={ROUTES.login}>
              <Button>Sign in</Button>
            </Link>
            <Link to={ROUTES.dashboard}>
              <Button variant="secondary">Go to dashboard</Button>
            </Link>
          </div>
        </div>
        <div className="rounded-3xl border border-black/10 bg-white p-6 shadow-sm dark:border-white/10 dark:bg-black">
          <div className="space-y-4">
            {[
              {
                title: "Audit ready",
                copy: "Track verification history with immutable audit logs.",
              },
              {
                title: "Bulk uploads",
                copy: "CSV/XLSX imports with preview validation and duplicate handling.",
              },
              {
                title: "Mobile-first supervisors",
                copy: "Supervisors update limited fields securely from mobile.",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-black/10 p-4 text-sm dark:border-white/10"
              >
                <p className="font-semibold">{item.title}</p>
                <p className="mt-1 text-neutral-600 dark:text-neutral-300">{item.copy}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}

