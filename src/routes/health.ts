import { Elysia, t } from "elysia";

export const healthRoutes = new Elysia({ prefix: "/health" }).get("/", () => ({
  status: "ok" as const,
  timestamp: new Date().toISOString(),
}), {
  response: t.Object({
    status: t.Literal("ok"),
    timestamp: t.String({ format: "date-time" }),
  }),
  detail: {
    tags: ["Health"],
    summary: "Memeriksa kesehatan layanan",
    description: "Mengembalikan status layanan dan waktu pemeriksaan.",
    operationId: "getHealth",
  },
});
