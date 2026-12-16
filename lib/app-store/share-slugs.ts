import { listApps } from "@/lib/app-store/store";

function slugify(value: string) {
  return (
    value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)+/g, "") || "chatbot"
  );
}

async function buildUniqueSlug(
  baseValue: string,
  appId: string,
  field: "publicSlug" | "projectShareSlug",
) {
  const base = slugify(baseValue);
  const apps = await listApps();
  const used = new Set(
    apps
      .filter((app) => app.id !== appId)
      .map((app) =>
        field === "publicSlug" ? app.publicSlug : app.projectShareSlug,
      )
      .filter(Boolean),
  );

  if (!used.has(base)) return base;

  let attempt = 2;
  while (used.has(`${base}-${attempt}`)) {
    attempt += 1;
  }

  return `${base}-${attempt}`;
}

export async function buildUniquePublicSlug(name: string, appId: string) {
  return buildUniqueSlug(name, appId, "publicSlug");
}

export async function buildUniqueProjectShareSlug(name: string, appId: string) {
  return buildUniqueSlug(`${name} project`, appId, "projectShareSlug");
}
