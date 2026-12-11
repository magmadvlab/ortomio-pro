SELECT 'rel' AS k, c.oid::regclass::text AS n,
       concat_ws('|', c.relkind, c.relrowsecurity, c.relforcerowsecurity, c.reloptions, c.relacl) AS v
FROM pg_class c JOIN pg_namespace ns ON ns.oid = c.relnamespace
WHERE ns.nspname IN ('public', 'private')
UNION ALL
SELECT 'col', attrelid::regclass || '.' || attname,
       concat_ws('|', format_type(atttypid, atttypmod), attnotnull, attacl, pg_get_expr(adbin, adrelid))
FROM pg_attribute LEFT JOIN pg_attrdef ON adrelid = attrelid AND adnum = attnum
WHERE attnum > 0 AND NOT attisdropped
  AND attrelid IN (SELECT oid FROM pg_class WHERE relnamespace = 'public'::regnamespace)
UNION ALL
SELECT 'func', oid::regprocedure::text, pg_get_functiondef(oid) || coalesce(proacl::text, '')
FROM pg_proc
WHERE prokind = 'f' AND pronamespace IN ('public'::regnamespace, 'private'::regnamespace)
UNION ALL
SELECT 'policy', schemaname || '.' || tablename || '.' || policyname,
       concat_ws('|', cmd, permissive, roles, qual, with_check)
FROM pg_policies
UNION ALL
SELECT 'index', indexname, indexdef FROM pg_indexes WHERE schemaname = 'public'
UNION ALL
SELECT 'constraint', conrelid::regclass || '.' || conname, pg_get_constraintdef(oid)
FROM pg_constraint WHERE connamespace = 'public'::regnamespace
UNION ALL
SELECT 'view', viewname, definition FROM pg_views WHERE schemaname = 'public'
UNION ALL
SELECT 'trigger', tgrelid::regclass || '.' || tgname, pg_get_triggerdef(oid)
FROM pg_trigger WHERE NOT tgisinternal
