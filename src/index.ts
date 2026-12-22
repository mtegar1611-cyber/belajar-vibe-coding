import { env } from "./config/env";
import { createApp } from "./app";

export const app = createApp().listen(env.PORT);

console.log(
  `Server running at http://${app.server?.hostname}:${app.server?.port}`
);
