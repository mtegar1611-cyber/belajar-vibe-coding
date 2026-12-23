import { describe, expect, it, mock } from "bun:test";
import { Elysia } from "elysia";

class MockEmailAlreadyRegisteredError extends Error {
  constructor() {
    super("email sudah terdaftar");
    this.name = "EmailAlreadyRegisteredError";
  }
}

class MockInvalidCredentialsError extends Error {
  constructor() {
    super("email atau password salah");
    this.name = "InvalidCredentialsError";
  }
}

class MockUnauthorizedError extends Error {
  constructor() {
    super("unautorized");
    this.name = "UnauthorizedError";
  }
}

const registeredUsers = new Map<string, string>();
const registeredNames = new Map<string, string>();
const sessions = new Map<string, string>();

mock.module("../services/user-service", () => ({
  EmailAlreadyRegisteredError: MockEmailAlreadyRegisteredError,
  InvalidCredentialsError: MockInvalidCredentialsError,
  UnauthorizedError: MockUnauthorizedError,
  registerUser: async (input: {
    name: string;
    email: string;
    password: string;
  }) => {
    if (registeredUsers.has(input.email)) {
      throw new MockEmailAlreadyRegisteredError();
    }
    const hash = await Bun.password.hash(input.password, {
      algorithm: "bcrypt",
    });
    expect(hash.startsWith("$2")).toBe(true);
    expect(await Bun.password.verify(input.password, hash)).toBe(true);
    registeredUsers.set(input.email, hash);
    registeredNames.set(input.email, input.name);
  },
  loginUser: async (input: { email: string; password: string }) => {
    const hash = registeredUsers.get(input.email);
    if (!hash || !(await Bun.password.verify(input.password, hash))) {
      throw new MockInvalidCredentialsError();
    }
    const token = crypto.randomUUID();
    sessions.set(token, input.email);
    return token;
  },
  getCurrentUser: async (token: string) => {
    const email = sessions.get(token);
    if (!email) {
      throw new MockUnauthorizedError();
    }
    return {
      id: 1,
      name: "eko",
      email,
      created_at: new Date("2026-12-23T06:47:24.000Z"),
    };
  },
  logoutUser: async (token: string) => {
    if (!sessions.delete(token)) {
      throw new MockUnauthorizedError();
    }
  },
}));

const { userRoute } = await import("./user-route");
const testApp = new Elysia().use(userRoute);

describe("POST /api/user", () => {
  it("registers a new user and returns { data: 'ok' }", async () => {
    registeredUsers.clear();

    const response = await testApp.handle(
      new Request("http://localhost/api/user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "eko",
          email: "eko@localhost",
          password: "rahasia",
        }),
      })
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ data: "ok" });
  });

  it("registers a user with a 300-character name", async () => {
    registeredUsers.clear();
    const name = "n".repeat(300);

    const response = await testApp.handle(
      new Request("http://localhost/api/user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email: "long-name@localhost",
          password: "rahasia",
        }),
      })
    );

    expect(response.status).toBe(201);
    expect(registeredNames.get("long-name@localhost")).toBe(name);
  });

  it("rejects a name longer than 500 characters with 422", async () => {
    const response = await testApp.handle(
      new Request("http://localhost/api/user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "n".repeat(501),
          email: "too-long-name@localhost",
          password: "rahasia",
        }),
      })
    );

    expect(response.status).toBe(422);
  });

  it("returns { error: 'email sudah terdaftar' } when email already exists", async () => {
    registeredUsers.clear();
    registeredUsers.set("eko@localhost", "existing-hash");

    const response = await testApp.handle(
      new Request("http://localhost/api/user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "eko",
          email: "eko@localhost",
          password: "rahasia",
        }),
      })
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "email sudah terdaftar" });
  });

  it("rejects invalid payload with 422", async () => {
    const response = await testApp.handle(
      new Request("http://localhost/api/user", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "",
          email: "eko@localhost",
        }),
      })
    );

    expect(response.status).toBe(422);
  });
});

describe("POST /api/user/login", () => {
  it("logs in a registered user and returns a UUID token", async () => {
    registeredUsers.clear();
    sessions.clear();
    const hash = await Bun.password.hash("rahasia", { algorithm: "bcrypt" });
    registeredUsers.set("eko@localhost", hash);

    const response = await testApp.handle(
      new Request("http://localhost/api/user/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "eko@localhost",
          password: "rahasia",
        }),
      })
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as { data: string };
    expect(body.data).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    );
    expect(sessions.get(body.data)).toBe("eko@localhost");
  });

  it("returns 401 when email is not found", async () => {
    registeredUsers.clear();

    const response = await testApp.handle(
      new Request("http://localhost/api/user/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "unknown@localhost",
          password: "rahasia",
        }),
      })
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: "email atau password salah",
    });
  });

  it("returns 401 when password is wrong", async () => {
    registeredUsers.clear();
    const hash = await Bun.password.hash("rahasia", { algorithm: "bcrypt" });
    registeredUsers.set("eko@localhost", hash);

    const response = await testApp.handle(
      new Request("http://localhost/api/user/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "eko@localhost",
          password: "salah",
        }),
      })
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: "email atau password salah",
    });
  });

  it("rejects invalid login payload with 422", async () => {
    const response = await testApp.handle(
      new Request("http://localhost/api/user/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "",
        }),
      })
    );

    expect(response.status).toBe(422);
  });
});

describe("GET /api/user/current", () => {
  it("returns current user data when Bearer token is valid", async () => {
    sessions.clear();
    sessions.set("valid-uuid-token", "eko@lokalhost");

    const response = await testApp.handle(
      new Request("http://localhost/api/user/current", {
        method: "GET",
        headers: { Authorization: "Bearer valid-uuid-token" },
      })
    );

    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      data: Record<string, unknown>;
    };
    expect(body).toEqual({
      data: {
        id: 1,
        name: "eko",
        email: "eko@lokalhost",
        created_at: "2026-12-23T06:47:24.000Z",
      },
    });
    expect(body.data.password).toBeUndefined();
  });

  it("returns 401 when Authorization header is missing", async () => {
    const response = await testApp.handle(
      new Request("http://localhost/api/user/current", {
        method: "GET",
      })
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unautorized" });
  });

  it("returns 401 when Authorization header format is invalid", async () => {
    const response = await testApp.handle(
      new Request("http://localhost/api/user/current", {
        method: "GET",
        headers: { Authorization: "Basic some-token" },
      })
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unautorized" });
  });

  it("returns 401 when token is not found", async () => {
    sessions.clear();

    const response = await testApp.handle(
      new Request("http://localhost/api/user/current", {
        method: "GET",
        headers: { Authorization: "Bearer invalid-token" },
      })
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unautorized" });
  });
});

describe("DELETE /api/user/logout", () => {
  it("deletes session and returns { data: 'ok' } when Bearer token is valid", async () => {
    sessions.clear();
    sessions.set("valid-uuid-token", "eko@localhost");

    const response = await testApp.handle(
      new Request("http://localhost/api/user/logout", {
        method: "DELETE",
        headers: { Authorization: "Bearer valid-uuid-token" },
      })
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: "ok" });
    expect(sessions.has("valid-uuid-token")).toBe(false);

    const retryResponse = await testApp.handle(
      new Request("http://localhost/api/user/current", {
        method: "GET",
        headers: { Authorization: "Bearer valid-uuid-token" },
      })
    );
    expect(retryResponse.status).toBe(401);
  });

  it("returns 401 when Authorization header is missing", async () => {
    const response = await testApp.handle(
      new Request("http://localhost/api/user/logout", {
        method: "DELETE",
      })
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unautorized" });
  });

  it("returns 401 when Authorization header format is invalid", async () => {
    const response = await testApp.handle(
      new Request("http://localhost/api/user/logout", {
        method: "DELETE",
        headers: { Authorization: "Basic some-token" },
      })
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unautorized" });
  });

  it("returns 401 when token is not found", async () => {
    sessions.clear();

    const response = await testApp.handle(
      new Request("http://localhost/api/user/logout", {
        method: "DELETE",
        headers: { Authorization: "Bearer invalid-token" },
      })
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unautorized" });
  });
});
