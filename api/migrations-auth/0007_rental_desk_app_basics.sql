-- 0007_rental_desk_app_basics.sql
--
-- 'Use Rental Desk' (rental-desk:app): the API's own GET / and GET /whoami
-- (routes/index.js; Home asks /whoami who is signed in). They are registered
-- with auth by path at startup (routes/catalog.js) and get this row's roles —
-- every role there is, since whoever signs in reaches them. Auth runs
-- AUTH_ROUTES=closed, so without a role a route is refused to everyone.
-- Grants nothing else. Idempotent: safe to re-run.

INSERT INTO "apis" (id, name, "apiGroup", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), v.name, v."group", true, '*', now(), now()
FROM (VALUES
  ('Use Rental Desk', 'rental-desk:app')
) AS v(name, "group")
WHERE NOT EXISTS (SELECT 1 FROM "apis" a WHERE a."apiGroup" = v."group" AND a.name = v.name);

INSERT INTO "apisRolesMapping" (id, "roleId", "apiId", "isActive", "mtId1", "recordCreatedDate", "recordModifiedDate")
SELECT encode(gen_random_bytes(12), 'hex'), r.id, a.id, true, '*', now(), now()
FROM "roles" r CROSS JOIN "apis" a
WHERE a."apiGroup" = 'rental-desk:app' AND a.name = 'Use Rental Desk'
  AND NOT EXISTS (SELECT 1 FROM "apisRolesMapping" m WHERE m."roleId" = r.id AND m."apiId" = a.id);
