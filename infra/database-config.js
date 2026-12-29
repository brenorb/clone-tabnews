function getDatabaseConfig(env = process.env) {
  const deployed =
    ["preview", "production"].includes(env.VERCEL_ENV) ||
    ["staging", "production"].includes(env.APP_ENV);
  if (deployed || env.DATABASE_URL !== undefined) {
    const invalid = () =>
      new Error("A valid PostgreSQL DATABASE_URL is required");
    let url;
    try {
      url = new URL(env.DATABASE_URL);
    } catch {
      throw invalid();
    }
    if (
      !["postgresql:", "postgres:"].includes(url.protocol) ||
      !url.hostname ||
      !url.username ||
      !url.password ||
      url.pathname.length < 2 ||
      url.hash ||
      url.port === "0" ||
      [...url.searchParams].some(
        ([key, value]) =>
          key !== "sslmode" || !["require", "verify-full"].includes(value),
      ) ||
      url.pathname.slice(1).includes("/")
    )
      throw invalid();
    // Build explicit fields so URI parameters cannot override TLS options.
    try {
      return {
        host: url.hostname.replace(/^\[|\]$/g, ""),
        port: Number(url.port || 5432),
        database: decodeURIComponent(url.pathname.slice(1)),
        user: decodeURIComponent(url.username),
        password: decodeURIComponent(url.password),
        ssl: { rejectUnauthorized: true },
      };
    } catch {
      throw invalid();
    }
  }
  return {
    host: env.POSTGRES_HOST || "127.0.0.1",
    port: Number(env.POSTGRES_PORT || 5432),
    database: env.POSTGRES_DB || "local_db",
    user: env.POSTGRES_USER || "postgres",
    password: env.POSTGRES_PASSWORD || "local_password",
  };
}

module.exports = getDatabaseConfig;
