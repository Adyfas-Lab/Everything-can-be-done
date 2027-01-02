import "server-only";
import { getSqlClient } from "@/lib/db/client";

export async function adminHistory(kind: string, page: number) {
  const sql = getSqlClient();
  return sql`with history(id,at,actor,category,event,target,reason,result,details) as (
 select id,created_at,actor,case when event='stt' then 'system' when event in ('control','limits') then 'users' else 'security' end,event,null::uuid,null::text,
 case when success then 'ok' else 'failed' end,null::jsonb from admin_events
 union all
 select id,created_at,changed_by,'users',coalesce(after_value->>'action','limits'),user_id,reason,'ok',
 jsonb_build_object('before',before_value,'after',after_value) from limit_audit_log
 union all
 select id,started_at,admin_id,'data',operation,target_id,reason,
 case when stage='done' then 'ok' when failures>0 then 'retry' else 'pending' end,
 jsonb_build_object('failures',failures,'threads',impact->'threads','objects',impact->'objects')
 from user_cleanup where reset_id is null
 union all
 select id,started_at,admin_id,'data','reset',null,reason,
 case when finished_at is not null then 'ok' when exists(select 1 from user_cleanup j where j.reset_id=r.id and failures>0 and target_id is not null) then 'retry' else 'pending' end,impact
 from database_resets r
 )
 select h.*,a.email as admin_email,u.email as user_email from history h
 left join profiles a on h.actor=a.id left join profiles u on h.target=u.id
 where (${kind}::text='' or h.category=${kind})
 order by at desc,h.id desc limit 21 offset ${(page - 1) * 20}`;
}

export async function ownerSecurity(id: string) {
  const sql = getSqlClient();
  const [row] = await sql`select
 case when login_window>now()-interval '5 minutes' then login_count else 0 end as logins,
 case when mfa_window>now()-interval '5 minutes' then mfa_count else 0 end as mfa,
 (select count(*) from admin_events where actor=user_id and event in ('mfa','confirm') and not success and created_at>now()-interval '24 hours') as rejected
 from admin_owner where user_id=${id}`;
  return row;
}
