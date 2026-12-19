-- Reject UPDATE and DELETE on append-only audit and approval tables for all roles.
create or replace function prevent_row_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Tabel % bersifat append-only/immutable: operasi % ditolak', tg_table_name, tg_op
    using errcode = 'P0001';
end;
$$;
--> statement-breakpoint
create trigger audit_logs_no_update_delete
  before update or delete on audit_logs
  for each row execute function prevent_row_mutation();
--> statement-breakpoint
create trigger approval_decisions_no_update_delete
  before update or delete on approval_decisions
  for each row execute function prevent_row_mutation();
--> statement-breakpoint
create trigger limit_audit_log_no_update_delete
  before update or delete on limit_audit_log
  for each row execute function prevent_row_mutation();
