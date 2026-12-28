// EVERY ROUTE IS IN THE CATALOG, AND REACHES THE ROLES THAT USE IT.
//
// Auth runs AUTH_ROUTES=closed: a route with no `apis` row, or a row no role
// is mapped to, is refused to everyone (NOT_IN_CATALOG / NOT_MAPPED). So this
// proves, from the REAL routers and the REAL migrations — never a hand-kept
// list — that
//   1. each router app.js mounts carries a catalog equal to what it serves;
//   2. registered the way base-apis registers them (mount prefix in front),
//      on an auth database built from auth's migrations and every
//      XEPLR_AUTH_MIGRATIONS directory, every route is in the catalog, mapped,
//      in a group, and reaches a role besides Super Admin (system-scope rows
//      excepted) — @xeplr/auth's catalogCheck.findGaps, all four lists empty.
//
// Part 2 builds a throwaway database on the local Postgres (PGHOST, PGPORT,
// PGUSER, PGPASSWORD; default localhost:5432 as you) and drops it after.
var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('fs');
var os = require('os');
var path = require('path');
var express = require('express');
var check = require('@xeplr/auth').catalogCheck;

check.recordRoutes(express);   // before any router is built

var API = path.join(__dirname, '..');
var routes = require('../routes');
var access = require('../routes/access');
var app = require('../app');
var workflowApi = require('@xeplr/workflow-api');
// base-apis' own prefixing and auth's own registration — what runs at startup.
var withPrefix = require('@xeplr/base-apis/lib/catalog').withPrefix;
var register = require(path.join(path.dirname(require.resolve('@xeplr/auth')), 'lib', 'catalogRegister'));

var PG = {
  host: process.env.PGHOST || 'localhost',
  port: Number(process.env.PGPORT) || 5432,
  user: process.env.PGUSER || os.userInfo().username,
  password: process.env.PGPASSWORD || ''
};

// A route written as a regular expression is listed as its source; its
// catalog line is the wildcard auth matches it by.
var REGEX_PATHS = { '/^\\/factory\\/files\\/(.+)$': '/factory/files/*' };
function mapPath(p) {
  return Object.keys(REGEX_PATHS).reduce(function(out, re) { return out.split(re).join(REGEX_PATHS[re]); }, p);
}

function served(router) {
  var a = express();
  a.use(router);
  var listed = check.listRoutes(a, { mapPath: mapPath });
  assert.deepEqual(listed.unknown || [], [], 'every router was built after recordRoutes');
  return listed.routes.map(function(r) { return { method: r.method.toUpperCase(), path: r.path }; });
}
function lines(list) {
  return list.map(function(r) { return r.method + ' ' + r.path; }).sort();
}
function joinPath(prefix, p) {
  var joined = ('/' + prefix + '/' + p).replace(/\/{2,}/g, '/');
  return joined.length > 1 ? joined.replace(/\/+$/, '') : joined;
}

// The screens' router needs factory's stores: init() on a knex with no
// connection made (listing routes sends no query), destroyed after.
var idle = require('knex')({ client: 'pg', connection: Object.assign({ database: 'postgres' }, PG), pool: { min: 0, max: 1 } });
var mounts;
test.before(async function() {
  await require('@xeplr/factory').init({ knex: idle });
  mounts = routes.mounts({ memberGate: access.anyone });
});
test.after(function() { return idle.destroy(); });

/** Every route the API serves, with its mount prefix — the gate's view. */
function allServed() {
  var out = [];
  Object.keys(mounts).forEach(function(at) {
    // /api/workflow is routes/flows.js, which hands over to workflow-api's
    // router once bin/www has built it on its own database. That router
    // serves exactly workflow-api's catalog (checked by the package's test).
    var list = at === '/api/workflow' ? mounts[at].catalog.routes : served(mounts[at].router);
    list.forEach(function(r) { out.push({ method: r.method, path: joinPath(at, r.path) }); });
  });
  return out;
}

test('every router is mounted top-level, each with its catalog', function() {
  assert.deepEqual(Object.keys(mounts), ['/api/workflow', '/api', '/']);
  Object.keys(mounts).forEach(function(at) {
    assert.ok(mounts[at].router, at + ' has a router');
    assert.ok(mounts[at].catalog && Array.isArray(mounts[at].catalog.routes), at + ' has a catalog');
  });
});

test('/api/workflow registers @xeplr/workflow-api\'s own routes, and serves none of its own', function() {
  assert.equal(mounts['/api/workflow'].catalog, workflowApi.catalog);
  assert.deepEqual(served(mounts['/api/workflow'].router), []);
});

['/api', '/'].forEach(function(at) {
  test(at + ': its catalog is exactly what its router serves', function() {
    assert.deepEqual(lines(mounts[at].catalog.routes), lines(served(mounts[at].router)));
  });
});

// app.js's publicPaths skip the gate, so each must be a route a catalog marks
// public. workflow-api's own public routes (hooks, resume) are not opened by
// this app: the gate still asks for a token there.
test('app.js\'s publicPaths are the app\'s public routes; the only other public ones are workflow-api\'s', function() {
  var pub = [];
  Object.keys(mounts).filter(function(at) { return at !== '/api/workflow'; }).forEach(function(at) {
    mounts[at].catalog.routes.forEach(function(r) { if (r.public) pub.push(joinPath(at, r.path)); });
  });
  assert.deepEqual(pub.sort(), app.publicPaths.slice().sort());
});

// XEPLR_AUTH_MIGRATIONS as an install sets it (production.env.example).
function authMigrationDirs() {
  var line = fs.readFileSync(path.join(API, 'production.env.example'), 'utf8').match(/^XEPLR_AUTH_MIGRATIONS=(.*)$/m);
  assert.ok(line, 'production.env.example sets XEPLR_AUTH_MIGRATIONS');
  return line[1].split(',').map(function(d) { return path.resolve(API, d.trim()); });
}

test('registered with auth, every route is in the catalog and reaches the roles that use it', async function() {
  var knexLib = require('knex');
  var db = require('@xeplr/db');
  var admin = knexLib({ client: 'pg', connection: Object.assign({ database: 'postgres' }, PG), pool: { min: 0, max: 1 } });
  try {
    await admin.raw('SELECT 1');
  } catch (err) {
    await admin.destroy();
    assert.fail('No Postgres at ' + PG.host + ':' + PG.port + ' (' + err.message + ') — this check needs one.');
  }
  var name = 'rental_desk_catalog_' + process.pid + '_' + Date.now();
  // The first account's placeholders, in a database dropped afterwards.
  process.env.AUTH_SUPER_ADMIN_EMAIL = process.env.AUTH_SUPER_ADMIN_EMAIL || 'sa@catalog.check';
  process.env.AUTH_SUPER_ADMIN_PASSWORD = process.env.AUTH_SUPER_ADMIN_PASSWORD || 'catalogcheck1';
  var knex;
  try {
    await admin.raw('CREATE DATABASE ??', [name]);
    await db.resolveConfig('rentaldeskcatalogtest', PG);
    await db.sqlMigrator.up({
      db: name,
      dir: path.join(path.dirname(require.resolve('@xeplr/auth')), 'migrations'),
      extDir: authMigrationDirs().join(','),
      connectionName: 'rentaldeskcatalogtest'
    });
    knex = knexLib({ client: 'pg', connection: Object.assign({ database: name }, PG), pool: { min: 0, max: 1 } });
    for (var at of Object.keys(mounts)) {
      await register.registerCatalog(knex, register.checkCatalog(withPrefix(at, mounts[at].catalog)));
    }
    var catalog = await check.loadCatalog(knex);
    var gaps = check.findGaps({ routes: allServed(), catalog: catalog, publicPaths: app.publicPaths });
    assert.deepEqual(gaps, { notInCatalog: [], unmapped: [], superAdminOnly: [], noGroup: [] });
  } finally {
    if (knex) await knex.destroy();
    await admin.raw('DROP DATABASE IF EXISTS ?? WITH (FORCE)', [name]);
    await admin.destroy();
  }
});
