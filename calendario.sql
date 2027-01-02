-- Astren (antes JuinLoks) · calendario para suscribirse desde el Calendario de Apple (o Google Calendar).
-- Pega todo este texto en Supabase → SQL Editor → New query y pulsa "Run". Solo hace falta una vez.

-- 1. Un enlace secreto por persona
create table if not exists public.calendar_feeds (
  user_id    uuid primary key default auth.uid() references auth.users on delete cascade,
  token      text not null unique,
  created_at timestamptz not null default now()
);
alter table public.calendar_feeds enable row level security;
drop policy if exists "mi enlace de calendario" on public.calendar_feeds;
create policy "mi enlace de calendario" on public.calendar_feeds
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 2. Tipo de respuesta «calendario» (para que el Calendario de Apple lo entienda)
do $$ begin
  create domain "text/calendar" as text;
exception when duplicate_object then null;
end $$;

-- 3. Texto seguro dentro de un evento
create or replace function public.jl_ics_esc(x text) returns text
language sql immutable as $$
  select replace(replace(replace(replace(replace(coalesce(x, ''), '\', '\\'), ';', '\;'), ',', '\,'), chr(13), ''), chr(10), '\n')
$$;

-- 4. El calendario: tareas con fecha y hábitos con hora de quien tenga el enlace
create or replace function public.jl_ics(t text) returns "text/calendar"
language plpgsql stable security definer set search_path = public as $$
declare
  uid   uuid;
  r     record;
  st    timestamp;
  dur   int;
  days  int[];
  d     date;
  rule  text;
  g     record;
  n     int;
  wd    text[] := array['SU','MO','TU','WE','TH','FR','SA'];
  stamp text := to_char(now() at time zone 'utc', 'YYYYMMDD"T"HH24MISS"Z"');
  l     text[] := array['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Astren//ES','CALSCALE:GREGORIAN','METHOD:PUBLISH',
                        'X-WR-CALNAME:Astren','REFRESH-INTERVAL;VALUE=DURATION:PT1H','X-PUBLISHED-TTL:PT1H'];
begin
  select user_id into uid from calendar_feeds where token = t;
  if uid is null or t is null or length(t) < 20 then
    raise exception 'Enlace de calendario no válido';
  end if;

  -- Tareas con fecha (desde hace 60 días)
  for r in
    select id, data from entries
    where user_id = uid and col = 'tasks' and not deleted
      and coalesce(data->>'date', '') ~ '^\d{4}-\d{2}-\d{2}$'
      and (data->>'date')::date >= current_date - 60
  loop
    l := l || array['BEGIN:VEVENT', 'UID:jl-task-' || r.id || '@juinloks', 'DTSTAMP:' || stamp,
                    'SUMMARY:' || jl_ics_esc(case when coalesce((r.data->>'done')::boolean, false) then '✓ ' else '' end
                                             || coalesce(r.data->>'title', 'Tarea'))];
    if coalesce(r.data->>'time', '') ~ '^\d{1,2}:\d{2}$' then
      st  := (r.data->>'date')::date + (r.data->>'time')::time;
      dur := coalesce(nullif(r.data->>'dur', '')::int, 60);
      l := l || array['DTSTART:' || to_char(st, 'YYYYMMDD"T"HH24MISS'),
                      'DTEND:'   || to_char(st + make_interval(mins => dur), 'YYYYMMDD"T"HH24MISS')];
    else
      l := l || array['DTSTART;VALUE=DATE:' || to_char((r.data->>'date')::date, 'YYYYMMDD'),
                      'DTEND;VALUE=DATE:'   || to_char((r.data->>'date')::date + 1, 'YYYYMMDD')];
    end if;
    l := l || array['DESCRIPTION:Tarea de Astren', 'END:VEVENT'];
  end loop;

  -- Hábitos con hora (se repiten los días elegidos; si la hora o la duración cambian según el día, un evento por cada combinación)
  for r in
    select id, data from entries
    where user_id = uid and col = 'habits' and not deleted
      and (coalesce(data->>'time', '') ~ '^\d{1,2}:\d{2}$' or jsonb_typeof(data->'times') = 'object')
  loop
    select coalesce(array_agg(x::int order by x::int), array[0,1,2,3,4,5,6]) into days
    from jsonb_array_elements_text(
      case when jsonb_typeof(r.data->'days') = 'array' then r.data->'days' else '[]'::jsonb end) x;
    n := 0;
    for g in
      select q.tm, q.du, array_agg(q.x order by q.x) as ds
      from (select x, coalesce(case when jsonb_typeof(r.data->'times') = 'object'
                                    then nullif(r.data->'times'->>(x::text), '') end,
                               r.data->>'time') as tm,
                      coalesce(case when jsonb_typeof(r.data->'durs') = 'object'
                                    then nullif(r.data->'durs'->>(x::text), '')::int end,
                               nullif(r.data->>'dur', '')::int, 30) as du
            from unnest(days) x) q
      where coalesce(q.tm, '') ~ '^\d{1,2}:\d{2}$'
      group by q.tm, q.du
      order by min(q.x)
    loop
      n := n + 1;
      d := coalesce(nullif(left(r.data->>'created', 10), '')::date, current_date);
      for i in 1..7 loop
        exit when extract(dow from d)::int = any(g.ds);
        d := d + 1;
      end loop;
      st   := d + g.tm::time;
      dur  := g.du;
      rule := case when array_length(g.ds, 1) = 7 then 'RRULE:FREQ=DAILY'
                   else 'RRULE:FREQ=WEEKLY;BYDAY=' || (select string_agg(wd[x + 1], ',') from unnest(g.ds) x) end;
      l := l || array['BEGIN:VEVENT', 'UID:jl-habit-' || r.id || case when n > 1 then '-' || n else '' end || '@juinloks',
                      'DTSTAMP:' || stamp,
                      'SUMMARY:' || jl_ics_esc(coalesce(r.data->>'name', 'Hábito')),
                      'DTSTART:' || to_char(st, 'YYYYMMDD"T"HH24MISS'),
                      'DTEND:'   || to_char(st + make_interval(mins => dur), 'YYYYMMDD"T"HH24MISS'),
                      rule, 'DESCRIPTION:Hábito de Astren', 'END:VEVENT'];
    end loop;
  end loop;

  l := l || array['END:VCALENDAR'];
  return array_to_string(l, chr(13) || chr(10)) || chr(13) || chr(10);
end $$;

revoke all on function public.jl_ics(text) from public;
grant execute on function public.jl_ics(text) to anon, authenticated;

-- 5. Datos de hoy para los widgets del iPhone (Scriptable): hábitos y tareas de hoy, sueño, gastos del mes y metas
create or replace function public.jl_widget(t text, d date default current_date) returns json
language plpgsql stable security definer set search_path = public as $$
declare
  uid uuid;
  dw  int := extract(dow from d)::int;
  hs  json;
  ts  json;
  dn  jsonb;
  sl  json;
  mo  json;
  mp  json;
  cf  jsonb;
  hi  json;
  nt  json;
begin
  select user_id into uid from calendar_feeds where token = t;
  if uid is null or t is null or length(t) < 20 then
    raise exception 'Enlace no válido';
  end if;

  select coalesce(data->'done', '{}'::jsonb) into dn from entries
  where user_id = uid and col = 'habitlog' and id = to_char(d, 'YYYY-MM-DD') and not deleted;
  dn := coalesce(dn, '{}'::jsonb);

  select coalesce(json_agg(json_build_object('id', h.id, 'name', h.name, 'time', h.tm, 'dur', h.du, 'done', h.done)
                           order by h.tm nulls last, h.ord, h.name), '[]'::json) into hs
  from (
    select e.id,
           coalesce(e.data->>'name', 'Hábito') as name,
           nullif(coalesce(case when jsonb_typeof(e.data->'times') = 'object' then nullif(e.data->'times'->>(dw::text), '') end,
                           e.data->>'time'), '') as tm,
           coalesce(case when jsonb_typeof(e.data->'durs') = 'object' then nullif(e.data->'durs'->>(dw::text), '')::int end,
                    nullif(e.data->>'dur', '')::int, 30) as du,
           coalesce((dn->>e.id)::boolean, false) as done,
           coalesce(nullif(e.data->>'order', '')::numeric, 1e9) as ord
    from entries e
    where e.user_id = uid and e.col = 'habits' and not e.deleted
      and (jsonb_typeof(e.data->'days') <> 'array' or jsonb_array_length(e.data->'days') = 0
           or exists (select 1 from jsonb_array_elements_text(e.data->'days') x where x::int = dw))
  ) h;

  select coalesce(json_agg(json_build_object('id', k.id, 'title', k.title, 'time', k.tm, 'done', k.done, 'late', k.late)
                           order by k.late desc, k.tm nulls last, k.title), '[]'::json) into ts
  from (
    select e.id, coalesce(e.data->>'title', 'Tarea') as title,
           nullif(e.data->>'time', '') as tm,
           coalesce((e.data->>'done')::boolean, false) as done,
           (e.data->>'date')::date < d as late
    from entries e
    where e.user_id = uid and e.col = 'tasks' and not e.deleted
      and coalesce(e.data->>'date', '') ~ '^\d{4}-\d{2}-\d{2}$'
      and ((e.data->>'date')::date = d
           or ((e.data->>'date')::date < d and (e.data->>'date')::date >= d - 60 and not coalesce((e.data->>'done')::boolean, false)))
  ) k;

  -- sueño de las dos últimas semanas (para el sueño de hoy y la barra «queda de día»)
  select coalesce(json_agg(json_build_object('date', e.id, 'bed', e.data->>'bed', 'wake', e.data->>'wake') order by e.id), '[]'::json) into sl
  from entries e
  where e.user_id = uid and e.col = 'sleep' and not e.deleted
    and e.id ~ '^\d{4}-\d{2}-\d{2}$' and e.id::date between d - 14 and d;

  -- movimientos de dinero del mes
  select coalesce(json_agg(json_build_object('date', e.data->>'date', 'type', e.data->>'type', 'amount', nullif(e.data->>'amount', '')::numeric,
                                             'category', e.data->>'category', 'note', e.data->>'note')
                           order by e.data->>'date' desc, e.updated_at desc), '[]'::json) into mo
  from entries e
  where e.user_id = uid and e.col = 'money' and not e.deleted
    and coalesce(e.data->>'date', '') ~ '^\d{4}-\d{2}-\d{2}$'
    and (e.data->>'date')::date between date_trunc('month', d)::date and d;

  select data into cf from entries where user_id = uid and col = 'config' and id = 'main' and not deleted;

  -- movimientos de los 3 meses anteriores (para saber qué gastos fijos faltan este mes)
  select coalesce(json_agg(json_build_object('id', e.id, 'date', e.data->>'date', 'type', e.data->>'type', 'amount', nullif(e.data->>'amount', '')::numeric,
                                             'category', e.data->>'category', 'note', e.data->>'note')), '[]'::json) into mp
  from entries e
  where e.user_id = uid and e.col = 'money' and not e.deleted
    and coalesce(e.data->>'date', '') ~ '^\d{4}-\d{2}-\d{2}$'
    and (e.data->>'date')::date >= (date_trunc('month', d) - interval '3 months')::date
    and (e.data->>'date')::date < date_trunc('month', d)::date;

  -- historial de hábitos: cuántos tocaban y cuántos se hicieron cada día (últimos 60 días)
  with hb as (
    select e.id, coalesce(nullif(left(e.data->>'created', 10), '')::date, date '2000-01-01') as cr,
           case when jsonb_typeof(e.data->'days') = 'array' and jsonb_array_length(e.data->'days') > 0
                then array(select x::int from jsonb_array_elements_text(e.data->'days') x) else array[0,1,2,3,4,5,6] end as ds
    from entries e where e.user_id = uid and e.col = 'habits' and not e.deleted),
  lg as (
    select e.id::date as dd, coalesce(e.data->'done', '{}'::jsonb) as dn from entries e
    where e.user_id = uid and e.col = 'habitlog' and not e.deleted
      and e.id ~ '^\d{4}-\d{2}-\d{2}$' and e.id::date between d - 59 and d),
  gs as (select gd::date as dd from generate_series(d - 59, d, interval '1 day') gd)
  select json_agg(json_build_object('date', to_char(gs.dd, 'YYYY-MM-DD'),
           'n',    (select count(*) from hb where hb.cr <= gs.dd and extract(dow from gs.dd)::int = any(hb.ds)),
           'done', (select count(*) from hb join lg on lg.dd = gs.dd
                    where hb.cr <= gs.dd and extract(dow from gs.dd)::int = any(hb.ds) and coalesce((lg.dn->>hb.id)::boolean, false)))
         order by gs.dd) into hi
  from gs;

  -- nota fijada (la más reciente); si no hay ninguna, la última nota editada
  select json_build_object('id', e.id, 'title', e.data->>'title', 'html', left(coalesce(e.data->>'html', ''), 6000),
                           'pinned', coalesce((e.data->>'pinned')::boolean, false), 'updated', e.data->>'updated') into nt
  from entries e
  where e.user_id = uid and e.col = 'notes' and not e.deleted
  order by coalesce((e.data->>'pinned')::boolean, false) desc, e.data->>'updated' desc nulls last
  limit 1;

  return json_build_object('date', d, 'habits', hs, 'tasks', ts, 'sleep', sl, 'money', mo, 'moneyPrev', mp, 'hist', coalesce(hi, '[]'::json), 'note', nt,
                           'config', json_build_object('budget', cf->'budget', 'currency', cf->'currency', 'sleepGoal', cf->'sleepGoal', 'accent', cf->'accent'));
end $$;

revoke all on function public.jl_widget(text, date) from public;
grant execute on function public.jl_widget(text, date) to anon, authenticated;

-- 6. Acciones desde los widgets: marcar un hábito o una tarea y apuntar un gasto o un ingreso
create or replace function public.jl_widget_do(t text, act text, ref text default null, d date default current_date, payload jsonb default '{}'::jsonb) returns json
language plpgsql volatile security definer set search_path = public as $$
declare
  uid  uuid;
  cur  jsonb;
  dn   jsonb;
  done boolean;
  nid  text;
begin
  select user_id into uid from calendar_feeds where token = t;
  if uid is null or t is null or length(t) < 20 then
    raise exception 'Enlace no válido';
  end if;

  if act = 'hab' then
    if not exists (select 1 from entries where user_id = uid and col = 'habits' and id = ref and not deleted) then
      raise exception 'Ese hábito ya no existe';
    end if;
    select data into cur from entries where user_id = uid and col = 'habitlog' and id = to_char(d, 'YYYY-MM-DD');
    cur  := coalesce(cur, '{}'::jsonb);
    dn   := coalesce(cur->'done', '{}'::jsonb);
    done := not coalesce((dn->>ref)::boolean, false);
    if done then dn := dn || jsonb_build_object(ref, true); else dn := dn - ref; end if;
    insert into entries (user_id, col, id, data, deleted)
    values (uid, 'habitlog', to_char(d, 'YYYY-MM-DD'), cur || jsonb_build_object('done', dn), false)
    on conflict (user_id, col, id) do update set data = excluded.data, deleted = false;
    return json_build_object('ok', true, 'done', done);

  elsif act = 'task' then
    select data into cur from entries where user_id = uid and col = 'tasks' and id = ref and not deleted;
    if cur is null then raise exception 'Esa tarea ya no existe'; end if;
    done := not coalesce((cur->>'done')::boolean, false);
    update entries set data = cur || jsonb_build_object('done', done, 'doneAt', case when done then to_char(d, 'YYYY-MM-DD') else null end)
    where user_id = uid and col = 'tasks' and id = ref;
    return json_build_object('ok', true, 'done', done);

  elsif act = 'money' then
    if coalesce(payload->>'type', '') not in ('gasto', 'ingreso') or coalesce((payload->>'amount')::numeric, 0) <= 0 then
      raise exception 'Movimiento no válido';
    end if;
    nid := 'w' || substr(md5(random()::text || clock_timestamp()::text), 1, 12);
    insert into entries (user_id, col, id, data, deleted)
    values (uid, 'money', nid, jsonb_build_object(
      'date', coalesce(payload->>'date', to_char(d, 'YYYY-MM-DD')), 'type', payload->>'type',
      'amount', round((payload->>'amount')::numeric, 2), 'category', coalesce(nullif(payload->>'category', ''), 'Otros'),
      'note', left(coalesce(payload->>'note', ''), 80), 'created', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS"Z"')), false);
    return json_build_object('ok', true, 'id', nid);
  end if;

  raise exception 'Acción desconocida';
end $$;

revoke all on function public.jl_widget_do(text, text, text, date, jsonb) from public;
grant execute on function public.jl_widget_do(text, text, text, date, jsonb) to anon, authenticated;

-- 7. Apple Watch (app Atajos): resumen de hoy, hábitos pendientes, marcar un hábito por su nombre y apuntar un gasto
create or replace function public.jl_fmt_eur(x numeric, cur text default '€') returns text
language sql immutable as $$
  select case when coalesce(cur, '€') in ('$', '£') then coalesce(cur, '€') else '' end
      || replace(replace(replace(to_char(round(abs(coalesce(x, 0)), 2), case when round(abs(coalesce(x, 0)), 2) = trunc(abs(coalesce(x, 0))) then 'FM999,999,990' else 'FM999,999,990.00' end), ',', ' '), '.', ','), ' ', '.')
      || case when coalesce(cur, '€') in ('$', '£') then '' else ' ' || coalesce(cur, '€') end
$$;

create or replace function public.jl_watch_hoy(t text, d date default (now() at time zone 'Europe/Madrid')::date) returns json
language plpgsql stable security definer set search_path = public as $$
declare
  j   jsonb := public.jl_widget(t, d)::jsonb;
  cur text := coalesce(nullif(j->'config'->>'currency', ''), '€');
  hn  int;  hd  int;  tn int;  td int;
  nx  text; bud numeric; out numeric; lft int; txt text; rk int := 0; hx jsonb; i int; arr jsonb;
begin
  select count(*), count(*) filter (where (h->>'done')::boolean) into hn, hd from jsonb_array_elements(j->'habits') h;
  select count(*) filter (where not (x->>'late')::boolean), count(*) filter (where not (x->>'late')::boolean and (x->>'done')::boolean) into tn, td from jsonb_array_elements(j->'tasks') x;
  select coalesce(i.time || ' ', '') || i.name into nx from (
    select h->>'name' as name, h->>'time' as time, 0 as late from jsonb_array_elements(j->'habits') h where not (h->>'done')::boolean
    union all select x->>'title', x->>'time', case when (x->>'late')::boolean then 1 else 0 end from jsonb_array_elements(j->'tasks') x where not (x->>'done')::boolean
  ) i order by i.late desc, (i.time is null), i.time limit 1;
  select coalesce(sum((m->>'amount')::numeric), 0) into out from jsonb_array_elements(j->'money') m where m->>'type' = 'gasto';
  bud := nullif(j->'config'->>'budget', '')::numeric;
  lft := greatest(1, (date_trunc('month', d) + interval '1 month' - interval '1 day')::date - d + 1);
  txt := 'Hábitos ' || case when hn > 0 then hd || '/' || hn else '—' end
      || ' · Tareas ' || case when tn > 0 then td || '/' || tn else '—' end
      || E'\n' || case when nx is null then 'Todo hecho por hoy ✓' else 'Siguiente: ' || nx end
      || E'\n' || 'Gastos del mes: ' || public.jl_fmt_eur(out, cur) || case when bud > 0 then ' de ' || public.jl_fmt_eur(bud, cur) else '' end
      || case when bud > out then E'\n' || 'Puedes gastar ' || public.jl_fmt_eur(floor((bud - out) / lft), cur) || ' al día'
              when bud > 0 then E'\n' || 'Te has pasado ' || public.jl_fmt_eur(out - bud, cur) else '' end;
  -- racha: días seguidos con todos los hábitos hechos (hoy cuenta solo si ya está completo)
  arr := coalesce(j->'hist', '[]'::jsonb);
  i := jsonb_array_length(arr) - 1;
  if i >= 0 and (arr->i->>'n')::int > 0 and (arr->i->>'done')::int < (arr->i->>'n')::int then i := i - 1; end if;
  while i >= 0 loop
    hx := arr->i;
    if (hx->>'n')::int > 0 then exit when (hx->>'done')::int < (hx->>'n')::int; rk := rk + 1; end if;
    i := i - 1;
  end loop;
  return json_build_object('texto', txt,
    'habitos', case when hn > 0 then hd || '/' || hn else '—' end, 'habitos_pct', case when hn > 0 then round(hd::numeric / hn, 2) else 0 end,
    'tareas', case when tn > 0 then td || '/' || tn else '—' end, 'tareas_pct', case when tn > 0 then round(td::numeric / tn, 2) else 0 end,
    'siguiente', coalesce(nx, 'Todo hecho ✓'),
    'gasto', public.jl_fmt_eur(out, cur), 'presupuesto_pct', case when bud > 0 then round(least(out / bud, 1), 2) else 0 end,
    'diario', case when bud > out then public.jl_fmt_eur(floor((bud - out) / lft), cur) || '/día' when bud > 0 then 'Sin margen' else '—' end,
    'racha', rk,
    'hechos', hd, 'pendientes', greatest(hn - hd, 0), 'gasto_num', round(out, 2),
    'diario_num', case when bud > out then floor((bud - out) / lft) else 0 end, 'presupuesto_usado', case when bud > 0 then round(out / bud * 100) else 0 end);
end $$;

create or replace function public.jl_watch_habitos(t text, d date default (now() at time zone 'Europe/Madrid')::date) returns json
language plpgsql stable security definer set search_path = public as $$
declare j jsonb := public.jl_widget(t, d)::jsonb; l json;
begin
  select coalesce(json_agg(h->>'name' order by h->>'time' nulls last, h->>'name'), '[]'::json) into l
  from jsonb_array_elements(j->'habits') h where not (h->>'done')::boolean;
  return json_build_object('lista', l, 'texto', case when json_array_length(l) = 0 then 'Ya has hecho todos tus hábitos de hoy ✓' when json_array_length(l) = 1 then '1 pendiente' else json_array_length(l) || ' pendientes' end);
end $$;

create or replace function public.jl_watch_marcar(t text, nombre text, d date default (now() at time zone 'Europe/Madrid')::date) returns json
language plpgsql volatile security definer set search_path = public as $$
declare uid uuid; hid text; hn text; r json;
begin
  select user_id into uid from calendar_feeds where token = t;
  if uid is null or t is null or length(t) < 20 then raise exception 'Enlace no válido'; end if;
  select e.id, e.data->>'name' into hid, hn from entries e
  where e.user_id = uid and e.col = 'habits' and not e.deleted and lower(trim(e.data->>'name')) = lower(trim(nombre))
  order by coalesce((select (l.data->'done'->>e.id)::boolean from entries l where l.user_id = uid and l.col = 'habitlog' and l.id = to_char(d, 'YYYY-MM-DD')), false)
  limit 1;
  if hid is null then return json_build_object('texto', 'No encuentro el hábito «' || coalesce(nombre, '') || '»'); end if;
  r := public.jl_widget_do(t, 'hab', hid, d);
  return json_build_object('texto', case when (r->>'done')::boolean then '✓ ' || hn || ' hecho' else hn || ' desmarcado' end);
end $$;

create or replace function public.jl_watch_gasto(t text, importe text, categoria text default 'Otros', nota text default '', tipo text default 'gasto',
                                                 d date default (now() at time zone 'Europe/Madrid')::date) returns json
language plpgsql volatile security definer set search_path = public as $$
declare amt numeric; cur text; cf jsonb; uid uuid;
begin
  select user_id into uid from calendar_feeds where token = t;
  if uid is null then raise exception 'Enlace no válido'; end if;
  amt := nullif(regexp_replace(replace(coalesce(importe, ''), ',', '.'), '[^0-9.]', '', 'g'), '')::numeric;
  if amt is null or amt <= 0 then return json_build_object('texto', 'Cantidad no válida'); end if;
  perform public.jl_widget_do(t, 'money', null, d, jsonb_build_object('type', case when tipo = 'ingreso' then 'ingreso' else 'gasto' end,
          'amount', amt, 'category', coalesce(nullif(categoria, ''), 'Otros'), 'note', coalesce(nota, ''), 'date', to_char(d, 'YYYY-MM-DD')));
  select data into cf from entries where user_id = uid and col = 'config' and id = 'main';
  cur := coalesce(nullif(cf->>'currency', ''), '€');
  return json_build_object('texto', '✓ ' || case when tipo = 'ingreso' then 'Ingreso' else 'Gasto' end || ' de ' || public.jl_fmt_eur(amt, cur) || ' en ' || coalesce(nullif(categoria, ''), 'Otros'));
end $$;

revoke all on function public.jl_watch_hoy(text, date) from public;
revoke all on function public.jl_watch_habitos(text, date) from public;
revoke all on function public.jl_watch_marcar(text, text, date) from public;
revoke all on function public.jl_watch_gasto(text, text, text, text, text, date) from public;
grant execute on function public.jl_watch_hoy(text, date) to anon, authenticated;
grant execute on function public.jl_watch_habitos(text, date) to anon, authenticated;
grant execute on function public.jl_watch_marcar(text, text, date) to anon, authenticated;
grant execute on function public.jl_watch_gasto(text, text, text, text, text, date) to anon, authenticated;
