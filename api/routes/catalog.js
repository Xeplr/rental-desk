// WHAT THIS API SERVES, by group — registered with auth at startup.
//
// routes/index.js mounts() gives app.js each router with its catalog
// (createApp routes `{ router, catalog }`, @xeplr/base-apis 3.3), and
// base-apis sends it to auth with the mount prefix in front. Auth adds the
// `METHOD /path` rows it lacks and never changes one it has: a route that
// names a `label` (an apis row of migrations-auth/) gets exactly that row's
// roles; a route without one gets every role holding its group.
//
// Auth runs AUTH_ROUTES=closed, so a route missing here is refused to
// everyone. test/catalog.test.js lists the real routers and fails when they
// differ, and checks every route reaches a role besides Super Admin.
var SOURCE = 'rental-desk';

function on(method, path, group, label) {
  var r = { method: method, path: path, group: group };
  if (label) r.label = label;
  return r;
}
function open(method, path) {
  return { method: method, path: path, public: true };
}

// routes/index.js's own router, at '/'. GET / and GET /whoami (Home asks who
// is signed in) are for whoever signs in: 'Use Rental Desk' (rental-desk:app,
// migrations-auth/0007) is held by every role.
exports.base = {
  source: SOURCE,
  groups: ['rental-desk:app'],
  routes: [
    open('GET', '/health'),
    on('GET', '/', 'rental-desk:app', 'Use Rental Desk'),
    on('GET', '/whoami', 'rental-desk:app', 'Use Rental Desk')
  ],
  menus: []
};

// The packages' own: every route they serve, its group and the label row
// their migrations-auth grant (XEPLR_AUTH_MIGRATIONS loads both).
exports.factory = require('@xeplr/factory').catalog;
exports.workflow = require('@xeplr/workflow-api').catalog;
