var createApp = require('@xeplr/base-apis/express');
var routes = require('./routes');
var access = require('./routes/access');

// Every screen route first checks the caller may use the request's
// data (no tenancy: nothing to check).
var memberGate = access.anyone;

// No `|| 19302` fallback — the port is required in env.required.js, so a
// default could only ever fire in a process that skipped that check.
var port = process.env.RENTAL_DESK_PORT;

// The only exception, and it earns it: a health check has no token to send.
// Prefixes, so '/health' also covers '/health/anything'.
var PUBLIC_PATHS = ['/health'];

module.exports = buildApp;
// test/catalog.test.js checks these are exactly the catalogs' public routes.
module.exports.publicPaths = PUBLIC_PATHS;
// bin/www hands the same gate to the flows router it starts (workflow.js).
module.exports.memberGate = memberGate;

function buildApp(extraRoutes) {
  return createApp(port, 'rental-desk_api', {
    // Every route needs a valid token, checked against the auth service at
    // AUTH_URL. This app names no `middleware` of its own — it takes the
    // framework's gate rather than writing one.
    auth: {
      publicPaths: PUBLIC_PATHS
    },
    log: { logDir: process.env.LOG_DIR || './logs' },
    // Every router with its catalog (routes/index.js mounts(),
    // routes/catalog.js): what each serves is registered with auth at
    // startup, and auth runs AUTH_ROUTES=closed — a route it has no row for
    // is refused. test/catalog.test.js keeps the two equal.
    routes: Object.assign({}, extraRoutes || {}, routes.mounts({ memberGate: memberGate }))
  });
}
