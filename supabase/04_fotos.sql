-- Foto de cada producto (archivo en public/fotos/). Aplicada el 17/12/2026.
alter table productos add column foto text;

drop view productos_info;
create view productos_info with (security_invoker = true) as
select p.*,
  coalesce((select sum(r.cantidad * i.costo) from receta r join insumos i on i.id = r.insumo_id
            where r.producto_id = p.id), 0)::numeric(12,2) as costo,
  (select min(floor(greatest(s.stock,0) / r.cantidad))::int
     from receta r join stock_insumos s on s.id = r.insumo_id
    where r.producto_id = p.id and not s.es_packaging) as disponibles
from productos p;
