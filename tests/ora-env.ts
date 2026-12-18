// Loaded first by ora-guard.test.ts.
// The modules under test read these env vars.
process.env.AUTH_SECRET ??= "test-secret-test-secret-test-secret-1234";
process.env.DATABASE_URL ??= "postgresql://test:test@localhost:5432/test";

// `server-only` throws outside Next's server bundle; in plain Node tests it should be a no-op.
const serverOnly = require.resolve("server-only");
require.cache[serverOnly] = { id: serverOnly, filename: serverOnly, loaded: true, exports: {} } as unknown as NodeJS.Module;
process.env.APP_URL = "https://app.example.com";
