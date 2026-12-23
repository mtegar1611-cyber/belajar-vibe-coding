import { eq } from "drizzle-orm";
import { db } from "../db";
import { session, user } from "../db/schema";

export interface RegisterUserInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginUserInput {
  email: string;
  password: string;
}

export interface CurrentUser {
  id: number;
  name: string;
  email: string;
  created_at: Date;
}

export class EmailAlreadyRegisteredError extends Error {
  constructor() {
    super("email sudah terdaftar");
    this.name = "EmailAlreadyRegisteredError";
  }
}

export class InvalidCredentialsError extends Error {
  constructor() {
    super("email atau password salah");
    this.name = "InvalidCredentialsError";
  }
}

export class UnauthorizedError extends Error {
  constructor() {
    super("unautorized");
    this.name = "UnauthorizedError";
  }
}

function isDuplicateEntryError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  const record = error as { code?: unknown; errno?: unknown; cause?: unknown };
  if (record.code === "ER_DUP_ENTRY" || record.errno === 1062) {
    return true;
  }

  return record.cause ? isDuplicateEntryError(record.cause) : false;
}

export async function registerUser(input: RegisterUserInput): Promise<void> {
  const existing = await db
    .select({ id: user.id })
    .from(user)
    .where(eq(user.email, input.email))
    .limit(1);

  if (existing.length > 0) {
    throw new EmailAlreadyRegisteredError();
  }

  const hashedPassword = await Bun.password.hash(input.password, {
    algorithm: "bcrypt",
  });

  try {
    await db.insert(user).values({
      name: input.name,
      email: input.email,
      password: hashedPassword,
    });
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      throw new EmailAlreadyRegisteredError();
    }
    throw error;
  }
}

export async function loginUser(input: LoginUserInput): Promise<string> {
  const [foundUser] = await db
    .select({ id: user.id, password: user.password })
    .from(user)
    .where(eq(user.email, input.email))
    .limit(1);

  if (!foundUser) {
    throw new InvalidCredentialsError();
  }

  const isPasswordValid = await Bun.password.verify(
    input.password,
    foundUser.password
  );

  if (!isPasswordValid) {
    throw new InvalidCredentialsError();
  }

  const token = crypto.randomUUID();

  await db.insert(session).values({
    token,
    userId: foundUser.id,
  });

  return token;
}

export async function getCurrentUser(token: string): Promise<CurrentUser> {
  if (!token) {
    throw new UnauthorizedError();
  }

  const [foundUser] = await db
    .select({
      id: user.id,
      name: user.name,
      email: user.email,
      created_at: user.createdAt,
    })
    .from(session)
    .innerJoin(user, eq(session.userId, user.id))
    .where(eq(session.token, token))
    .limit(1);

  if (!foundUser) {
    throw new UnauthorizedError();
  }

  return foundUser;
}

export async function logoutUser(token: string): Promise<void> {
  if (!token) {
    throw new UnauthorizedError();
  }

  const [result] = await db.delete(session).where(eq(session.token, token));

  if (result.affectedRows === 0) {
    throw new UnauthorizedError();
  }
}
