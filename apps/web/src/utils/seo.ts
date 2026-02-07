type StructuredDataProps = {
  name: string;
  description: string;
  url: string;
  image?: string;
};

export function buildOrganizationSchema({ name, description, url, image }: StructuredDataProps) {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name,
    description,
    url,
    ...(image ? { logo: image } : {}),
  };
}

