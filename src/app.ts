import { Elysia } from "elysia";
import { healthRoutes } from "./routes/health";
import { userRoute } from "./routes/user-route";

export function createApp() {
  return new Elysia()
    .get("/", () => ({
      message: "API is running",
    }))
    .use(healthRoutes)
    .use(userRoute);
}
