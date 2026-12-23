import { Elysia } from "elysia";
import { env } from "./config/env";
import { healthRoutes } from "./routes/health";

export const app = new Elysia()
  .get("/", () => ({
    message: "API is running",
  }))
  .use(healthRoutes)
  .listen(env.PORT);

console.log(
  `Server running at http://${app.server?.hostname}:${app.server?.port}`
);
