export const env = {
  PORT: Number(process.env.PORT ?? 3000),
  DATABASE_URL:
    process.env.DATABASE_URL ?? "mysql://root:password@localhost:3306/app_db",
};
