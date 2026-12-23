import { Elysia, t } from "elysia";
import { swagger } from "@elysiajs/swagger";
import { healthRoutes } from "./routes/health";
import { userRoute } from "./routes/user-route";

export function createApp() {
  return new Elysia()
    .use(
      swagger({
        provider: "swagger-ui",
        path: "/swagger",
        documentation: {
          openapi: "3.0.3",
          info: {
            title: "Belajar Vibe Coding API",
            version: "1.0.0",
            description:
              "API untuk health check dan autentikasi pengguna.",
          },
          tags: [
            { name: "General", description: "Informasi umum API." },
            { name: "Health", description: "Status kesehatan layanan." },
            { name: "User", description: "Registrasi dan autentikasi pengguna." },
          ],
          components: {
            securitySchemes: {
              BearerAuth: {
                type: "http",
                scheme: "bearer",
                bearerFormat: "UUID",
                description:
                  "Token UUID yang diperoleh dari endpoint login.",
              },
            },
          },
        },
      })
    )
    .get("/", () => ({
      message: "API is running" as const,
    }), {
      response: t.Object({
        message: t.Literal("API is running"),
      }),
      detail: {
        tags: ["General"],
        summary: "Memeriksa API",
        description: "Mengembalikan pesan bahwa API sedang berjalan.",
        operationId: "getApiStatus",
      },
    })
    .use(healthRoutes)
    .use(userRoute);
}
