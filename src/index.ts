import { Elysia } from "elysia";
import { env } from "./config/env";
import { healthRoutes } from "./routes/health";
import { userRoute } from "./routes/user-route";

export const app = new Elysia()
  .get("/", () => ({
    message: "API is running",
  }))
  .use(healthRoutes)
  .use(userRoute)
  .listen(env.PORT);

console.log(
  `Server running at http://${app.server?.hostname}:${app.server?.port}`
);
