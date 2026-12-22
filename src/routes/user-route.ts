import { Elysia, t } from "elysia";
import {
  EmailAlreadyRegisteredError,
  getCurrentUser,
  InvalidCredentialsError,
  loginUser,
  logoutUser,
  registerUser,
  UnauthorizedError,
} from "../services/user-service";

function extractBearerToken(authorization?: string): string | null {
  if (!authorization) {
    return null;
  }

  const match = authorization.trim().match(/^Bearer\s+(\S+)$/i);
  return match?.[1] ?? null;
}

export const userRoute = new Elysia({ prefix: "/api" })
  .post(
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
        name: t.String({ minLength: 1, maxLength: 500 }),
        email: t.String({ minLength: 1 }),
        password: t.String({ minLength: 1, writeOnly: true }),
      }),
      response: {
        201: t.Object({ data: t.Literal("ok") }),
        409: t.Object({ error: t.String() }),
        422: t.Unknown({
          description: "Body request tidak memenuhi aturan validasi.",
        }),
      },
      detail: {
        tags: ["User"],
        summary: "Mendaftarkan pengguna",
        description:
          "Membuat akun baru. Nama harus berisi 1 sampai 500 karakter dan email harus unik.",
        operationId: "registerUser",
      },
    }
  )
  .post(
    "/user/login",
    async ({ body, set }) => {
      try {
        const token = await loginUser(body);
        set.status = 200;
        return { data: token };
      } catch (error) {
        if (error instanceof InvalidCredentialsError) {
          set.status = 401;
          return { error: error.message };
        }
        throw error;
      }
    },
    {
      body: t.Object({
        email: t.String({ minLength: 1 }),
        password: t.String({ minLength: 1, writeOnly: true }),
      }),
      response: {
        200: t.Object({
          data: t.String({ format: "uuid", description: "Token session UUID." }),
        }),
        401: t.Object({ error: t.String() }),
        422: t.Unknown({
          description: "Body request tidak memenuhi aturan validasi.",
        }),
      },
      detail: {
        tags: ["User"],
        summary: "Login pengguna",
        description:
          "Memvalidasi kredensial dan mengembalikan token session UUID untuk autentikasi Bearer.",
        operationId: "loginUser",
      },
    }
  )
  .get(
    "/user/current",
    async ({ headers, set }) => {
      const token = extractBearerToken(headers.authorization);
      if (!token) {
        set.status = 401;
        return { error: "unautorized" };
      }

      try {
        const currentUser = await getCurrentUser(token);
        set.status = 200;
        return { data: currentUser };
      } catch (error) {
        if (error instanceof UnauthorizedError) {
          set.status = 401;
          return { error: error.message };
        }
        throw error;
      }
    },
    {
      response: {
        200: t.Object({
          data: t.Object({
            id: t.Number(),
            name: t.String(),
            email: t.String(),
            created_at: t.Date({ format: "date-time" }),
          }),
        }),
        401: t.Object({ error: t.String() }),
      },
      detail: {
        tags: ["User"],
        summary: "Mendapatkan pengguna saat ini",
        description:
          "Mengembalikan data publik pemilik token Bearer yang masih aktif.",
        operationId: "getCurrentUser",
        security: [{ BearerAuth: [] }],
      },
    }
  )
  .delete(
    "/user/logout",
    async ({ headers, set }) => {
      const token = extractBearerToken(headers.authorization);
      if (!token) {
        set.status = 401;
        return { error: "unautorized" };
      }

      try {
        await logoutUser(token);
        set.status = 200;
        return { data: "ok" };
      } catch (error) {
        if (error instanceof UnauthorizedError) {
          set.status = 401;
          return { error: error.message };
        }
        throw error;
      }
    },
    {
      response: {
        200: t.Object({ data: t.Literal("ok") }),
        401: t.Object({ error: t.String() }),
      },
      detail: {
        tags: ["User"],
        summary: "Logout pengguna",
        description: "Menghapus session yang dimiliki oleh token Bearer.",
        operationId: "logoutUser",
        security: [{ BearerAuth: [] }],
      },
    }
  );
