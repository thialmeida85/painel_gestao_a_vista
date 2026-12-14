// Valores lidos de ambiente — sem dependência de plataforma.
export const ENV = {
  get databaseUrl() { return process.env.DATABASE_URL ?? ""; },
  get jwtSecret() { return process.env.JWT_SECRET ?? ""; },
  get cookieSecret() { return process.env.JWT_SECRET ?? ""; },
  get nodeEnv() { return process.env.NODE_ENV ?? "development"; },
  get isProduction() { return process.env.NODE_ENV === "production"; },
  get port() { return Number(process.env.PORT ?? "3000"); },
  // Hint legado: se OWNER_OPEN_ID for definido, aquele usuário vira admin no upsert.
  get ownerOpenId() { return process.env.OWNER_OPEN_ID ?? ""; },
};