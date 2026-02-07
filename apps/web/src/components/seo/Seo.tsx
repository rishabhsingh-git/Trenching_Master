import { Helmet } from "react-helmet-async";
import { env } from "@/lib/env";

type SeoProps = {
  title: string;
  description: string;
  path?: string;
  image?: string;
  structuredData?: Record<string, unknown>;
};

export function Seo({ title, description, path = "", image, structuredData }: SeoProps) {
  const url = `${env.VITE_SITE_URL.replace(/\/$/, "")}${path}`;
  const metaTitle = `${title} | ${env.VITE_APP_NAME}`;
  const metaImage = image ?? "/og.png";

  return (
    <Helmet>
      <title>{metaTitle}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={url} />
      <meta property="og:title" content={metaTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={url} />
      <meta property="og:image" content={metaImage} />
      <meta name="twitter:card" content="summary_large_image" />
      {structuredData ? (
        <script type="application/ld+json">{JSON.stringify(structuredData)}</script>
      ) : null}
    </Helmet>
  );
}

