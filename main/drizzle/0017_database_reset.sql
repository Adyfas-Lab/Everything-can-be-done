CREATE TABLE public.database_resets (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 admin_id uuid NOT NULL REFERENCES public.admin_owner(user_id),
 reason text NOT NULL CHECK(reason IN ('maintenance','privacy')),
 impact jsonb NOT NULL,
 started_at timestamptz NOT NULL DEFAULT now(),
 finished_at timestamptz
);
CREATE UNIQUE INDEX one_active_reset ON public.database_resets ((true)) WHERE finished_at IS NULL;
ALTER TABLE public.database_resets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.database_resets FROM PUBLIC,anon,authenticated;
ALTER TABLE public.user_cleanup ADD COLUMN reset_id uuid REFERENCES public.database_resets(id);
CREATE INDEX reset_jobs ON public.user_cleanup(reset_id,workspace_id) WHERE reset_id IS NOT NULL;
ALTER TABLE public.agent_runs ADD COLUMN heartbeat_at timestamptz;
--> statement-breakpoint
CREATE FUNCTION public.reset_tables() RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
 SELECT ARRAY['audit_logs','approval_decisions','pending_actions','tool_traces','user_answers',
 'messages','agent_runs','canvas_form_submissions','canvas_form_inputs','canvas_forms',
 'canvas_links','canvas_components','canvas_revisions','canvases','dataset_rows','datasets',
 'recipes','drafts','sales_rows','income_rows','file_mappings','files','products','threads']
$$;
REVOKE ALL ON FUNCTION public.reset_tables() FROM PUBLIC,anon,authenticated;
--> statement-breakpoint
CREATE FUNCTION public.guard_reset() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
BEGIN
 IF EXISTS(SELECT 1 FROM public.user_cleanup WHERE reset_id IS NOT NULL AND workspace_id=NEW.workspace_id AND stage<>'database')
 THEN RAISE EXCEPTION 'Reset in progress'; END IF;
 RETURN NEW;
END $$;
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY public.reset_tables() LOOP
   EXECUTE format('CREATE TRIGGER guard_reset BEFORE INSERT OR UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.guard_reset()',t);
 END LOOP;
END $$;
--> statement-breakpoint
CREATE FUNCTION public.reset_preview() RETURNS jsonb LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE uid uuid; summary jsonb; item record; counts jsonb='{}'; stamp text=''; affected int=0;
 active int; expired int; cutoff timestamptz=now()-interval '1 hour'; pending database_resets;
BEGIN
 SELECT * INTO pending FROM database_resets WHERE finished_at IS NULL;
 IF FOUND THEN
   RETURN jsonb_build_object('revision',pending.id,'impact',pending.impact,'resume',true,'reason',pending.reason,
    'remaining',(SELECT count(*) FROM user_cleanup WHERE reset_id=pending.id AND target_id IS NOT NULL));
 END IF;
 FOR uid IN SELECT p.id FROM profiles p JOIN workspaces w ON w.owner_id=p.id
 WHERE p.role='user' AND NOT EXISTS(SELECT 1 FROM admin_owner WHERE user_id=p.id) ORDER BY p.id LOOP
   summary=cleanup_preview(uid);
   stamp=stamp||(summary->>'revision');
   affected=affected+1;
   FOR item IN SELECT * FROM jsonb_each_text((summary->'impact')-ARRAY['fee_rules','usage_daily','limit_audit_log']) LOOP
     counts=counts||jsonb_build_object(item.key,coalesce((counts->>item.key)::bigint,0)+item.value::bigint);
   END LOOP;
 END LOOP;
 SELECT count(*) FILTER(WHERE coalesce(heartbeat_at,started_at)>=cutoff),
        count(*) FILTER(WHERE coalesce(heartbeat_at,started_at)<cutoff)
 INTO active,expired FROM agent_runs WHERE status='running';
 RETURN jsonb_build_object('revision',md5(stamp),'impact',counts||jsonb_build_object('workspaces',affected,'expired',expired),
 'busy',active>0 OR EXISTS(SELECT 1 FROM user_cleanup WHERE target_id IS NOT NULL)
 OR EXISTS(SELECT 1 FROM usage_daily WHERE (pending_in>0 OR pending_out>0) AND updated_at>=cutoff));
END $$;
REVOKE ALL ON FUNCTION public.reset_preview() FROM PUBLIC,anon,authenticated;
--> statement-breakpoint
CREATE FUNCTION public.begin_database_reset(actor uuid, why text, revision text, phrase text) RETURNS uuid
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE batch uuid; t text; uid uuid; w uuid; summary jsonb; job uuid; edge record; crossed boolean;
BEGIN
 IF phrase IS DISTINCT FROM 'RESET DATA ATHENA' OR NOT EXISTS(SELECT 1 FROM admin_owner WHERE user_id=actor)
 THEN RAISE EXCEPTION 'Invalid reset'; END IF;
 LOCK TABLE database_resets,user_cleanup,profiles,user_limits,workspaces,usage_daily,fee_rules,chat_cleanup IN SHARE ROW EXCLUSIVE MODE NOWAIT;
 FOREACH t IN ARRAY reset_tables() LOOP
   EXECUTE format('LOCK TABLE public.%I IN SHARE ROW EXCLUSIVE MODE NOWAIT',t);
 END LOOP;
 summary=reset_preview();
 IF revision IS DISTINCT FROM summary->>'revision' OR (summary->>'busy')::boolean THEN RAISE EXCEPTION 'Refresh preview'; END IF;
 IF (summary->>'resume')::boolean THEN
   SELECT id INTO STRICT batch FROM database_resets WHERE id=revision::uuid AND admin_id=actor AND reason=why AND finished_at IS NULL;
   RETURN batch;
 END IF;
 INSERT INTO database_resets(admin_id,reason,impact) VALUES(actor,why,summary->'impact') RETURNING id INTO batch;
 FOR uid,w IN SELECT p.id,ws.id FROM profiles p JOIN workspaces ws ON ws.owner_id=p.id
 WHERE p.role='user' AND NOT EXISTS(SELECT 1 FROM admin_owner WHERE user_id=p.id) ORDER BY p.id LOOP
 summary=cleanup_preview(uid);
 IF EXISTS(SELECT 1 FROM files WHERE workspace_id=w AND (uploaded_by<>uid OR storage_path NOT LIKE w::text||'/%'))
 OR EXISTS(SELECT 1 FROM agent_runs WHERE workspace_id=w AND user_id<>uid)
 OR EXISTS(SELECT 1 FROM chat_cleanup c WHERE c.user_id=uid AND
   ((c.kind='file' AND (w IS NULL OR c.target NOT LIKE w::text||'/%')) OR
   (c.kind='memory' AND EXISTS(SELECT 1 FROM threads t WHERE t.id::text=c.target AND t.workspace_id IS DISTINCT FROM w))))
 THEN RAISE EXCEPTION 'Inconsistent ownership'; END IF;
 -- Stop before a cascading FK can remove or detach another workspace's rows.
 FOR edge IN
   SELECT child.relname AS child_table,parent.relname AS parent_table,
          src.attname AS child_key,dst.attname AS parent_key
   FROM pg_constraint k
   JOIN pg_class child ON child.oid=k.conrelid
   JOIN pg_class parent ON parent.oid=k.confrelid
   JOIN pg_attribute src ON src.attrelid=k.conrelid AND src.attnum=k.conkey[1]
   JOIN pg_attribute dst ON dst.attrelid=k.confrelid AND dst.attnum=k.confkey[1]
   WHERE k.contype='f' AND k.connamespace='public'::regnamespace
     AND parent.relnamespace='public'::regnamespace AND cardinality(k.conkey)=1
     AND EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=k.conrelid AND attname='workspace_id')
     AND EXISTS(SELECT 1 FROM pg_attribute WHERE attrelid=k.confrelid AND attname='workspace_id')
 LOOP
   EXECUTE format('SELECT EXISTS(SELECT 1 FROM public.%I child JOIN public.%I parent ON child.%I=parent.%I WHERE parent.workspace_id=$1 AND child.workspace_id IS DISTINCT FROM $1)',
     edge.child_table,edge.parent_table,edge.child_key,edge.parent_key) INTO crossed USING w;
   IF crossed THEN RAISE EXCEPTION 'Cross-workspace reference'; END IF;
 END LOOP;
 INSERT INTO user_cleanup(target_id,admin_id,workspace_id,operation,reason,impact,stage,reset_id)
 VALUES(uid,actor,w,'data',why,summary->'impact','database',batch) RETURNING id INTO job;
 UPDATE user_limits SET sessions_revoked_at=clock_timestamp() WHERE user_id=uid;
 UPDATE agent_runs SET status='failed',finished_at=now() WHERE workspace_id=w AND status='running';
 UPDATE usage_daily SET tokens_in=greatest(0,tokens_in-pending_in),tokens_out=greatest(0,tokens_out-pending_out),
 pending_in=0,pending_out=0,updated_at=now() WHERE user_id=uid AND (pending_in>0 OR pending_out>0);
 INSERT INTO chat_cleanup SELECT uid,'memory',id::text FROM threads WHERE workspace_id=w ON CONFLICT DO NOTHING;
 INSERT INTO chat_cleanup SELECT uid,'file',name FROM storage.objects WHERE bucket_id='business-files' AND name LIKE w::text||'/%' ON CONFLICT DO NOTHING;
 INSERT INTO chat_cleanup SELECT uid,'file',storage_path FROM files WHERE workspace_id=w ON CONFLICT DO NOTHING;
 FOREACH t IN ARRAY reset_tables() LOOP
   EXECUTE format('DELETE FROM public.%I WHERE workspace_id=$1',t) USING w;
 END LOOP;
 UPDATE user_cleanup SET stage='memory',updated_at=now() WHERE id=job;
 END LOOP;
 RETURN batch;
END $$;
REVOKE ALL ON FUNCTION public.begin_database_reset(uuid,text,text,text) FROM PUBLIC,anon,authenticated;
