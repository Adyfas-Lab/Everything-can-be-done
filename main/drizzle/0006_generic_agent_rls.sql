alter table dataset_rows enable row level security;
alter table recipes enable row level security;
alter table messages enable row level security;
alter table canvas_revisions enable row level security;
--> statement-breakpoint
create policy dataset_rows_select_owner on dataset_rows for select to authenticated using (public.is_workspace_owner(workspace_id));
create policy dataset_rows_insert_owner on dataset_rows for insert to authenticated with check (public.is_workspace_owner(workspace_id));
create policy dataset_rows_update_owner on dataset_rows for update to authenticated using (public.is_workspace_owner(workspace_id)) with check (public.is_workspace_owner(workspace_id));
create policy dataset_rows_delete_owner on dataset_rows for delete to authenticated using (public.is_workspace_owner(workspace_id));
--> statement-breakpoint
create policy recipes_select_owner on recipes for select to authenticated using (public.is_workspace_owner(workspace_id));
create policy recipes_insert_owner on recipes for insert to authenticated with check (public.is_workspace_owner(workspace_id));
create policy recipes_update_owner on recipes for update to authenticated using (public.is_workspace_owner(workspace_id)) with check (public.is_workspace_owner(workspace_id));
create policy recipes_delete_owner on recipes for delete to authenticated using (public.is_workspace_owner(workspace_id));
--> statement-breakpoint
create policy messages_select_owner on messages for select to authenticated using (public.is_workspace_owner(workspace_id));
create policy messages_insert_owner on messages for insert to authenticated with check (public.is_workspace_owner(workspace_id));
create policy messages_update_owner on messages for update to authenticated using (public.is_workspace_owner(workspace_id)) with check (public.is_workspace_owner(workspace_id));
create policy messages_delete_owner on messages for delete to authenticated using (public.is_workspace_owner(workspace_id));
--> statement-breakpoint
create policy canvas_revisions_select_owner on canvas_revisions for select to authenticated using (public.is_workspace_owner(workspace_id));
create policy canvas_revisions_insert_owner on canvas_revisions for insert to authenticated with check (public.is_workspace_owner(workspace_id));
create policy canvas_revisions_update_owner on canvas_revisions for update to authenticated using (public.is_workspace_owner(workspace_id)) with check (public.is_workspace_owner(workspace_id));
create policy canvas_revisions_delete_owner on canvas_revisions for delete to authenticated using (public.is_workspace_owner(workspace_id));
