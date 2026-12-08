# Denu Fragancias: ventas y stock

App web para registrar ventas (Instagram, WhatsApp, feria), separar **costo a reinvertir** y **ganancia**, y llevar el stock de productos e insumos.

- **Vender**: tocás los productos, elegís canal y medio de pago, y guardás. Descuenta del stock los insumos de la receta.
- **Ventas**: historial del mes. Podés marcar pagó/entregado, editar o borrar (al borrar, el stock vuelve).
- **Stock**: cuánto se puede vender de cada producto, stock de insumos con alertas, conteo físico, y precios/recetas/costos.
- **Compras**: cargás lo que comprás; suma al stock y actualiza el costo del insumo.
- **Resumen**: vendido, cobrado, costo a reinvertir y ganancia del mes, por canal, por pago y los más vendidos.

## Cómo está hecha
- Página estática (HTML + JS, sin compilación) en la carpeta `public/`.
- Datos en Supabase (proyecto `denu-fragancias`); la conexión está en `config.js`.
- Esquema de la base en `supabase/` (para referencia).
- Hosting: Cloudflare (Workers con archivos estáticos, ver `wrangler.jsonc`) conectado a este repo. Cada cambio que se sube a `main` se publica solo.

Acceso sin usuario: cualquiera con el link puede ver y cargar datos.
