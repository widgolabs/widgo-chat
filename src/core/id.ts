let counter = 0;

export function createId(): string {
  // randomUUID is missing in insecure contexts (plain http) and old runtimes.
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  counter += 1;
  return `${Date.now().toString(36)}-${counter.toString(36)}`;
}
