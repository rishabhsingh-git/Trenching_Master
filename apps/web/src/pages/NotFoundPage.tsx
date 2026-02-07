import { Link } from "@tanstack/react-router";
import { Seo } from "@/components/seo/Seo";
import { ROUTES } from "@/constants/routes";

export default function NotFoundPage() {
  return (
    <div className="mx-auto max-w-xl space-y-4 text-center">
      <Seo title="Page not found" description="The page you are looking for does not exist." />
      <h1 className="text-3xl font-semibold text-slate-900">404</h1>
      <p className="text-sm text-slate-600">
        We couldn't find the page you requested. Use the navigation or return home.
      </p>
      <Link to={ROUTES.home} className="text-sm font-semibold text-slate-900">
        Return home
      </Link>
    </div>
  );
}

