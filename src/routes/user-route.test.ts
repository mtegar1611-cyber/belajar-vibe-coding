import { describe, expect, it, mock } from "bun:test";
import { Elysia } from "elysia";

class MockEmailAlreadyRegisteredError extends Error {
  constructor() {
    super("email sudah terdaftar");
    this.name = "EmailAlreadyRegisteredError";
  }
}

const registeredEmails = new Set<string>();

mock.module("../services/user-service", () => ({
  EmailAlreadyRegisteredError: MockEmailAlreadyRegisteredError,
  registerUser: async (input: {
    name: string;
    email: string;
    password: string;
  }) => {
    if (registeredEmails.has(input.email)) {
      throw new MockEmailAlreadyRegisteredError();
    }
    const hash = await Bun.password.hash(input.password, {
      algorithm: "bcrypt",
    });
    expect(hash.startsWith("$2")).toBe(true);
    expect(await Bun.password.verify(input.password, hash)).toBe(true);
    registeredEmails.add(input.email);
  },
}));

const { userRoute } = await import("./user-route");
const testApp = new Elysia().use(userRoute);

describe("POST /api/user", () => {
  it("registers a new user and returns { data: 'ok' }", async () => {
    registeredEmails.clear();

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

  it("returns { error: 'email sudah terdaftar' } when email already exists", async () => {
    registeredEmails.clear();
    registeredEmails.add("eko@localhost");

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
