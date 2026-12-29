const getDatabaseConfig = require("../../infra/database-config");

const url =
  "postgresql://a%40b:secret%2Fvalue@db.example.org:5433/tab%20news?sslmode=require";

test.each(["production", "preview"])(
  "requires isolated credentials for %s",
  (stage) => {
    expect(() => getDatabaseConfig({ VERCEL_ENV: stage })).toThrow(
      "DATABASE_URL",
    );
    expect(getDatabaseConfig({ VERCEL_ENV: stage, DATABASE_URL: url })).toEqual(
      {
        host: "db.example.org",
        port: 5433,
        database: "tab news",
        user: "a@b",
        password: "secret/value",
        ssl: { rejectUnauthorized: true },
      },
    );
  },
);

test.each([
  "",
  "bad-secret",
  "http://a:b@host/db",
  "postgres://host/db",
  "postgres://a:b@host/",
  "postgres://a:b@host/db?sslmode=disable",
  "postgres://a:b@host/db?host=other",
  "postgres://a:%xy@host/db",
])("rejects unsafe or incomplete URLs without echoing input", (input) => {
  expect(() => getDatabaseConfig({ DATABASE_URL: input })).toThrow(
    /^A valid PostgreSQL DATABASE_URL is required$/,
  );
});

test("production builds can still probe a local CI database", () => {
  expect(
    getDatabaseConfig({ NODE_ENV: "production", POSTGRES_PORT: "55432" }),
  ).toMatchObject({ host: "127.0.0.1", port: 55432 });
  expect(() => getDatabaseConfig({ APP_ENV: "staging" })).toThrow(
    "DATABASE_URL",
  );
  expect(() => getDatabaseConfig({ APP_ENV: "production" })).toThrow(
    "DATABASE_URL",
  );
});
