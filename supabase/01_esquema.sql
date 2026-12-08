-- Esquema de la base de Denu Fragancias (ya aplicado en Supabase; se guarda como referencia)

create table insumos (
  id bigint generated always as identity primary key,
  nombre text not null unique,
  grupo text not null default 'Otros',
  unidad text not null default 'u' check (unidad in ('u','ml')),
  costo numeric(12,4) not null default 0,   -- costo por unidad (o por ml)
  minimo numeric(12,2) not null default 0,  -- avisar cuando el stock llegue a esto
  activo boolean not null default true,
  orden int not null default 0
);

create table productos (
  id bigint generated always as identity primary key,
  nombre text not null unique,
  categoria text not null,
  precio numeric(12,2) not null default 0,
  activo boolean not null default true,
  orden int not null default 0
);

-- Qué insumos lleva cada producto
create table receta (
  id bigint generated always as identity primary key,
  producto_id bigint not null references productos(id) on delete cascade,
  insumo_id bigint not null references insumos(id) on delete restrict,
  cantidad numeric(12,2) not null check (cantidad > 0),
  unique (producto_id, insumo_id)
);

create table ventas (
  id bigint generated always as identity primary key,
  fecha date not null default (now() at time zone 'America/Argentina/Buenos_Aires')::date,
  cliente text,
  canal text check (canal in ('Instagram','WhatsApp','Feria','Otro')),
  pago text check (pago in ('Efectivo','Transferencia')),
  pagado boolean not null default true,
  entregado boolean not null default true,
  notas text,
  historica boolean not null default false,  -- importada del Excel (no descontó stock)
  creado timestamptz not null default now()
);

-- Cada producto vendido, con precio y costo congelados al momento de la venta
create table venta_items (
  id bigint generated always as identity primary key,
  venta_id bigint not null references ventas(id) on delete cascade,
  producto_id bigint not null references productos(id) on delete restrict,
  cantidad int not null check (cantidad > 0),
  precio_unit numeric(12,2) not null,
  costo_unit numeric(12,2) not null
);

create table compras (
  id bigint generated always as identity primary key,
  fecha date not null default (now() at time zone 'America/Argentina/Buenos_Aires')::date,
  descripcion text not null,
  monto numeric(12,2) not null default 0,
  pagado_por text,
  creado timestamptz not null default now()
);

-- Todo cambio de stock: + entra, - sale
create table movimientos (
  id bigint generated always as identity primary key,
  insumo_id bigint not null references insumos(id) on delete cascade,
  cantidad numeric(12,2) not null,
  tipo text not null check (tipo in ('compra','venta','conteo','ajuste')),
  venta_id bigint references ventas(id) on delete cascade,
  compra_id bigint references compras(id) on delete cascade,
  nota text,
  creado timestamptz not null default now()
);
create index on movimientos(insumo_id);
create index on venta_items(venta_id);
create index on ventas(fecha);

create view stock_insumos with (security_invoker = true) as
select i.*, coalesce(sum(m.cantidad),0)::numeric(12,2) as stock
from insumos i left join movimientos m on m.insumo_id = i.id
group by i.id;

create view productos_info with (security_invoker = true) as
select p.*,
  coalesce((select sum(r.cantidad * i.costo) from receta r join insumos i on i.id=r.insumo_id where r.producto_id=p.id),0)::numeric(12,2) as costo,
  (select min(floor(greatest(s.stock,0) / r.cantidad))::int from receta r join stock_insumos s on s.id=r.insumo_id where r.producto_id=p.id) as disponibles
from productos p;

create or replace function registrar_venta(v jsonb) returns bigint
language plpgsql security invoker set search_path = public as $$
declare vid bigint; it jsonb; c numeric; pid bigint; cant int;
begin
  insert into ventas(fecha, cliente, canal, pago, pagado, entregado, notas)
  values (coalesce((v->>'fecha')::date, (now() at time zone 'America/Argentina/Buenos_Aires')::date),
          nullif(trim(v->>'cliente'),''), v->>'canal', v->>'pago',
          coalesce((v->>'pagado')::boolean,true), coalesce((v->>'entregado')::boolean,true),
          nullif(trim(v->>'notas'),''))
  returning id into vid;
  for it in select * from jsonb_array_elements(v->'items') loop
    pid := (it->>'producto_id')::bigint; cant := (it->>'cantidad')::int;
    select coalesce(sum(r.cantidad*i.costo),0) into c from receta r join insumos i on i.id=r.insumo_id where r.producto_id=pid;
    insert into venta_items(venta_id, producto_id, cantidad, precio_unit, costo_unit)
    values (vid, pid, cant, coalesce((it->>'precio_unit')::numeric, (select precio from productos where id=pid)), c);
    insert into movimientos(insumo_id, cantidad, tipo, venta_id)
    select r.insumo_id, -r.cantidad*cant, 'venta', vid from receta r where r.producto_id=pid;
  end loop;
  return vid;
end $$;

create or replace function registrar_compra(c jsonb) returns bigint
language plpgsql security invoker set search_path = public as $$
declare cid bigint; it jsonb; q numeric; t numeric;
begin
  insert into compras(fecha, descripcion, monto, pagado_por)
  values (coalesce((c->>'fecha')::date,(now() at time zone 'America/Argentina/Buenos_Aires')::date),
          c->>'descripcion', coalesce((c->>'monto')::numeric,0), nullif(trim(c->>'pagado_por'),''))
  returning id into cid;
  for it in select * from jsonb_array_elements(coalesce(c->'items','[]'::jsonb)) loop
    q := (it->>'cantidad')::numeric; t := nullif(it->>'total','')::numeric;
    insert into movimientos(insumo_id, cantidad, tipo, compra_id) values ((it->>'insumo_id')::bigint, q, 'compra', cid);
    if t is not null and t > 0 and q > 0 then
      update insumos set costo = t/q where id = (it->>'insumo_id')::bigint;
    end if;
  end loop;
  return cid;
end $$;

create or replace function registrar_conteo(items jsonb) returns void
language plpgsql security invoker set search_path = public as $$
declare it jsonb; actual numeric; nuevo numeric;
begin
  for it in select * from jsonb_array_elements(items) loop
    nuevo := (it->>'stock')::numeric;
    select stock into actual from stock_insumos where id=(it->>'insumo_id')::bigint;
    if nuevo is distinct from actual then
      insert into movimientos(insumo_id, cantidad, tipo, nota) values ((it->>'insumo_id')::bigint, nuevo-coalesce(actual,0), 'conteo', it->>'nota');
    end if;
  end loop;
end $$;

-- Acceso directo sin usuario: todos ven y editan todo
do $$ declare t text; begin
  foreach t in array array['insumos','productos','receta','ventas','venta_items','compras','movimientos'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy "acceso libre" on %I for all to anon, authenticated using (true) with check (true)', t);
  end loop;
end $$;
grant execute on function registrar_venta(jsonb), registrar_compra(jsonb), registrar_conteo(jsonb) to anon, authenticated;
