import { eq } from "drizzle-orm";
import { db } from "../db";
import { user } from "../db/schema";

export interface RegisterUserInput {
  name: string;
  email: string;
  password: string;
}

export class EmailAlreadyRegisteredError extends Error {
  constructor() {
    super("email sudah terdaftar");
    this.name = "EmailAlreadyRegisteredError";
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
