-- Rollback of 20261129000068_growth_audit_requests.sql (run after _guard.sql, inside one transaction).
-- Removes only the intake function; prospects already created stay (they are ordinary prospect rows).
drop function if exists public_create_audit_request(text,text,text,text,text,text);
