-- El packaging no limita lo que se puede vender (aplicada el 08/12/2026)
alter table insumos add column es_packaging boolean not null default false;

update insumos set es_packaging = true
where nombre in ('Bolsa madera','Calcomanía','Papel seda','Papel viruta','Caja decorativo');

drop view productos_info;
drop view stock_insumos;

create view stock_insumos with (security_invoker = true) as
select i.*, coalesce(sum(m.cantidad),0)::numeric(12,2) as stock
from insumos i left join movimientos m on m.insumo_id = i.id
group by i.id;

create view productos_info with (security_invoker = true) as
select p.*,
  coalesce((select sum(r.cantidad * i.costo) from receta r join insumos i on i.id = r.insumo_id
            where r.producto_id = p.id), 0)::numeric(12,2) as costo,
  (select min(floor(greatest(s.stock,0) / r.cantidad))::int
     from receta r join stock_insumos s on s.id = r.insumo_id
    where r.producto_id = p.id and not s.es_packaging) as disponibles
from productos p;
