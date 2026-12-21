alter table canvas_components enable row level security;
alter table canvas_links enable row level security;
--> statement-breakpoint
create policy canvas_components_select_owner on canvas_components
  for select to authenticated using (public.is_workspace_owner(workspace_id));
create policy canvas_components_insert_owner on canvas_components
  for insert to authenticated with check (public.is_workspace_owner(workspace_id));
create policy canvas_components_update_owner on canvas_components
  for update to authenticated
  using (public.is_workspace_owner(workspace_id))
  with check (public.is_workspace_owner(workspace_id));
create policy canvas_components_delete_owner on canvas_components
  for delete to authenticated using (public.is_workspace_owner(workspace_id));
--> statement-breakpoint
create policy canvas_links_select_owner on canvas_links
  for select to authenticated using (public.is_workspace_owner(workspace_id));
create policy canvas_links_insert_owner on canvas_links
  for insert to authenticated with check (public.is_workspace_owner(workspace_id));
create policy canvas_links_update_owner on canvas_links
  for update to authenticated
  using (public.is_workspace_owner(workspace_id))
  with check (public.is_workspace_owner(workspace_id));
create policy canvas_links_delete_owner on canvas_links
  for delete to authenticated using (public.is_workspace_owner(workspace_id));
