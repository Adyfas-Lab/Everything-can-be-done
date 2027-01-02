CREATE TABLE public.user_cleanup (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 target_id uuid UNIQUE REFERENCES public.profiles(id) ON DELETE SET NULL,
 admin_id uuid NOT NULL REFERENCES public.admin_owner(user_id),
 workspace_id uuid,
 operation text NOT NULL CHECK (operation IN ('data','account')),
 reason text NOT NULL CHECK (reason IN ('request','privacy','maintenance','abuse')),
 impact jsonb NOT NULL,
 stage text NOT NULL CHECK (stage IN ('database','memory','storage','auth','done')),
 started_xid xid8 NOT NULL DEFAULT pg_current_xact_id(),
 started_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 failures int NOT NULL DEFAULT 0,
 CHECK (target_id IS DISTINCT FROM admin_id)
);
--> statement-breakpoint
CREATE TABLE public.cleanup_events (
 job_id uuid NOT NULL REFERENCES public.user_cleanup(id),
 category text NOT NULL, occurred_at timestamptz NOT NULL
);
--> statement-breakpoint
CREATE TABLE public.deleted_usage (
 day date PRIMARY KEY, tokens_in bigint NOT NULL, tokens_out bigint NOT NULL, runs bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE public.user_cleanup ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cleanup_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deleted_usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.user_cleanup,public.cleanup_events,public.deleted_usage FROM PUBLIC,anon,authenticated;
--> statement-breakpoint
-- Only the transaction that created a scoped cleanup can retire immutable rows.
CREATE OR REPLACE FUNCTION public.prevent_row_mutation() RETURNS trigger
LANGUAGE plpgsql SET search_path = pg_catalog, public AS $$
DECLARE j public.user_cleanup;
BEGIN
 IF TG_OP='DELETE' THEN
   SELECT * INTO j FROM public.user_cleanup WHERE started_xid=pg_current_xact_id() AND stage='database';
   IF FOUND THEN
     IF TG_TABLE_NAME='limit_audit_log' THEN
       IF j.operation='account' AND (OLD.user_id=j.target_id OR OLD.changed_by=j.target_id) THEN
         INSERT INTO public.cleanup_events VALUES(j.id,'quota',OLD.created_at);
         RETURN OLD;
       END IF;
     ELSIF OLD.workspace_id=j.workspace_id THEN
       IF TG_TABLE_NAME='audit_logs' THEN
         INSERT INTO public.cleanup_events VALUES(j.id,'audit/'||OLD.actor,OLD.created_at);
       ELSE
         INSERT INTO public.cleanup_events VALUES(j.id,'approval/'||OLD.decision,OLD.decided_at);
       END IF;
       RETURN OLD;
     END IF;
   END IF;
 END IF;
 RAISE EXCEPTION 'Immutable audit record';
END $$;
--> statement-breakpoint
-- The Auth cascade finishes the job atomically, dropping the target UUID.
CREATE FUNCTION public.finish_user_cleanup() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.target_id IS NULL AND OLD.target_id IS NOT NULL THEN
   IF (OLD.operation='account' AND OLD.stage<>'auth') OR (OLD.operation='data' AND OLD.stage<>'storage') THEN
     RAISE EXCEPTION 'Incomplete cleanup';
   END IF;
   NEW.stage='done'; NEW.workspace_id=NULL; NEW.updated_at=now();
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER finish_cleanup BEFORE UPDATE OF target_id ON public.user_cleanup
 FOR EACH ROW EXECUTE FUNCTION public.finish_user_cleanup();
--> statement-breakpoint
CREATE FUNCTION public.guard_user_cleanup() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE uid uuid;
BEGIN
 IF TG_TABLE_NAME='workspaces' THEN uid=NEW.owner_id; ELSE uid=NEW.user_id; END IF;
 IF EXISTS(SELECT 1 FROM public.user_cleanup WHERE target_id=uid AND stage<>'database') THEN
   RAISE EXCEPTION 'Account cleanup in progress';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER cleanup_workspace BEFORE INSERT ON public.workspaces FOR EACH ROW EXECUTE FUNCTION public.guard_user_cleanup();
CREATE TRIGGER cleanup_limits BEFORE UPDATE ON public.user_limits FOR EACH ROW EXECUTE FUNCTION public.guard_user_cleanup();
CREATE TRIGGER cleanup_audit BEFORE INSERT ON public.limit_audit_log FOR EACH ROW EXECUTE FUNCTION public.guard_user_cleanup();
--> statement-breakpoint
CREATE FUNCTION public.cleanup_preview(uid uuid) RETURNS jsonb
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE w uuid; t text; n bigint; stamp text; signature text; impact jsonb='{}'; mail text;
BEGIN
 SELECT p.email,ws.id,concat(p.xmin,'/',a.xmin,'/',l.xmin,'/',ws.xmin)
 INTO mail,w,signature FROM profiles p JOIN auth.users a ON a.id=p.id
 JOIN user_limits l ON l.user_id=p.id LEFT JOIN workspaces ws ON ws.owner_id=p.id
 WHERE p.id=uid AND p.role='user' AND lower(a.email)=lower(p.email)
 AND (a.raw_app_meta_data->>'athena_owner') IS DISTINCT FROM 'true'
 AND NOT EXISTS(SELECT 1 FROM admin_owner WHERE user_id=uid);
 IF NOT FOUND THEN RAISE EXCEPTION 'Invalid cleanup target'; END IF;
 FOREACH t IN ARRAY ARRAY['threads','messages','agent_runs','tool_traces','user_answers','files','sales_rows','income_rows','file_mappings','products','datasets','dataset_rows','recipes','canvases','canvas_components','canvas_revisions','canvas_links','canvas_forms','canvas_form_inputs','canvas_form_submissions','drafts','pending_actions','approval_decisions','audit_logs','fee_rules','usage_daily','chat_cleanup','limit_audit_log'] LOOP
   EXECUTE format('SELECT count(*),coalesce(sum(hashtextextended(ctid::text||'':''||xmin::text,0)),0)::text FROM public.%I WHERE %s',t,
    CASE WHEN t='limit_audit_log' THEN 'user_id=$1 or changed_by=$1' WHEN t IN ('usage_daily','chat_cleanup') THEN 'user_id=$1' ELSE 'workspace_id=$2' END)
   INTO n,stamp USING uid,w;
   impact=impact||jsonb_build_object(t,n); signature=signature||'/'||stamp;
 END LOOP;
 SELECT count(*),coalesce(sum(hashtextextended(name||xmin::text,0)),0)::text INTO n,stamp
 FROM storage.objects WHERE bucket_id='business-files' AND name LIKE w::text||'/%';
 RETURN jsonb_build_object('email',mail,'workspace',w,'impact',impact||jsonb_build_object('objects',n),
 'revision',md5(signature||'/'||stamp||'/'||uid::text||mail),
 'busy',EXISTS(SELECT 1 FROM agent_runs WHERE workspace_id=w AND status='running')
 OR EXISTS(SELECT 1 FROM usage_daily WHERE user_id=uid AND (pending_in>0 OR pending_out>0)));
END $$;
REVOKE ALL ON FUNCTION public.cleanup_preview(uuid) FROM PUBLIC,anon,authenticated;
--> statement-breakpoint
CREATE FUNCTION public.begin_user_cleanup(uid uuid, actor uuid, op text, why text, revision text, phrase text) RETURNS uuid
LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE w uuid; summary jsonb; job uuid; replacement uuid; edge record; crossed boolean;
BEGIN
 IF actor=uid OR NOT EXISTS(SELECT 1 FROM admin_owner WHERE user_id=actor) THEN RAISE EXCEPTION 'Invalid owner'; END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended(uid::text||':quota',0));
 PERFORM 1 FROM profiles WHERE id=uid FOR UPDATE;
 PERFORM 1 FROM user_limits WHERE user_id=uid FOR UPDATE;
 SELECT id INTO w FROM workspaces WHERE owner_id=uid FOR UPDATE;
 IF EXISTS(SELECT 1 FROM user_cleanup WHERE target_id=uid) THEN RAISE EXCEPTION 'Already queued'; END IF;
 summary=cleanup_preview(uid);
 IF revision IS DISTINCT FROM summary->>'revision' OR (summary->>'busy')::boolean
 OR phrase IS DISTINCT FROM (CASE WHEN op='account' THEN summary->>'email' ELSE 'HAPUS DATA' END)
 OR (summary->>'workspace')::uuid IS DISTINCT FROM w THEN RAISE EXCEPTION 'Refresh preview'; END IF;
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
 INSERT INTO user_cleanup(target_id,admin_id,workspace_id,operation,reason,impact,stage)
 VALUES(uid,actor,w,op,why,summary->'impact','database') RETURNING id INTO job;
 UPDATE user_limits SET sessions_revoked_at=clock_timestamp(),is_active=CASE WHEN op='account' THEN false ELSE is_active END WHERE user_id=uid;
 INSERT INTO chat_cleanup SELECT uid,'memory',id::text FROM threads WHERE workspace_id=w ON CONFLICT DO NOTHING;
 INSERT INTO chat_cleanup SELECT uid,'file',name FROM storage.objects WHERE bucket_id='business-files' AND name LIKE w::text||'/%' ON CONFLICT DO NOTHING;
 INSERT INTO chat_cleanup SELECT uid,'file',storage_path FROM files WHERE workspace_id=w ON CONFLICT DO NOTHING;
 DELETE FROM audit_logs WHERE workspace_id=w;
 DELETE FROM approval_decisions WHERE workspace_id=w;
 DELETE FROM workspaces WHERE id=w AND owner_id=uid;
 IF op='account' THEN
   DELETE FROM limit_audit_log WHERE user_id=uid OR changed_by=uid;
   INSERT INTO deleted_usage AS d(day,tokens_in,tokens_out,runs)
   SELECT day,greatest(coalesce(u.tokens_in,0),coalesce(a.tokens_in,0)),
     greatest(coalesce(u.tokens_out,0),coalesce(a.tokens_out,0)),coalesce(u.runs,0)
   FROM (SELECT * FROM usage_daily WHERE user_id=uid) u
   FULL JOIN (SELECT * FROM archived_usage WHERE user_id=uid) a USING(day)
   ON CONFLICT(day) DO UPDATE SET tokens_in=d.tokens_in+excluded.tokens_in,tokens_out=d.tokens_out+excluded.tokens_out,runs=d.runs+excluded.runs;
   DELETE FROM usage_daily WHERE user_id=uid;
 ELSE
   INSERT INTO workspaces(owner_id) VALUES(uid) RETURNING id INTO replacement;
   INSERT INTO fee_rules(workspace_id) VALUES(replacement);
 END IF;
 UPDATE user_cleanup SET stage='memory',updated_at=now() WHERE id=job;
 RETURN job;
END $$;
REVOKE ALL ON FUNCTION public.begin_user_cleanup(uuid,uuid,text,text,text,text) FROM PUBLIC,anon,authenticated;
