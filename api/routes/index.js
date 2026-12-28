var express = require('express');

var router = express.Router();

// PUBLIC — listed in app.js's auth.publicPaths. Whatever polls this has never
// signed in, so it has no token to send. It reports liveness and nothing else.
router.get('/health', function(req, res) {
  res.json({ status: 'ok' });
});

// GATED, like everything not named public.
router.get('/', function(req, res) {
  res.json({ service: 'api', status: 'running', name: 'rental-desk-api' });
});

// Who is calling, and what they are allowed to reach. Both were put on the
// request by the auth gate, so this makes no call of its own.
router.get('/whoami', function(req, res) {
  res.json({ user: req.user, roles: (req.access || {}).roles || [] });
});

// ── your data ────────────────────────────────────────────────────────────
//
// MOUNTED UNDER /api, and that prefix matters. The browser asks the UI's dev
// server for BOTH its own pages and its data, and the dev server decides by
// path which to forward. Serve data at /tasks and the UI's own /tasks page is
// shadowed by it — opening that page shows raw JSON instead of the app.
//
// Forms (tasks, and any made in Configure UI) need nothing here — @xeplr/factory
// serves them at /api/factory/..., mounted in app.js.
//
// A table you write by hand gets its four addresses from one line:
//
//   var { genericRoute } = require('@xeplr/base-apis');
//   router.use('/api/things', genericRoute({ key: 'thing', model: require('../models').Thing }));

// ── every router, each mounted TOP-LEVEL with its catalog ───────────────
//
// mounts() gives app.js every router with what it serves (routes/catalog.js,
// the packages' own), so @xeplr/base-apis registers each route with auth at
// startup, mount prefix in front. A router nested with router.use() here
// would be registered under no path — so none is: each is its own mount, and
// a new router is a new entry below with its catalog in routes/catalog.js.
//
//   /api/workflow    Flows: @xeplr/workflow-api, running inside this API
//                    (routes/flows.js, workflow.js)
//   /api             THE SCREENS (@xeplr/factory): /api/factory/screens/...
//                    (designs) and /api/factory/records/... (their records)
//   /                /health, /, /whoami (above)
var catalog = require('./catalog');

/**
 * @param {{ memberGate: Function }} opts  the screens' membership gate (app.js)
 * @returns {Object<string, { router, catalog }>}
 */
function mounts(opts) {
  var memberGate = opts.memberGate;
  var access = require('./access');
  return {
    '/api/workflow': { router: require('./flows'), catalog: catalog.workflow },
    // access: true — each route answers only a caller whose permissions name
    // it ("Save factory record", "Publish factory screen", ...). Granted to
    // Super Admin and CompanyAdmin (everything), Creator (use the screens) and
    // Viewer (read) by node_modules/@xeplr/factory/migrations-auth.
    '/api': {
      router: require('@xeplr/factory').router({
        access: true,
        auth: {
          view: memberGate,
          write: memberGate,
          // Designing, new forms and publishing change tables: Super Admin
          // only (routes/access.js).
          design: [memberGate, access.superAdminOnly]
        }
      }),
      catalog: catalog.factory
    },
    '/': { router: router, catalog: catalog.base }
  };
}

module.exports = router;
module.exports.mounts = mounts;
