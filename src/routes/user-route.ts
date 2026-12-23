import { Elysia, t } from "elysia";
import {
  EmailAlreadyRegisteredError,
  registerUser,
} from "../services/user-service";

export const userRoute = new Elysia({ prefix: "/api" }).post(
  "/user",
  async ({ body, set }) => {
    try {
      await registerUser(body);
      set.status = 201;
      return { data: "ok" };
    } catch (error) {
      if (error instanceof EmailAlreadyRegisteredError) {
        set.status = 409;
        return { error: error.message };
      }
      throw error;
    }
  },
  {
    body: t.Object({
      name: t.String({ minLength: 1 }),
      email: t.String({ minLength: 1 }),
      password: t.String({ minLength: 1 }),
    }),
  }
);
