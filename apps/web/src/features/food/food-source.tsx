import type { FoodSource } from "@168hours/contracts";
export function FoodSourceNote({ source }: { source?: FoodSource | null }) {
  if (!source) return null;
  if (source.provider !== "cnf")
    return (
      <p className="muted text-small">
        {source.modified ? "Adapted from" : "Source:"}{" "}
        {source.provider.toUpperCase()} {source.release} · Food {source.code}
      </p>
    );
  return (
    <p className="muted text-small">
      {source.modified ? "Adapted from " : "Source: "}
      <a
        href="https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/nutrient-data/canadian-nutrient-file-about-us.html"
        target="_blank"
        rel="noreferrer"
      >
        Health Canada · Canadian Nutrient File {source.release}
      </a>{" "}
      · Food {source.code}
    </p>
  );
}

export function CatalogueAttribution() {
  return (
    <p className="muted text-small">
      Catalogue data:{" "}
      <a
        href="https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/nutrient-data/canadian-nutrient-file-about-us.html"
        target="_blank"
        rel="noreferrer"
      >
        Health Canada · CNF 2026
      </a>
      .{" "}
      <a
        href="https://open.canada.ca/en/open-government-licence-canada"
        target="_blank"
        rel="noreferrer"
      >
        Open Government Licence – Canada
      </a>
      . Not endorsed by Health Canada.
    </p>
  );
}
