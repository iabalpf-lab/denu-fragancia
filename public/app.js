import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/+esm';
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

/* ---------- Utilidades ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });
const nf2 = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 2 });
const plata = (n) => '$ ' + nf.format(Math.round(Number(n) || 0));
const cant = (n, u) => nf2.format(Number(n) || 0) + (u === 'ml' ? ' ml' : '');
const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const pad = (n) => String(n).padStart(2, '0');
const hoy = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const mesActual = () => hoy().slice(0, 7);
const mesRango = (ym) => { const [y, m] = ym.split('-').map(Number); const n = m === 12 ? `${y + 1}-01` : `${y}-${pad(m + 1)}`; return [`${ym}-01`, `${n}-01`]; };
const mesMover = (ym, d) => { let [y, m] = ym.split('-').map(Number); m += d; if (m < 1) { m = 12; y--; } if (m > 12) { m = 1; y++; } return `${y}-${pad(m)}`; };
const mesNombre = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('es-AR', { month: 'long', year: 'numeric' }); };
const diaNombre = (f) => { const [y, m, d] = f.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }); };
const guardar = (k, v) => { try { localStorage.setItem('denu.' + k, JSON.stringify(v)); } catch {} };
const leer = (k, d) => { try { const v = localStorage.getItem('denu.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } };

let toastT;
function toast(msg, err = false) {
  const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (err ? ' err' : ''); t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), err ? 5000 : 2500);
}
function fallo(e, que) { console.error(e); toast(`No se pudo ${que}. Revisá la conexión y probá de nuevo.`, true); }

function modal(html, onReady) {
  const m = $('#modal'); $('#modalCaja').innerHTML = html; m.hidden = false;
  const cerrar = () => { m.hidden = true; $('#modalCaja').innerHTML = ''; };
  m.onclick = (e) => { if (e.target === m || e.target.closest('[data-cerrar]')) cerrar(); };
  onReady?.($('#modalCaja'), cerrar);
}
function confirmar(titulo, texto, boton, accion) {
  modal(`<h2>${esc(titulo)}</h2><p>${esc(texto)}</p><div class="fila"><button class="btn lite" data-cerrar>Cancelar</button><button class="btn peligro" id="okConf">${esc(boton)}</button></div>`,
    (c, cerrar) => { $('#okConf', c).onclick = async () => { $('#okConf', c).disabled = true; await accion(); cerrar(); }; });
}

/* ---------- Estado ---------- */
const S = {
  prods: [], ins: [], receta: [],
  tab: leer('tab', 'vender'),
  cart: (() => { const c = leer('carrito', {}); return c && typeof c === 'object' ? Object.fromEntries(Object.entries(c).filter(([, q]) => Number.isInteger(q) && q > 0)) : {}; })(),
  cat: 'Todas', q: '',
  venta: { cliente: '', notas: '', pagado: true, entregado: true, ...leer('borrador', {}), fecha: hoy(), canal: leer('canal', 'Instagram'), pago: leer('pago', 'Efectivo') },
  mes: { ventas: mesActual(), compras: mesActual(), resumen: mesActual() },
  filtroVentas: 'todas', qVenta: '', modoStock: 'productos', conteo: false,
  ventas: [], compras: [], hoyVentas: [],
  lineasCompra: [],
};
const CANALES = ['Instagram', 'WhatsApp', 'Feria', 'Otro'];
const PAGOS = ['Efectivo', 'Transferencia'];
const prod = (id) => S.prods.find((p) => p.id === id);
const insumo = (id) => S.ins.find((i) => i.id === id);

/* ---------- Carga de datos ---------- */
async function cargarCatalogo() {
  const [p, i, r, c] = await Promise.all([
    sb.from('productos_info').select('*').order('orden').order('id'),
    sb.from('stock_insumos').select('*').order('orden').order('id'),
    sb.from('receta').select('*'),
    sb.from('movimientos').select('id').eq('tipo', 'conteo').limit(1),
  ]);
  if (p.error || i.error || r.error || c.error) throw p.error || i.error || r.error || c.error;
  S.hayConteo = c.data.length > 0;  // ¿se hizo alguna vez un conteo de stock?
  S.prods = p.data.map((x) => ({ ...x, precio: +x.precio, costo: +x.costo, disponibles: x.disponibles == null ? null : +x.disponibles }));
  S.ins = i.data.map((x) => ({ ...x, costo: +x.costo, stock: +x.stock, minimo: +x.minimo }));
  S.receta = r.data.map((x) => ({ ...x, cantidad: +x.cantidad }));
}
async function cargarVentas(desde, hasta) {
  const { data, error } = await sb.from('ventas').select('*, venta_items(*)').gte('fecha', desde).lt('fecha', hasta)
    .order('fecha', { ascending: false }).order('creado', { ascending: false });
  if (error) throw error;
  return data.map(totalesVenta);
}
function totalesVenta(v) {
  v.total = 0; v.costo = 0;
  for (const it of v.venta_items) { v.total += it.cantidad * +it.precio_unit; v.costo += it.cantidad * +it.costo_unit; }
  return v;
}

/* ---------- Navegación ---------- */
function irA(tab) {
  S.tab = tab; guardar('tab', tab); document.body.dataset.tab = tab;
  $$('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  $$('.view').forEach((v) => v.classList.toggle('on', v.id === 'v-' + tab));
  refrescar();
}
async function refrescar() {
  try {
    await cargarCatalogo();
    if (S.tab === 'vender') { S.hoyVentas = await cargarVentas(hoy(), sumarDia(hoy())); pintarVender(); }
    if (S.tab === 'ventas') { S.ventas = await cargarVentas(...mesRango(S.mes.ventas)); pintarVentas(); }
    if (S.tab === 'stock') pintarStock();
    if (S.tab === 'compras') { await cargarCompras(); pintarCompras(); }
    if (S.tab === 'resumen') await pintarResumen();
  } catch (e) { fallo(e, 'cargar los datos'); }
  ocultarSplash();
}
function ocultarSplash() { const s = $('#splash'); if (!s || s.classList.contains('fuera')) return; s.classList.add('fuera'); setTimeout(() => s.remove(), 450); }
setTimeout(ocultarSplash, 8000);
const sumarDia = (f) => { const [y, m, d] = f.split('-').map(Number); const x = new Date(y, m - 1, d + 1); return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`; };

function pintarMeses() {
  $$('.mes').forEach((el) => {
    const k = el.dataset.mes;
    el.innerHTML = `<button data-d="-1" aria-label="Mes anterior">‹</button><b>${esc(mesNombre(S.mes[k]))}</b><button data-d="1" aria-label="Mes siguiente">›</button>`;
  });
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('.mes button'); if (!b) return;
  const k = b.closest('.mes').dataset.mes; S.mes[k] = mesMover(S.mes[k], +b.dataset.d); pintarMeses(); refrescar();
});

/* ---------- VENDER (carrito) ---------- */
function guardarCarrito() {
  guardar('carrito', S.cart);
  guardar('borrador', { cliente: S.venta.cliente, notas: S.venta.notas, pagado: S.venta.pagado, entregado: S.venta.entregado });
}
function cambiarCant(id, d) {
  const n = (S.cart[id] || 0) + d;
  if (n <= 0) delete S.cart[id]; else S.cart[id] = n;
  guardarCarrito(); pintarProductos(); pintarCarrito();
}
function disponibles(p) {
  // Fuente: "disponibles" de la vista productos_info (calculado en la base, sin packaging).
  // Si hay cosas en el carrito que comparten insumos con este producto, se descuenta eso.
  const base = p.disponibles;
  if (base == null) return null;
  const rec = S.receta.filter((r) => r.producto_id === p.id && !insumo(r.insumo_id)?.es_packaging);
  const usado = {};
  for (const [id, q] of Object.entries(S.cart)) for (const r of S.receta.filter((x) => x.producto_id === +id)) usado[r.insumo_id] = (usado[r.insumo_id] || 0) + r.cantidad * q;
  if (!rec.some((r) => usado[r.insumo_id])) return base;
  return Math.min(base, ...rec.map((r) => { const i = insumo(r.insumo_id); return Math.floor(Math.max(0, (i?.stock || 0) - (usado[r.insumo_id] || 0)) / r.cantidad); }));
}
function pintarVender() {
  // Saca del carrito guardado productos que ya no existen o no se venden
  let cambio = false;
  for (const id of Object.keys(S.cart)) if (!prod(+id)?.activo) { delete S.cart[id]; cambio = true; }
  if (cambio) guardarCarrito();
  const hv = S.hoyVentas, tot = (f) => hv.filter(f).reduce((a, v) => a + v.total, 0);
  $('#hoy').innerHTML = `
    <div><small>Vendido hoy</small><b class="num">${plata(tot(() => true))}</b></div>
    <div><small>Efectivo</small><b class="num">${plata(tot((v) => v.pago === 'Efectivo' && v.pagado))}</b></div>
    <div><small>Transferencia</small><b class="num">${plata(tot((v) => v.pago === 'Transferencia' && v.pagado))}</b></div>
    <div><small>Ventas de hoy</small><b class="num">${hv.length}</b></div>`;
  const cats = ['Todas', ...new Set(S.prods.filter((p) => p.activo).map((p) => p.categoria))];
  $('#cats').innerHTML = cats.map((c) => `<button data-cat="${esc(c)}" class="${c === S.cat ? 'on' : ''}">${esc(c)}</button>`).join('');
  // El cartel solo aparece si nunca se registró un conteo de stock
  $('#avisoConteo').hidden = S.hayConteo !== false;
  pintarProductos(); pintarCarrito();
}
function pintarProductos() {
  const q = norm(S.q);
  const lista = S.prods.filter((p) => p.activo && (S.cat === 'Todas' || p.categoria === S.cat) && (!q || norm(p.nombre + ' ' + p.categoria).includes(q)));
  $('#prods').innerHTML = lista.length ? lista.map((p) => {
    const d = disponibles(p), n = S.cart[p.id] || 0;
    const disp = d == null ? '' : `<span class="disp ${d === 0 ? 'cero' : d <= 2 ? 'poco' : ''}">${d === 0 ? 'Sin stock' : 'Quedan ' + d}</span>`;
    return `<div class="prod${n ? ' en' : ''}">
      <button class="prod-add" data-add="${p.id}" aria-label="Agregar ${esc(p.nombre)} al carrito"><span class="cat">${esc(p.categoria)}</span><span class="nom">${esc(p.nombre)}</span>
      <span class="pie"><span class="pre num">${plata(p.precio)}</span>${disp}</span></button>
      ${n ? `<div class="paso"><button class="mini" data-menos="${p.id}" aria-label="Quitar uno">−</button><b class="num" aria-label="${n} en el carrito">${n}</b><button class="mini" data-mas="${p.id}" aria-label="Agregar uno">+</button></div>` : ''}
    </div>`;
  }).join('') : '<p class="vacio">No hay productos con ese nombre.</p>';
}
function totalesCarrito() {
  const ids = Object.keys(S.cart).map(Number).filter((id) => prod(id));
  return {
    ids,
    n: ids.reduce((a, id) => a + S.cart[id], 0),
    total: ids.reduce((a, id) => a + prod(id).precio * S.cart[id], 0),
    costo: ids.reduce((a, id) => a + prod(id).costo * S.cart[id], 0),
  };
}
function pintarCarrito() {
  const v = S.venta, { ids, n, total, costo } = totalesCarrito();
  // Barra fija de abajo
  const bar = $('#barraVenta');
  bar.hidden = !n;
  document.body.classList.toggle('con-carrito', !!n);
  bar.innerHTML = `<span class="bv-info"><b>${n} ${n === 1 ? 'ítem' : 'ítems'}</b><span class="num">${plata(total)}</span></span><button class="btn" data-abrir-hoja>Ver carrito · Cobrar</button>`;
  // Panel del carrito
  const sinStock = ids.filter((id) => faltante(id));
  $('#hojaTit').textContent = n ? `Carrito (${n})` : 'Carrito';
  $('#carrito').innerHTML = ids.length ? `
    <div class="lineas">${ids.map((id) => { const p = prod(id); return `<div class="linea">
      <div><b>${esc(p.nombre)}</b><br><small class="num">${plata(p.precio)} c/u · ${plata(p.precio * S.cart[id])}</small><br><button class="borrar" data-quitar="${id}">Quitar</button></div>
      <div class="ctr"><button class="mini" data-menos="${id}" aria-label="Quitar uno">−</button><span class="num">${S.cart[id]}</span><button class="mini" data-mas="${id}" aria-label="Agregar uno">+</button></div></div>`; }).join('')}</div>
    <div class="desglose"><span>Costo (reinvertir) <b class="num">${plata(costo)}</b></span><span>Ganancia <b class="num">${plata(total - costo)}</b></span></div>
    ${sinStock.length ? `<div class="aviso">Según el stock cargado no alcanza para: ${sinStock.map((id) => esc(prod(id).nombre)).join(', ')}. Se guarda igual; revisá el conteo.</div>` : ''}
    <label class="campo">Canal</label><div class="seg" data-seg="canal">${CANALES.map((c) => `<button class="${v.canal === c ? 'on' : ''}" data-v="${c}">${c}</button>`).join('')}</div>
    <label class="campo">Medio de pago</label><div class="seg" data-seg="pago">${PAGOS.map((c) => `<button class="${v.pago === c ? 'on' : ''}" data-v="${c}">${c}</button>`).join('')}</div>
    <label class="campo" for="vCli">Cliente (opcional)</label><input class="in" id="vCli" value="${esc(v.cliente)}" autocomplete="off" placeholder="Nombre">
    <label class="campo" for="vNot">Notas (opcional)</label><textarea class="in" id="vNot" rows="2" placeholder="Ej. lo retira el sábado">${esc(v.notas)}</textarea>
    <div class="fila"><label class="check"><input type="checkbox" id="vPag" ${v.pagado ? 'checked' : ''}> Ya pagó</label><label class="check"><input type="checkbox" id="vEnt" ${v.entregado ? 'checked' : ''}> Ya se entregó</label></div>
    <label class="campo" for="vFec">Fecha</label><input class="in" type="date" id="vFec" value="${esc(v.fecha)}">
    <button class="borrar vaciar" id="vVaciar">Vaciar carrito</button>`
    : '<p class="vacio">El carrito está vacío. Tocá los productos para sumarlos.</p>';
  $('#carritoPie').innerHTML = `<div class="total"><span>Total</span><b class="num">${plata(total)}</b></div>
    <button class="btn full" id="vGuardar" ${ids.length ? '' : 'disabled'}>Confirmar venta</button>`;
}
function faltante(id) {
  // true si con lo cargado en el carrito se pasa del stock de algún insumo
  const usado = {};
  for (const [pid, q] of Object.entries(S.cart)) for (const r of S.receta.filter((x) => x.producto_id === +pid)) usado[r.insumo_id] = (usado[r.insumo_id] || 0) + r.cantidad * q;
  return S.receta.filter((r) => r.producto_id === id && !insumo(r.insumo_id)?.es_packaging).some((r) => usado[r.insumo_id] > (insumo(r.insumo_id)?.stock || 0));
}
function abrirHoja() {
  const h = $('#hoja'); h.hidden = false; document.body.classList.add('hoja-on');
  requestAnimationFrame(() => h.classList.add('abierta'));
  setTimeout(() => $('.hoja-panel').focus(), 50);
}
function cerrarHoja() {
  const h = $('#hoja'); if (h.hidden) return;
  h.classList.remove('abierta'); document.body.classList.remove('hoja-on');
  setTimeout(() => { if (!h.classList.contains('abierta')) h.hidden = true; }, 260);
}
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') cerrarHoja(); });
$('#barraVenta').addEventListener('click', (e) => { if (e.target.closest('[data-abrir-hoja]')) abrirHoja(); });
$('#avisoConteo').addEventListener('click', (e) => { if (e.target.closest('button')) { S.modoStock = 'insumos'; $$('#stockModo button').forEach((x) => x.classList.toggle('on', x.dataset.m === 'insumos')); irA('stock'); } });
$('#cats').addEventListener('click', (e) => { const b = e.target.closest('[data-cat]'); if (!b) return; S.cat = b.dataset.cat; $$('#cats button').forEach((x) => x.classList.toggle('on', x === b)); pintarProductos(); });
$('#buscarProd').addEventListener('input', (e) => { S.q = e.target.value; pintarProductos(); });
$('#prods').addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.add) cambiarCant(+b.dataset.add, 1);
  else if (b.dataset.mas) cambiarCant(+b.dataset.mas, 1);
  else if (b.dataset.menos) cambiarCant(+b.dataset.menos, -1);
});
$('#hoja').addEventListener('click', async (e) => {
  if (e.target.closest('[data-cerrar-hoja]')) return cerrarHoja();
  const t = e.target.closest('button'); if (!t) return;
  if (t.dataset.mas) return cambiarCant(+t.dataset.mas, 1);
  if (t.dataset.menos) return cambiarCant(+t.dataset.menos, -1);
  if (t.dataset.quitar) return cambiarCant(+t.dataset.quitar, -S.cart[+t.dataset.quitar]);
  if (t.closest('[data-seg]') && t.dataset.v) { const k = t.closest('[data-seg]').dataset.seg; S.venta[k] = t.dataset.v; guardar(k, t.dataset.v); return pintarCarrito(); }
  if (t.id === 'vVaciar') { S.cart = {}; guardarCarrito(); pintarProductos(); return pintarCarrito(); }
  if (t.id === 'vGuardar') return guardarVenta(t);
});
$('#hoja').addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'vCli') S.venta.cliente = t.value;
  if (t.id === 'vNot') S.venta.notas = t.value;
  if (t.id === 'vFec') S.venta.fecha = t.value || hoy();
  if (t.id === 'vPag') S.venta.pagado = t.checked;
  if (t.id === 'vEnt') S.venta.entregado = t.checked;
  guardarCarrito();
});
async function guardarVenta(btn) {
  btn.disabled = true; btn.textContent = 'Guardando…';
  const v = S.venta;
  const items = totalesCarrito().ids.map((id) => ({ producto_id: id, cantidad: S.cart[id], precio_unit: prod(id).precio }));
  const { error } = await sb.rpc('registrar_venta', { v: { ...v, items } });
  if (error) { btn.disabled = false; btn.textContent = 'Confirmar venta'; return fallo(error, 'guardar la venta'); }
  S.cart = {}; S.venta = { ...v, cliente: '', notas: '', pagado: true, entregado: true, fecha: hoy() };
  guardarCarrito(); cerrarHoja();
  toast('Venta guardada');
  refrescar();
}

/* ---------- VENTAS ---------- */
function pintarVentas() {
  const q = norm(S.qVenta);
  const lista = S.ventas.filter((v) => (S.filtroVentas === 'todas' || (S.filtroVentas === 'cobrar' ? !v.pagado : !v.entregado)) && (!q || norm(v.cliente).includes(q)));
  if (!lista.length) { $('#listaVentas').innerHTML = '<p class="vacio">No hay ventas para mostrar en este mes.</p>'; return; }
  const porDia = {};
  for (const v of lista) (porDia[v.fecha] ||= []).push(v);
  $('#listaVentas').innerHTML = Object.entries(porDia).map(([f, vs]) => `
    <div class="dia"><span>${esc(diaNombre(f))}</span><span class="num">${plata(vs.reduce((a, v) => a + v.total, 0))}</span></div>
    ${vs.map((v) => `<article class="venta">
      <div><div class="cli">${esc(v.cliente || 'Sin nombre')}</div>
      <div class="its">${v.venta_items.map((it) => `${it.cantidad}× ${esc(prod(it.producto_id)?.nombre || '¿?')}`).join(' · ')}</div></div>
      <div class="tot num">${plata(v.total)}<small>ganancia ${plata(v.total - v.costo)}</small></div>
      <div class="acc">
        ${v.canal ? `<span class="tag">${esc(v.canal)}</span>` : ''}${v.pago ? `<span class="tag">${esc(v.pago)}</span>` : ''}${v.historica ? '<span class="tag">Del Excel</span>' : ''}
        <button class="est ${v.pagado ? 'si' : 'no'}" data-tog="pagado" data-id="${v.id}">${v.pagado ? 'Pagó' : 'Falta cobrar'}</button>
        <button class="est ${v.entregado ? 'si' : 'no'}" data-tog="entregado" data-id="${v.id}">${v.entregado ? 'Entregado' : 'Falta entregar'}</button>
        <span class="links"><button class="borrar" data-edit="${v.id}">Editar</button><button class="borrar" data-del="${v.id}">Borrar</button></span>
      </div></article>`).join('')}`).join('');
}
$('#filtroVentas').addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (!b) return; S.filtroVentas = b.dataset.f; $$('#filtroVentas button').forEach((x) => x.classList.toggle('on', x === b)); pintarVentas(); });
$('#buscarVenta').addEventListener('input', (e) => { S.qVenta = e.target.value; pintarVentas(); });
$('#listaVentas').addEventListener('click', async (e) => {
  const t = e.target.closest('button'); if (!t) return;
  const v = S.ventas.find((x) => x.id === +t.dataset.id || x.id === +t.dataset.del || x.id === +t.dataset.edit);
  if (t.dataset.tog) {
    const k = t.dataset.tog, nuevo = !v[k];
    const { error } = await sb.from('ventas').update({ [k]: nuevo }).eq('id', v.id);
    if (error) return fallo(error, 'actualizar la venta');
    v[k] = nuevo; pintarVentas();
  } else if (t.dataset.del) {
    confirmar('¿Borrar esta venta?', `${v.cliente || 'Sin nombre'} · ${plata(v.total)}. Lo que se descontó del stock vuelve a sumarse.`, 'Borrar', async () => {
      const { error } = await sb.from('ventas').delete().eq('id', v.id);
      if (error) return fallo(error, 'borrar la venta');
      toast('Venta borrada'); refrescar();
    });
  } else if (t.dataset.edit) editarVenta(v);
});
function editarVenta(v) {
  modal(`<h2>Editar venta</h2>
    <label class="campo" for="eCli">Cliente</label><input class="in" id="eCli" value="${esc(v.cliente || '')}">
    <label class="campo" for="eFec">Fecha</label><input class="in" type="date" id="eFec" value="${esc(v.fecha)}">
    <label class="campo" for="eCan">Canal</label><select class="in" id="eCan"><option value="">Sin dato</option>${CANALES.map((c) => `<option ${v.canal === c ? 'selected' : ''}>${c}</option>`).join('')}</select>
    <label class="campo" for="ePag">Pago</label><select class="in" id="ePag"><option value="">Sin dato</option>${PAGOS.map((c) => `<option ${v.pago === c ? 'selected' : ''}>${c}</option>`).join('')}</select>
    <label class="campo" for="eNot">Notas</label><input class="in" id="eNot" value="${esc(v.notas || '')}">
    <p class="muted" style="font-size:14px">Para cambiar los productos, borrá la venta y cargala de nuevo.</p>
    <div class="fila"><button class="btn lite" data-cerrar>Cancelar</button><button class="btn" id="eOk">Guardar</button></div>`, (c, cerrar) => {
    $('#eOk', c).onclick = async () => {
      const upd = { cliente: $('#eCli', c).value.trim() || null, fecha: $('#eFec', c).value || v.fecha, canal: $('#eCan', c).value || null, pago: $('#ePag', c).value || null, notas: $('#eNot', c).value.trim() || null };
      const { error } = await sb.from('ventas').update(upd).eq('id', v.id);
      if (error) return fallo(error, 'guardar los cambios');
      cerrar(); toast('Cambios guardados'); refrescar();
    };
  });
}

/* ---------- STOCK ---------- */
$('#stockModo').addEventListener('click', (e) => { const b = e.target.closest('[data-m]'); if (!b) return; S.modoStock = b.dataset.m; S.conteo = false; $$('#stockModo button').forEach((x) => x.classList.toggle('on', x === b)); pintarStock(); });
new MutationObserver(() => etiquetar($('#stockBody'))).observe($('#stockBody'), { childList: true });
function etiquetar(root) {
  // En el celular las tablas se apilan: cada celda muestra el nombre de su columna
  for (const t of $$('table.stack', root)) {
    const cab = $$('thead th', t).map((th) => th.textContent);
    for (const tr of $$('tbody tr', t)) [...tr.cells].forEach((td, k) => { td.dataset.l = cab[k] || ''; });
  }
}
function nivel(i) { return i.stock <= 0 ? 'cero' : i.stock <= i.minimo ? 'poco' : ''; }
function pintarStock() {
  const body = $('#stockBody');
  if (S.modoStock === 'productos') {
    const cats = [...new Set(S.prods.filter((p) => p.activo).map((p) => p.categoria))];
    body.innerHTML = `<p class="muted">Cuántas unidades podés vender de cada producto con los insumos que hay (líquido, envases, varillas, packaging…).</p>` +
      cats.map((c) => `<h3>${esc(c)}</h3><table class="tabla stack"><thead><tr><th>Producto</th><th class="r">Se pueden vender</th><th class="r">Costo</th><th class="r">Precio</th></tr></thead><tbody>
      ${S.prods.filter((p) => p.activo && p.categoria === c).map((p) => { const d = p.disponibles ?? 0; return `<tr><td>${esc(p.nombre)}</td>
        <td class="r num"><span class="semaf ${d === 0 ? 'cero' : d <= 2 ? 'poco' : ''}"></span>${d}</td><td class="r num">${plata(p.costo)}</td><td class="r num">${plata(p.precio)}</td></tr>`; }).join('')}
      </tbody></table>`).join('');
    return;
  }
  if (S.modoStock === 'catalogo') return pintarCatalogo(body);
  const activos = S.ins.filter((i) => i.activo), prodIns = activos.filter((i) => !i.es_packaging), pack = activos.filter((i) => i.es_packaging);
  const bajos = prodIns.filter((i) => i.stock <= i.minimo);
  const grupos = [...new Set(prodIns.map((i) => i.grupo))];
  const tabla = (lista) => `<table class="tabla stack"><thead><tr><th>Insumo</th><th class="r">Stock</th><th class="r">Avisar con</th></tr></thead><tbody>
      ${lista.map((i) => `<tr><td>${esc(i.nombre)}</td>
        <td class="r num">${S.conteo ? `<input class="in" type="number" inputmode="decimal" min="0" step="any" data-conteo="${i.id}" value="${i.stock}" aria-label="Stock de ${esc(i.nombre)}">` : `<span class="semaf ${nivel(i)}"></span>${cant(i.stock, i.unidad)}`}</td>
        <td class="r num muted">${cant(i.minimo, i.unidad)}</td></tr>`).join('')}</tbody></table>`;
  body.innerHTML = `
    ${S.conteo ? `<div class="tarjeta"><b>Conteo de stock.</b> Escribí lo que hay realmente. Lo que no toques queda igual. <span class="muted">Líquidos en ml.</span></div>`
      : bajos.length ? `<div class="alertas"><b>Hay que reponer (${bajos.length})</b><ul>${bajos.map((i) => `<li>${esc(i.nombre)}: quedan ${cant(i.stock, i.unidad)}</li>`).join('')}</ul></div>` : ''}
    <div class="fila" style="margin-bottom:6px">${S.conteo ? '<button class="btn lite" id="cCancel">Cancelar</button><button class="btn" id="cGuardar">Guardar conteo</button>'
      : '<button class="btn" id="cEmpezar">Hacer conteo</button><button class="btn sec" id="iNuevo">Agregar insumo</button>'}</div>
    ${grupos.map((g) => `<h3>${esc(g)}</h3>${tabla(prodIns.filter((i) => i.grupo === g))}`).join('')}
    ${pack.length ? `<h2 class="sec-pack">Packaging</h2><p class="muted" style="font-size:14px">No limita lo que se puede vender. Se descuenta al vender (puede quedar en negativo) y suma al costo de cada venta.</p>${tabla(pack)}` : ''}`;
}
$('#stockBody').addEventListener('click', async (e) => {
  const t = e.target;
  if (t.id === 'cEmpezar') { S.conteo = true; pintarStock(); }
  else if (t.id === 'cCancel') { S.conteo = false; pintarStock(); }
  else if (t.id === 'cGuardar') {
    const items = $$('[data-conteo]').map((x) => ({ insumo_id: +x.dataset.conteo, stock: x.value === '' ? null : +x.value }))
      .filter((x) => x.stock != null && x.stock !== insumo(x.insumo_id).stock);
    if (!items.length) { S.conteo = false; return pintarStock(); }
    t.disabled = true;
    const { error } = await sb.rpc('registrar_conteo', { items });
    if (error) { t.disabled = false; return fallo(error, 'guardar el conteo'); }
    S.conteo = false; toast(`Conteo guardado (${items.length} cambios)`); refrescar();
  } else if (t.id === 'iNuevo') nuevoInsumo();
  else catalogoClick(e);
});
function nuevoInsumo() {
  const grupos = [...new Set(S.ins.map((i) => i.grupo))];
  modal(`<h2>Nuevo insumo</h2>
    <label class="campo" for="nNom">Nombre</label><input class="in" id="nNom" placeholder="Ej. Líquido Lavanda">
    <label class="campo" for="nGru">Grupo</label><input class="in" id="nGru" list="grupos" placeholder="Ej. Líquidos"><datalist id="grupos">${grupos.map((g) => `<option value="${esc(g)}">`).join('')}</datalist>
    <label class="campo" for="nUni">Se cuenta en</label><select class="in" id="nUni"><option value="u">Unidades</option><option value="ml">Mililitros (ml)</option></select>
    <div class="fila"><div><label class="campo" for="nCos">Costo por unidad o ml ($)</label><input class="in" id="nCos" type="number" inputmode="decimal" step="any" min="0"></div>
    <div><label class="campo" for="nMin">Avisar cuando queden</label><input class="in" id="nMin" type="number" inputmode="decimal" step="any" min="0" value="0"></div></div>
    <label class="check"><input type="checkbox" id="nPack"> Es packaging (no limita la venta)</label>
    <div class="fila"><button class="btn lite" data-cerrar>Cancelar</button><button class="btn" id="nOk">Agregar</button></div>`, (c, cerrar) => {
    $('#nOk', c).onclick = async () => {
      const nombre = $('#nNom', c).value.trim(); if (!nombre) return toast('Poné un nombre', true);
      const { error } = await sb.from('insumos').insert({ nombre, grupo: $('#nGru', c).value.trim() || 'Otros', unidad: $('#nUni', c).value, costo: +$('#nCos', c).value || 0, minimo: +$('#nMin', c).value || 0, es_packaging: $('#nPack', c).checked, orden: 1000 });
      if (error) return fallo(error, 'agregar el insumo (¿ya existe ese nombre?)');
      cerrar(); toast('Insumo agregado'); refrescar();
    };
  });
}

/* Catálogo: precios, recetas y costos de insumos */
function pintarCatalogo(body) {
  const cats = [...new Set(S.prods.map((p) => p.categoria))];
  const opts = S.ins.filter((i) => i.activo).map((i) => `<option value="${i.id}">${esc(i.nombre)}</option>`).join('');
  body.innerHTML = `
    <p class="muted">El costo de cada producto sale de su receta: cuánto lleva de cada insumo × lo que cuesta ese insumo. Si cambia el precio de un insumo, se actualizan solos los costos (las ventas ya hechas guardan el costo de ese momento).</p>
    <div class="fila" style="margin-bottom:10px"><button class="btn" id="pNuevo">Agregar producto</button></div>
    ${cats.map((c) => `<h3>${esc(c)}</h3>${S.prods.filter((p) => p.categoria === c).map((p) => {
      const m = p.precio ? (p.precio - p.costo) / p.precio : 0;
      return `<details class="tarjeta" data-p="${p.id}"><summary class="cab"><b>${esc(p.nombre)}${p.activo ? '' : ' <span class="muted">(oculto)</span>'}</b>
        <span class="precios"><span class="num muted">costo ${plata(p.costo)}</span><span class="num">${plata(p.precio)}</span><span class="margen ${m >= 0.4 ? 'bien' : 'mal'}">margen ${Math.round(m * 100)}%</span></span></summary>
        <div class="fila" style="margin-top:10px"><div><label class="campo">Precio de venta ($)</label><input class="in" type="number" inputmode="decimal" min="0" step="any" data-precio="${p.id}" value="${p.precio}"></div>
        <label class="check" style="flex:0 0 auto"><input type="checkbox" data-activo="${p.id}" ${p.activo ? 'checked' : ''}> Se vende</label></div>
        <div class="receta"><b style="font-size:14px">Lleva:</b>
        ${S.receta.filter((r) => r.producto_id === p.id).map((r) => { const i = insumo(r.insumo_id); return `<div class="ri"><span>${esc(i?.nombre)} <small class="muted num">(${plata(r.cantidad * (i?.costo || 0))})</small></span>
          <input class="in" type="number" inputmode="decimal" min="0" step="any" data-rcant="${r.id}" value="${r.cantidad}" aria-label="Cantidad"><button class="mini" data-rdel="${r.id}" aria-label="Quitar">✕</button></div>`; }).join('') || '<p class="muted">Sin receta: no descuenta stock ni tiene costo.</p>'}
        <div class="ri"><select class="in" data-rnuevo="${p.id}"><option value="">+ Agregar insumo…</option>${opts}</select><input class="in" type="number" inputmode="decimal" min="0" step="any" data-rnc="${p.id}" placeholder="Cant." aria-label="Cantidad"><button class="mini" data-radd="${p.id}" aria-label="Agregar">✓</button></div></div>
      </details>`; }).join('')}`).join('')}
    <h2>Costo de los insumos</h2>
    <p class="muted">El costo se actualiza solo cuando cargás una compra con importe; lo podés corregir acá. Marcá "Packaging" en los insumos que no tienen que limitar lo que se puede vender.</p>
    <table class="tabla stack"><thead><tr><th>Insumo</th><th class="r">Costo ($ por u o ml)</th><th class="r">Avisar con</th><th class="r">Packaging</th></tr></thead><tbody>
    ${S.ins.map((i) => `<tr><td>${esc(i.nombre)}</td><td class="r"><input class="in" type="number" inputmode="decimal" min="0" step="any" data-icosto="${i.id}" value="${i.costo}"></td>
      <td class="r"><input class="in" type="number" inputmode="decimal" min="0" step="any" data-imin="${i.id}" value="${i.minimo}"></td>
      <td class="r"><label class="check" style="justify-content:flex-end"><input type="checkbox" data-ipack="${i.id}" ${i.es_packaging ? 'checked' : ''} aria-label="${esc(i.nombre)} es packaging"></label></td></tr>`).join('')}</tbody></table>`;
}
const abiertos = () => $$('details[data-p][open]').map((d) => d.dataset.p);
async function guardarYRefrescar(promesa, que) {
  const open = abiertos(); const { error } = await promesa;
  if (error) return fallo(error, que);
  await cargarCatalogo(); pintarStock();
  open.forEach((id) => $(`details[data-p="${id}"]`)?.setAttribute('open', ''));
  toast('Guardado');
}
async function catalogoClick(e) {
  const t = e.target.closest('button'); if (!t) return;
  if (t.id === 'pNuevo') return nuevoProducto();
  if (t.dataset.rdel) return guardarYRefrescar(sb.from('receta').delete().eq('id', +t.dataset.rdel), 'quitar el insumo');
  if (t.dataset.radd) {
    const pid = +t.dataset.radd, iid = +$(`[data-rnuevo="${pid}"]`).value, q = +$(`[data-rnc="${pid}"]`).value;
    if (!iid || !(q > 0)) return toast('Elegí el insumo y la cantidad', true);
    return guardarYRefrescar(sb.from('receta').upsert({ producto_id: pid, insumo_id: iid, cantidad: q }, { onConflict: 'producto_id,insumo_id' }), 'agregar el insumo');
  }
}
$('#stockBody').addEventListener('change', (e) => {
  const t = e.target, val = +t.value;
  if (t.dataset.precio && val >= 0) guardarYRefrescar(sb.from('productos').update({ precio: val }).eq('id', +t.dataset.precio), 'cambiar el precio');
  else if (t.dataset.activo) guardarYRefrescar(sb.from('productos').update({ activo: t.checked }).eq('id', +t.dataset.activo), 'cambiar el producto');
  else if (t.dataset.rcant && val > 0) guardarYRefrescar(sb.from('receta').update({ cantidad: val }).eq('id', +t.dataset.rcant), 'cambiar la receta');
  else if (t.dataset.icosto && val >= 0) guardarYRefrescar(sb.from('insumos').update({ costo: val }).eq('id', +t.dataset.icosto), 'cambiar el costo');
  else if (t.dataset.ipack) guardarYRefrescar(sb.from('insumos').update({ es_packaging: t.checked }).eq('id', +t.dataset.ipack), 'cambiar el insumo');
  else if (t.dataset.imin && val >= 0) guardarYRefrescar(sb.from('insumos').update({ minimo: val }).eq('id', +t.dataset.imin), 'cambiar el mínimo');
});
function nuevoProducto() {
  const cats = [...new Set(S.prods.map((p) => p.categoria))];
  modal(`<h2>Nuevo producto</h2>
    <label class="campo" for="pNom">Nombre</label><input class="in" id="pNom" placeholder="Ej. Difusor 125ml Lavanda">
    <label class="campo" for="pCat">Categoría</label><input class="in" id="pCat" list="cats" placeholder="Ej. Difusores 125ml"><datalist id="cats">${cats.map((c) => `<option value="${esc(c)}">`).join('')}</datalist>
    <label class="campo" for="pPre">Precio de venta ($)</label><input class="in" id="pPre" type="number" inputmode="decimal" min="0" step="any">
    <label class="campo" for="pCopia">Copiar la receta de (opcional)</label><select class="in" id="pCopia"><option value="">— Ninguno —</option>${S.prods.map((p) => `<option value="${p.id}">${esc(p.nombre)}</option>`).join('')}</select>
    <p class="muted" style="font-size:14px">Después, en "Precios y recetas", ajustás qué insumos lleva (por ejemplo, cambiar el líquido por el del aroma nuevo).</p>
    <div class="fila"><button class="btn lite" data-cerrar>Cancelar</button><button class="btn" id="pOk">Agregar</button></div>`, (c, cerrar) => {
    $('#pOk', c).onclick = async () => {
      const nombre = $('#pNom', c).value.trim(), categoria = $('#pCat', c).value.trim();
      if (!nombre || !categoria) return toast('Completá nombre y categoría', true);
      const { data, error } = await sb.from('productos').insert({ nombre, categoria, precio: +$('#pPre', c).value || 0, orden: 1000 }).select().single();
      if (error) return fallo(error, 'agregar el producto (¿ya existe ese nombre?)');
      const copia = +$('#pCopia', c).value;
      if (copia) {
        const filas = S.receta.filter((r) => r.producto_id === copia).map((r) => ({ producto_id: data.id, insumo_id: r.insumo_id, cantidad: r.cantidad }));
        if (filas.length) { const r = await sb.from('receta').insert(filas); if (r.error) fallo(r.error, 'copiar la receta'); }
      }
      cerrar(); toast('Producto agregado'); await cargarCatalogo(); pintarStock();
      $(`details[data-p="${data.id}"]`)?.setAttribute('open', '');
      $(`details[data-p="${data.id}"]`)?.scrollIntoView({ block: 'center' });
    };
  });
}

/* ---------- COMPRAS ---------- */
async function cargarCompras() {
  const [d, h] = mesRango(S.mes.compras);
  const { data, error } = await sb.from('compras').select('*, movimientos(insumo_id, cantidad)').gte('fecha', d).lt('fecha', h).order('fecha', { ascending: false }).order('creado', { ascending: false });
  if (error) throw error; S.compras = data;
}
function pintarCompras() {
  if (!$('#compraForm').dataset.listo) pintarFormCompra();
  $('#listaCompras').innerHTML = S.compras.length ? S.compras.map((c) => `<div class="compra"><div><b>${esc(c.descripcion)}</b><br>
      <span class="muted" style="font-size:14px">${esc(diaNombre(c.fecha))}${c.pagado_por ? ' · pagó ' + esc(c.pagado_por) : ''}</span>
      ${c.movimientos.length ? `<br><span class="muted" style="font-size:14px">Sumó al stock: ${c.movimientos.map((m) => `${cant(m.cantidad, insumo(m.insumo_id)?.unidad)} ${esc(insumo(m.insumo_id)?.nombre || '')}`).join(' · ')}</span>` : ''}</div>
      <div style="text-align:right"><b class="num" style="font-size:18px">${plata(c.monto)}</b><br><button class="borrar" data-cdel="${c.id}">Borrar</button></div></div>`).join('')
    : '<p class="vacio">No hay compras cargadas en este mes.</p>';
}
function pintarFormCompra() {
  const f = $('#compraForm'); f.dataset.listo = '1';
  if (!S.lineasCompra.length) S.lineasCompra = [{ insumo_id: '', cantidad: '', total: '' }];
  const opts = (sel) => `<option value="">Insumo…</option>` + [...new Set(S.ins.map((i) => i.grupo))].map((g) => `<optgroup label="${esc(g)}">${S.ins.filter((i) => i.grupo === g && i.activo).map((i) => `<option value="${i.id}" ${+sel === i.id ? 'selected' : ''}>${esc(i.nombre)}</option>`).join('')}</optgroup>`).join('');
  f.innerHTML = `<div class="formcompra"><h2>Cargar compra</h2>
    <div class="fila"><div><label class="campo" for="cFec">Fecha</label><input class="in" type="date" id="cFec" value="${hoy()}"></div>
    <div><label class="campo" for="cPor">Quién pagó</label><input class="in" id="cPor" list="pagadores" value="${esc(leer('pagador', ''))}"><datalist id="pagadores"><option value="Manu"></datalist></div></div>
    <label class="campo" for="cDes">Descripción</label><input class="in" id="cDes" placeholder="Ej. 4 litros de líquido y 32 envases">
    <label class="campo">Qué entra al stock (opcional, para que se sume solo)</label>
    <div id="cLineas">${S.lineasCompra.map((l, k) => `<div class="cl" data-k="${k}"><select class="in" data-cl="insumo_id">${opts(l.insumo_id)}</select>
      <input class="in" type="number" inputmode="decimal" min="0" step="any" placeholder="${insumo(+l.insumo_id)?.unidad === 'ml' ? 'ml' : 'Cantidad'}" data-cl="cantidad" value="${esc(l.cantidad)}">
      <input class="in" type="number" inputmode="decimal" min="0" step="any" placeholder="Pagaste $" data-cl="total" value="${esc(l.total)}">
      <button class="mini" data-cldel="${k}" aria-label="Quitar línea">✕</button></div>`).join('')}</div>
    <button class="btn lite" id="cMas" style="margin-top:8px">+ Otra línea</button>
    <label class="campo" for="cMon">Monto total ($)</label><input class="in" type="number" inputmode="decimal" min="0" step="any" id="cMon" placeholder="Se completa con la suma de las líneas">
    <p class="muted" style="font-size:14px">Si ponés cuánto pagaste en cada línea, se actualiza el costo de ese insumo. El líquido va en ml (4 litros = 4000).</p>
    <button class="btn full" id="cGuardar">Guardar compra</button></div>`;
}
$('#compraForm').addEventListener('input', (e) => {
  const t = e.target, row = t.closest('[data-k]');
  if (row && t.dataset.cl) {
    S.lineasCompra[+row.dataset.k][t.dataset.cl] = t.value;
    if (t.dataset.cl === 'insumo_id') { const cantEl = $('[data-cl="cantidad"]', row); cantEl.placeholder = insumo(+t.value)?.unidad === 'ml' ? 'ml' : 'Cantidad'; }
    const suma = S.lineasCompra.reduce((a, l) => a + (+l.total || 0), 0);
    if (suma) $('#cMon').placeholder = 'Suma de líneas: ' + plata(suma);
  }
  if (t.id === 'cPor') guardar('pagador', t.value);
});
$('#compraForm').addEventListener('click', async (e) => {
  const t = e.target;
  if (t.id === 'cMas') { S.lineasCompra.push({ insumo_id: '', cantidad: '', total: '' }); pintarFormCompra(); }
  else if (t.dataset.cldel) { S.lineasCompra.splice(+t.dataset.cldel, 1); pintarFormCompra(); }
  else if (t.id === 'cGuardar') {
    const items = S.lineasCompra.filter((l) => l.insumo_id && +l.cantidad > 0).map((l) => ({ insumo_id: +l.insumo_id, cantidad: +l.cantidad, total: l.total === '' ? null : +l.total }));
    const suma = items.reduce((a, l) => a + (l.total || 0), 0);
    const monto = $('#cMon').value === '' ? suma : +$('#cMon').value;
    let descripcion = $('#cDes').value.trim();
    if (!descripcion) descripcion = items.map((l) => `${cant(l.cantidad, insumo(l.insumo_id).unidad)} ${insumo(l.insumo_id).nombre}`).join(', ');
    if (!descripcion) return toast('Poné una descripción o al menos un insumo', true);
    t.disabled = true;
    const { error } = await sb.rpc('registrar_compra', { c: { fecha: $('#cFec').value || hoy(), descripcion, monto, pagado_por: $('#cPor').value, items } });
    if (error) { t.disabled = false; return fallo(error, 'guardar la compra'); }
    S.lineasCompra = []; delete $('#compraForm').dataset.listo;
    toast('Compra guardada'); refrescar();
  }
});
$('#listaCompras').addEventListener('click', (e) => {
  const t = e.target.closest('[data-cdel]'); if (!t) return;
  const c = S.compras.find((x) => x.id === +t.dataset.cdel);
  confirmar('¿Borrar esta compra?', `${c.descripcion} · ${plata(c.monto)}. Lo que sumó al stock se descuenta. El costo del insumo no vuelve atrás (corregilo en Precios y recetas si hace falta).`, 'Borrar', async () => {
    const { error } = await sb.from('compras').delete().eq('id', c.id);
    if (error) return fallo(error, 'borrar la compra');
    toast('Compra borrada'); refrescar();
  });
});

/* ---------- RESUMEN ---------- */
async function pintarResumen() {
  const [d, h] = mesRango(S.mes.resumen);
  const [vs, comp, pend] = await Promise.all([
    cargarVentas(d, h),
    sb.from('compras').select('monto').gte('fecha', d).lt('fecha', h),
    sb.from('ventas').select('*, venta_items(*)').eq('pagado', false),
  ]);
  if (comp.error || pend.error) throw comp.error || pend.error;
  const cob = vs.filter((v) => v.pagado);
  const vendido = vs.reduce((a, v) => a + v.total, 0);
  const cobrado = cob.reduce((a, v) => a + v.total, 0);
  const costo = cob.reduce((a, v) => a + v.costo, 0);
  const gan = cobrado - costo;
  const compras = comp.data.reduce((a, c) => a + +c.monto, 0);
  const pendTot = pend.data.map(totalesVenta).reduce((a, v) => a + v.total, 0);
  const sum = (key) => { const o = {}; for (const v of vs) { const k = v[key] || 'Sin dato'; o[k] = (o[k] || 0) + v.total; } return Object.entries(o).sort((a, b) => b[1] - a[1]); };
  const top = {}; for (const v of vs) for (const it of v.venta_items) { const n = prod(it.producto_id)?.nombre || '¿?'; top[n] = (top[n] || 0) + it.cantidad; }
  const topL = Object.entries(top).sort((a, b) => b[1] - a[1]).slice(0, 8);
  const barras = (lista, fmt) => { const max = Math.max(1, ...lista.map((x) => x[1])); return `<div class="barras">${lista.map(([k, n]) => `<div class="b"><span>${esc(k)}</span><span class="t"><span style="width:${(n / max) * 100}%"></span></span><span class="num">${fmt(n)}</span></div>`).join('')}</div>`; };
  $('#resumenBody').innerHTML = vs.length ? `
    <div class="kpis">
      <div class="kpi"><small>Vendido</small><b class="num">${plata(vendido)}</b><p>${vs.length} ventas${vendido - cobrado > 0 ? ` · falta cobrar ${plata(vendido - cobrado)}` : ''}</p></div>
      <div class="kpi"><small>Cobrado</small><b class="num">${plata(cobrado)}</b><p>lo que ya entró</p></div>
      <div class="kpi costo"><small>Costo a reinvertir</small><b class="num">${plata(costo)}</b><p>de lo cobrado</p></div>
      <div class="kpi gan"><small>Ganancia</small><b class="num">${plata(gan)}</b><p>${cobrado ? Math.round((gan / cobrado) * 100) : 0}% de lo cobrado</p></div>
    </div>
    <div class="split" aria-hidden="true"><span class="s-costo" style="width:${cobrado ? (costo / cobrado) * 100 : 0}%"></span><span class="s-gan" style="flex:1"></span></div>
    <div class="leyenda"><span><i class="s-costo"></i>Costo: lo que hay que apartar para volver a comprar</span><span><i class="s-gan"></i>Ganancia</span></div>
    <div class="cols">
      <div><h2>Por canal</h2>${barras(sum('canal'), plata)}<h2>Por medio de pago</h2>${barras(sum('pago'), plata)}</div>
      <div><h2>Más vendidos (unidades)</h2>${barras(topL, (n) => nf.format(n))}</div>
    </div>
    <h2>Plata en juego</h2>
    <div class="kpis">
      <div class="kpi"><small>Compras del mes</small><b class="num">${plata(compras)}</b><p>lo que se gastó en insumos</p></div>
      <div class="kpi"><small>Falta cobrar (todas las fechas)</small><b class="num">${plata(pendTot)}</b><p>${pend.data.length} ventas sin pagar</p></div>
    </div>
    ${vs.some((v) => v.historica) ? '<p class="nota">Las ventas pasadas del Excel no tienen canal ni medio de pago (aparecen como "Sin dato") y su costo se calculó con los costos actuales.</p>' : ''}`
    : '<p class="vacio">No hay ventas en este mes.</p>';
}

/* ---------- Arranque ---------- */
$('#tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) irA(b.dataset.tab); });
document.addEventListener('visibilitychange', () => { if (!document.hidden && !S.conteo) refrescar(); });
const red = () => ($('#offline').hidden = navigator.onLine);
addEventListener('online', () => { red(); refrescar(); }); addEventListener('offline', red); red();
pintarMeses();
irA(S.tab);
