-- Defense-in-depth RLS policies for Supabase client roles (anon/authenticated).
-- Drizzle connects with table-owner credentials and enforces workspace checks in server code.
create or replace function public.is_workspace_owner(p_workspace_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.workspaces w
    where w.id = p_workspace_id and w.owner_id = auth.uid()
  );
$$;
--> statement-breakpoint
revoke all on function public.is_workspace_owner(uuid) from public;
grant execute on function public.is_workspace_owner(uuid) to authenticated;
--> statement-breakpoint
alter table profiles enable row level security;
alter table user_limits enable row level security;
alter table usage_daily enable row level security;
alter table limit_audit_log enable row level security;
alter table workspaces enable row level security;
alter table fee_rules enable row level security;
alter table products enable row level security;
alter table files enable row level security;
alter table file_mappings enable row level security;
alter table sales_rows enable row level security;
alter table income_rows enable row level security;
alter table datasets enable row level security;
alter table canvases enable row level security;
alter table canvas_widgets enable row level security;
alter table threads enable row level security;
alter table pending_actions enable row level security;
alter table approval_decisions enable row level security;
alter table drafts enable row level security;
alter table audit_logs enable row level security;
alter table agent_runs enable row level security;
alter table tool_traces enable row level security;
alter table user_answers enable row level security;
--> statement-breakpoint
create policy profiles_select_own on profiles
  for select to authenticated using (id = auth.uid());

create policy user_limits_select_own on user_limits
  for select to authenticated using (user_id = auth.uid());

create policy usage_daily_select_own on usage_daily
  for select to authenticated using (user_id = auth.uid());

create policy limit_audit_select_own on limit_audit_log
  for select to authenticated using (user_id = auth.uid());

create policy workspaces_select_own on workspaces
  for select to authenticated using (owner_id = auth.uid());

create policy workspaces_update_own on workspaces
  for update to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
--> statement-breakpoint
do $$
declare
  t text;
  workspace_tables text[] := array[
    'fee_rules','products','files','file_mappings','sales_rows','income_rows',
    'datasets','canvases','canvas_widgets','threads','pending_actions','drafts',
    'agent_runs','tool_traces','user_answers'
  ];
begin
  foreach t in array workspace_tables loop
    execute format(
      'create policy %I on %I for select to authenticated using (public.is_workspace_owner(workspace_id))',
      t || '_select_owner', t);
    execute format(
      'create policy %I on %I for insert to authenticated with check (public.is_workspace_owner(workspace_id))',
      t || '_insert_owner', t);
    execute format(
      'create policy %I on %I for update to authenticated using (public.is_workspace_owner(workspace_id)) with check (public.is_workspace_owner(workspace_id))',
      t || '_update_owner', t);
    execute format(
      'create policy %I on %I for delete to authenticated using (public.is_workspace_owner(workspace_id))',
      t || '_delete_owner', t);
  end loop;

  execute 'create policy approval_decisions_select_owner on approval_decisions for select to authenticated using (public.is_workspace_owner(workspace_id))';
  execute 'create policy approval_decisions_insert_owner on approval_decisions for insert to authenticated with check (public.is_workspace_owner(workspace_id) and decided_by = auth.uid())';

  execute 'create policy audit_logs_select_owner on audit_logs for select to authenticated using (public.is_workspace_owner(workspace_id))';
  execute 'create policy audit_logs_insert_owner on audit_logs for insert to authenticated with check (public.is_workspace_owner(workspace_id))';
end;
$$;
