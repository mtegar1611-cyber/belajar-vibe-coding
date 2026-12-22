import { afterEach, beforeEach, describe, expect, it, mock } from "bun:test";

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

interface TestUser {
  id: number;
  name: string;
  email: string;
  password: string;
  created_at: Date;
}

const users = new Map<string, TestUser>();
const sessions = new Map<string, string>();
let nextUserId = 1;

mock.module("../src/services/user-service", () => ({
  EmailAlreadyRegisteredError: MockEmailAlreadyRegisteredError,
  InvalidCredentialsError: MockInvalidCredentialsError,
  UnauthorizedError: MockUnauthorizedError,
  registerUser: async (input: {
    name: string;
    email: string;
    password: string;
  }) => {
    if (users.has(input.email)) {
      throw new MockEmailAlreadyRegisteredError();
    }

    users.set(input.email, {
      ...input,
      id: nextUserId++,
      created_at: new Date("2026-01-01T00:00:00.000Z"),
    });
  },
  loginUser: async (input: { email: string; password: string }) => {
    const user = users.get(input.email);
    if (!user || user.password !== input.password) {
      throw new MockInvalidCredentialsError();
    }

    const token = crypto.randomUUID();
    sessions.set(token, input.email);
    return token;
  },
  getCurrentUser: async (token: string) => {
    const email = sessions.get(token);
    const user = email ? users.get(email) : undefined;
    if (!user) {
      throw new MockUnauthorizedError();
    }

    return {
      id: user.id,
      name: user.name,
      email: user.email,
      created_at: user.created_at,
    };
  },
  logoutUser: async (token: string) => {
    if (!sessions.delete(token)) {
      throw new MockUnauthorizedError();
    }
  },
}));

const { createApp } = await import("../src/app");
const app = createApp();

interface OpenApiSchema {
  $ref?: string;
  const?: string;
  enum?: string[];
  format?: string;
  maxLength?: number;
  properties?: Record<string, OpenApiSchema>;
  required?: string[];
  type?: string;
  writeOnly?: boolean;
}

interface OpenApiOperation {
  requestBody?: {
    content?: Record<string, { schema?: OpenApiSchema }>;
  };
  responses?: Record<
    string,
    { content?: Record<string, { schema?: OpenApiSchema }> }
  >;
  security?: Array<Record<string, string[]>>;
}

interface OpenApiDocument {
  openapi: string;
  paths: Record<string, Record<string, OpenApiOperation>>;
  components?: {
    securitySchemes?: Record<string, { type?: string; scheme?: string }>;
    schemas?: Record<string, OpenApiSchema>;
  };
}

function seedUser(
  overrides: Partial<TestUser> = {}
): TestUser {
  const user: TestUser = {
    id: nextUserId++,
    name: "eko",
    email: "eko@localhost",
    password: "rahasia",
    created_at: new Date("2026-01-01T00:00:00.000Z"),
    ...overrides,
  };
  users.set(user.email, user);
  return user;
}

function resolveOpenApiSchema(
  document: OpenApiDocument,
  schema?: OpenApiSchema
): OpenApiSchema | undefined {
  if (!schema?.$ref) {
    return schema;
  }

  const schemaName = schema.$ref.split("/").pop();
  return schemaName ? document.components?.schemas?.[schemaName] : undefined;
}

function jsonRequest(
  path: string,
  method: "POST",
  body: Record<string, string>
): Request {
  return new Request(`http://localhost${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  users.clear();
  sessions.clear();
  nextUserId = 1;
});

afterEach(() => {
  users.clear();
  sessions.clear();
  nextUserId = 1;
});

async function getOpenApiDocument(): Promise<OpenApiDocument> {
  const response = await app.handle(
    new Request("http://localhost/swagger/json")
  );
  expect(response.status).toBe(200);
  return (await response.json()) as OpenApiDocument;
}

describe("GET /", () => {
  it("returns the API running message", async () => {
    const response = await app.handle(new Request("http://localhost/"));

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ message: "API is running" });
  });
});

describe("GET /health/", () => {
  it("returns an ok status and a valid timestamp", async () => {
    const response = await app.handle(new Request("http://localhost/health/"));
    const body = (await response.json()) as {
      status: string;
      timestamp: string;
    };

    expect(response.status).toBe(200);
    expect(body.status).toBe("ok");
    expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
  });
});

describe("POST /api/user", () => {
  it("registers a user and returns the expected success response", async () => {
    const response = await app.handle(
      jsonRequest("/api/user", "POST", {
        name: "eko",
        email: "eko@localhost",
        password: "rahasia",
      })
    );

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ data: "ok" });
    expect(users.get("eko@localhost")?.name).toBe("eko");
  });

  it("accepts a name within the maximum length", async () => {
    const name = "n".repeat(300);
    const response = await app.handle(
      jsonRequest("/api/user", "POST", {
        name,
        email: "long-name@localhost",
        password: "rahasia",
      })
    );

    expect(response.status).toBe(201);
    expect(users.get("long-name@localhost")?.name).toBe(name);
  });

  it("rejects a name longer than 500 characters", async () => {
    const response = await app.handle(
      jsonRequest("/api/user", "POST", {
        name: "n".repeat(501),
        email: "too-long@localhost",
        password: "rahasia",
      })
    );

    expect(response.status).toBe(422);
  });

  it("rejects duplicate email addresses", async () => {
    seedUser();
    const response = await app.handle(
      jsonRequest("/api/user", "POST", {
        name: "eko baru",
        email: "eko@localhost",
        password: "rahasia",
      })
    );

    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "email sudah terdaftar" });
  });

  it.each([
    ["empty name", { name: "", email: "eko@localhost", password: "rahasia" }],
    ["missing name", { email: "eko@localhost", password: "rahasia" }],
    ["empty email", { name: "eko", email: "", password: "rahasia" }],
    ["missing email", { name: "eko", password: "rahasia" }],
    ["empty password", { name: "eko", email: "eko@localhost", password: "" }],
    ["missing password", { name: "eko", email: "eko@localhost" }],
  ])("rejects a payload with %s", async (_scenario, payload) => {
    const response = await app.handle(
      jsonRequest(
        "/api/user",
        "POST",
        payload as Record<string, string>
      )
    );

    expect(response.status).toBe(422);
  });
});

describe("POST /api/user/login", () => {
  it("returns a token and creates a session for valid credentials", async () => {
    const user = seedUser();
    const response = await app.handle(
      jsonRequest("/api/user/login", "POST", {
        email: user.email,
        password: user.password,
      })
    );
    const body = (await response.json()) as { data: string };

    expect(response.status).toBe(200);
    expect(body.data).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    );
    expect(sessions.get(body.data)).toBe(user.email);
  });

  it("rejects an unknown email", async () => {
    const response = await app.handle(
      jsonRequest("/api/user/login", "POST", {
        email: "unknown@localhost",
        password: "rahasia",
      })
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: "email atau password salah",
    });
  });

  it("rejects an incorrect password", async () => {
    const user = seedUser();
    const response = await app.handle(
      jsonRequest("/api/user/login", "POST", {
        email: user.email,
        password: "salah",
      })
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({
      error: "email atau password salah",
    });
  });

  it.each([
    ["empty email", { email: "", password: "rahasia" }],
    ["missing email", { password: "rahasia" }],
    ["empty password", { email: "eko@localhost", password: "" }],
    ["missing password", { email: "eko@localhost" }],
  ])("rejects a payload with %s", async (_scenario, payload) => {
    const response = await app.handle(
      jsonRequest(
        "/api/user/login",
        "POST",
        payload as Record<string, string>
      )
    );

    expect(response.status).toBe(422);
  });
});

describe("GET /api/user/current", () => {
  it("returns current user data without exposing the password", async () => {
    const user = seedUser();
    sessions.set("valid-token", user.email);
    const response = await app.handle(
      new Request("http://localhost/api/user/current", {
        headers: { Authorization: "Bearer valid-token" },
      })
    );
    const body = (await response.json()) as {
      data: Record<string, unknown>;
    };

    expect(response.status).toBe(200);
    expect(body.data).toEqual({
      id: user.id,
      name: user.name,
      email: user.email,
      created_at: user.created_at.toISOString(),
    });
    expect(body.data.password).toBeUndefined();
  });

  it("rejects a request without an Authorization header", async () => {
    const response = await app.handle(
      new Request("http://localhost/api/user/current")
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unautorized" });
  });

  it.each(["Basic invalid-token", "Bearer", "Bearer token extra"])(
    "rejects an invalid Authorization header: %s",
    async (authorization) => {
      const response = await app.handle(
        new Request("http://localhost/api/user/current", {
          headers: { Authorization: authorization },
        })
      );

      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: "unautorized" });
    }
  );

  it("rejects a token that does not belong to an active session", async () => {
    const response = await app.handle(
      new Request("http://localhost/api/user/current", {
        headers: { Authorization: "Bearer unknown-token" },
      })
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unautorized" });
  });
});

describe("DELETE /api/user/logout", () => {
  it("ends the session and prevents later access to the current user", async () => {
    const user = seedUser();
    sessions.set("valid-token", user.email);
    const response = await app.handle(
      new Request("http://localhost/api/user/logout", {
        method: "DELETE",
        headers: { Authorization: "Bearer valid-token" },
      })
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ data: "ok" });
    expect(sessions.has("valid-token")).toBe(false);

    const currentResponse = await app.handle(
      new Request("http://localhost/api/user/current", {
        headers: { Authorization: "Bearer valid-token" },
      })
    );
    expect(currentResponse.status).toBe(401);
  });

  it("rejects a request without an Authorization header", async () => {
    const response = await app.handle(
      new Request("http://localhost/api/user/logout", { method: "DELETE" })
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unautorized" });
  });

  it.each(["Basic invalid-token", "Bearer", "Bearer token extra"])(
    "rejects an invalid Authorization header: %s",
    async (authorization) => {
      const response = await app.handle(
        new Request("http://localhost/api/user/logout", {
          method: "DELETE",
          headers: { Authorization: authorization },
        })
      );

      expect(response.status).toBe(401);
      expect(await response.json()).toEqual({ error: "unautorized" });
    }
  );

  it("rejects a token that does not belong to an active session", async () => {
    const response = await app.handle(
      new Request("http://localhost/api/user/logout", {
        method: "DELETE",
        headers: { Authorization: "Bearer unknown-token" },
      })
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "unautorized" });
  });
});

describe("Swagger documentation", () => {
  it("serves the Swagger UI and OpenAPI document", async () => {
    const uiResponse = await app.handle(
      new Request("http://localhost/swagger")
    );
    const document = await getOpenApiDocument();

    expect(uiResponse.status).toBe(200);
    expect(uiResponse.headers.get("content-type")).toContain("text/html");
    expect(document.openapi).toBe("3.0.3");
    expect(Object.keys(document.paths)).toEqual(
      expect.arrayContaining([
        "/",
        "/health/",
        "/api/user",
        "/api/user/login",
        "/api/user/current",
        "/api/user/logout",
      ])
    );
  });

  it("documents request constraints, responses, and Bearer authentication", async () => {
    const document = await getOpenApiDocument();
    const root = document.paths["/"]?.get;
    const health = document.paths["/health/"]?.get;
    const rootResponse = resolveOpenApiSchema(
      document,
      root?.responses?.["200"]?.content?.["application/json"]?.schema
    );
    const healthResponse = resolveOpenApiSchema(
      document,
      health?.responses?.["200"]?.content?.["application/json"]?.schema
    );
    const registration = document.paths["/api/user"]?.post;
    const registrationSchema =
      registration?.requestBody?.content?.["application/json"]?.schema;
    const login = document.paths["/api/user/login"]?.post;
    const currentUser = document.paths["/api/user/current"]?.get;
    const logout = document.paths["/api/user/logout"]?.delete;
    const loginResponse = resolveOpenApiSchema(
      document,
      login?.responses?.["200"]?.content?.["application/json"]?.schema
    );
    const currentUserResponse = resolveOpenApiSchema(
      document,
      currentUser?.responses?.["200"]?.content?.["application/json"]?.schema
    );
    const currentUserData = resolveOpenApiSchema(
      document,
      currentUserResponse?.properties?.data
    );

    expect(rootResponse?.properties?.message?.const).toBe("API is running");
    expect(healthResponse?.properties?.status?.const).toBe("ok");
    expect(healthResponse?.properties?.timestamp?.format).toBe("date-time");
    expect(registrationSchema?.required).toEqual(
      expect.arrayContaining(["name", "email", "password"])
    );
    expect(registrationSchema?.properties?.name?.maxLength).toBe(500);
    expect(registrationSchema?.properties?.password?.writeOnly).toBe(true);
    expect(Object.keys(registration?.responses ?? {})).toEqual(
      expect.arrayContaining(["201", "409", "422"])
    );
    expect(Object.keys(login?.responses ?? {})).toEqual(
      expect.arrayContaining(["200", "401", "422"])
    );
    expect(loginResponse?.properties?.data?.format).toBe("uuid");
    expect(Object.keys(currentUser?.responses ?? {})).toEqual(
      expect.arrayContaining(["200", "401"])
    );
    expect(Object.keys(logout?.responses ?? {})).toEqual(
      expect.arrayContaining(["200", "401"])
    );
    expect(Object.keys(currentUserData?.properties ?? {})).toEqual(
      expect.arrayContaining(["id", "name", "email", "created_at"])
    );
    expect(currentUserData?.properties?.created_at?.format).toBe("date-time");
    expect(currentUser?.security).toEqual([{ BearerAuth: [] }]);
    expect(logout?.security).toEqual([{ BearerAuth: [] }]);
    expect(registration?.security).toBeUndefined();
    expect(login?.security).toBeUndefined();
    expect(root?.security).toBeUndefined();
    expect(health?.security).toBeUndefined();
    expect(currentUserData?.properties?.password).toBeUndefined();
    expect(document.components?.securitySchemes?.BearerAuth).toEqual(
      expect.objectContaining({ type: "http", scheme: "bearer" })
    );
    expect(JSON.stringify(document)).not.toContain("DATABASE_URL");
    expect(JSON.stringify(document)).not.toContain("mysql://");
  });
});
