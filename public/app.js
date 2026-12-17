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

/* ---------- Números en formato argentino ---------- */
// Acepta coma o punto decimal: "12,5" y "12.5" → 12.5; "0,75" → 0.75.
// Punto de miles como se escribe en Argentina: "4.500" → 4500, "1.234,5" → 1234.5.
// Devuelve el número, null si el campo está vacío, o NaN si no es un número válido.
function aNumero(txt, { entero = false } = {}) {
  let t = String(txt ?? '').trim().replace(/[\s$]/g, '');
  if (!t) return null;
  if (/^\d{1,3}(\.\d{3})+,\d+$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');      // 1.234,5
  else if (/^\d+,\d+$/.test(t)) t = t.replace(',', '.');                                    // 12,5
  else if (/^[1-9]\d{0,2}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, '');                    // 4.500 (miles)
  else if (!/^\d+(\.\d+)?$/.test(t)) return NaN;                                           // 12.5 o 12 pasan; el resto no
  const n = Number(t);
  if (!Number.isFinite(n) || (entero && !Number.isInteger(n))) return NaN;
  return n;
}
const fmtIn = (n) => (n == null || n === '' || Number.isNaN(+n) ? '' : Number(n).toLocaleString('es-AR', { maximumFractionDigits: 4 }));
// Valida un campo numérico: lo marca si está mal. Devuelve { ok, n }.
function campoNum(el) {
  const n = aNumero(el.value, { entero: el.dataset.entero === '1' });
  const ok = !Number.isNaN(n);
  el.classList.toggle('invalido', !ok); el.setAttribute('aria-invalid', ok ? 'false' : 'true');
  let msg = el.parentElement.querySelector(':scope > .err-num');
  if (!ok && !msg) { msg = document.createElement('small'); msg.className = 'err-num'; el.after(msg); }
  if (msg) msg.textContent = ok ? '' : (el.dataset.entero === '1' ? 'Tiene que ser un número entero (ej. 12 o 4.500)' : 'Número no válido (ej. 12,5 · 0,75 · 4.500)');
  if (ok && msg) msg.remove();
  return { ok, n };
}
// Valida varios campos; si alguno está mal, avisa y devuelve false
function camposOk(els) {
  const malos = els.filter((el) => !campoNum(el).ok);
  if (malos.length) { malos[0].focus(); toast('Revisá el número marcado en rojo', true); return false; }
  return true;
}
const valNum = (el, porDefecto = null) => { const n = aNumero(el.value, { entero: el.dataset.entero === '1' }); return n == null || Number.isNaN(n) ? porDefecto : n; };
document.addEventListener('input', (e) => { if (e.target.classList?.contains('numin') && e.target.classList.contains('invalido')) campoNum(e.target); });
document.addEventListener('focusout', (e) => {
  const el = e.target; if (!el.classList?.contains('numin')) return;
  const { ok, n } = campoNum(el);
  if (ok && n != null) el.value = fmtIn(n);   // muestra el número como se va a guardar
});

let toastT;
function toast(msg, err = false) {
  const t = $('#toast'); t.textContent = msg; t.className = 'toast' + (err ? ' err' : ''); t.hidden = false;
  clearTimeout(toastT); toastT = setTimeout(() => (t.hidden = true), err ? 5000 : 2500);
}
function fallo(e, que) { console.error(e); toast(`No se pudo ${que}. Revisá la conexión y probá de nuevo.`, true); }

function modal(html, onReady, clase = '') {
  const m = $('#modal'); $('#modalCaja').className = 'caja ' + clase; $('#modalCaja').innerHTML = html; m.hidden = false;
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

/* ---------- Fotos de producto ---------- */
// Las fotos viven en public/fotos/; productos.foto guarda el nombre del archivo.
const fotoUrl = (f) => (f ? 'fotos/' + encodeURIComponent(f) : '');
const fotoHtml = (p, clase = 'foto') => p.foto
  ? `<span class="${clase}"><img src="${fotoUrl(p.foto)}" alt="" loading="lazy" decoding="async" width="640" height="800"></span>`
  : `<span class="${clase} sin-foto" aria-hidden="true"><img src="logo-wordmark.png" alt=""></span>`;
let listaFotos = null;
async function cargarListaFotos() {
  if (listaFotos) return listaFotos;
  try { listaFotos = await (await fetch('fotos/lista.json', { cache: 'no-cache' })).json(); } catch { listaFotos = []; }
  return listaFotos;
}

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
      <button class="prod-add" data-add="${p.id}" aria-label="Agregar ${esc(p.nombre)} al carrito">${fotoHtml(p)}<span class="cat">${esc(p.categoria)}</span><span class="nom">${esc(p.nombre)}</span>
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
      <div class="lin-info">${fotoHtml(p, 'mini-foto')}<div><b>${esc(p.nombre)}</b><br><small class="num">${plata(p.precio)} c/u · ${plata(p.precio * S.cart[id])}</small><br><button class="borrar" data-quitar="${id}">Quitar</button></div></div>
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
  const inactivos = S.ins.filter((i) => !i.activo);
  const tabla = (lista) => `<table class="tabla stack"><thead><tr><th>Insumo</th><th class="r">Stock</th><th class="r">Avisar con</th></tr></thead><tbody>
      ${lista.map((i) => `<tr><td><span class="nom-ins">${esc(i.nombre)}</span>${S.conteo ? '' : ` <button class="link" data-iedit="${i.id}">Editar</button>`}</td>
        <td class="r num">${S.conteo ? `<input class="in numin" type="text" inputmode="decimal" autocomplete="off" data-conteo="${i.id}" ${i.unidad === 'u' ? 'data-entero="1"' : ''} value="${fmtIn(i.stock)}" aria-label="Stock de ${esc(i.nombre)}">` : `<span class="semaf ${nivel(i)}"></span>${cant(i.stock, i.unidad)}`}</td>
        <td class="r num muted">${cant(i.minimo, i.unidad)}</td></tr>`).join('')}</tbody></table>`;
  body.innerHTML = `
    ${S.conteo ? `<div class="tarjeta"><b>Conteo de stock.</b> Escribí lo que hay realmente. Lo que no toques queda igual. <span class="muted">Líquidos en ml.</span></div>`
      : bajos.length ? `<div class="alertas"><b>Hay que reponer (${bajos.length})</b><ul>${bajos.map((i) => `<li>${esc(i.nombre)}: quedan ${cant(i.stock, i.unidad)}</li>`).join('')}</ul></div>` : ''}
    <div class="fila" style="margin-bottom:6px">${S.conteo ? '<button class="btn lite" id="cCancel">Cancelar</button><button class="btn" id="cGuardar">Guardar conteo</button>'
      : '<button class="btn" id="iNuevo">Nuevo insumo</button><button class="btn sec" id="cEmpezar">Hacer conteo</button>'}</div>
    ${grupos.map((g) => `<h3>${esc(g)}</h3>${tabla(prodIns.filter((i) => i.grupo === g))}`).join('')}
    ${pack.length ? `<h2 class="sec-pack">Packaging</h2><p class="muted" style="font-size:14px">No limita lo que se puede vender. Se descuenta al vender (puede quedar en negativo) y suma al costo de cada venta.</p>${tabla(pack)}` : ''}
    ${inactivos.length && !S.conteo ? `<details class="tarjeta desact"><summary class="cab"><b>Insumos desactivados (${inactivos.length})</b><span class="muted">no se muestran en stock ni en recetas nuevas</span></summary>
      ${inactivos.map((i) => `<div class="ri-desact"><span>${esc(i.nombre)} <small class="muted num">· stock ${cant(i.stock, i.unidad)}</small></span><button class="link" data-iedit="${i.id}">Editar / reactivar</button></div>`).join('')}</details>` : ''}`;
}
$('#stockBody').addEventListener('click', async (e) => {
  const t = e.target;
  if (t.id === 'cEmpezar') { S.conteo = true; pintarStock(); }
  else if (t.id === 'cCancel') { S.conteo = false; pintarStock(); }
  else if (t.id === 'cGuardar') {
    if (!camposOk($$('[data-conteo]'))) return;
    const items = $$('[data-conteo]').map((x) => ({ insumo_id: +x.dataset.conteo, stock: valNum(x) }))
      .filter((x) => x.stock != null && x.stock !== insumo(x.insumo_id).stock);
    if (!items.length) { S.conteo = false; return pintarStock(); }
    t.disabled = true;
    const { error } = await sb.rpc('registrar_conteo', { items });
    if (error) { t.disabled = false; return fallo(error, 'guardar el conteo'); }
    S.conteo = false; toast(`Conteo guardado (${items.length} cambios)`); refrescar();
  } else if (t.id === 'iNuevo') editarInsumo();
  else if (t.dataset.iedit) editarInsumo(insumo(+t.dataset.iedit));
  else catalogoClick(e);
});
function editarInsumo(i = null) {
  // Alta (i = null) o edición de un insumo. Nunca se borra: se desactiva para no perder historial.
  const nuevo = !i, grupos = [...new Set(S.ins.map((x) => x.grupo))];
  const usos = nuevo ? [] : S.receta.filter((r) => r.insumo_id === i.id).map((r) => prod(r.producto_id)?.nombre).filter(Boolean);
  modal(`<h2>${nuevo ? 'Nuevo insumo' : 'Editar insumo'}</h2>
    <label class="campo" for="nNom">Nombre</label><input class="in" id="nNom" value="${esc(i?.nombre || '')}" placeholder="Ej. Envase difusor 250ml">
    <label class="campo" for="nGru">Grupo</label><input class="in" id="nGru" list="grupos" value="${esc(i?.grupo || '')}" placeholder="Ej. Envases"><datalist id="grupos">${grupos.map((g) => `<option value="${esc(g)}">`).join('')}</datalist>
    <label class="campo" for="nUni">Se cuenta en</label><select class="in" id="nUni"><option value="u" ${i?.unidad === 'ml' ? '' : 'selected'}>Unidades</option><option value="ml" ${i?.unidad === 'ml' ? 'selected' : ''}>Mililitros (ml)</option></select>
    <div class="fila"><div><label class="campo" for="nCos">Costo por unidad o ml ($)</label><input class="in numin" id="nCos" type="text" inputmode="decimal" autocomplete="off" value="${i ? fmtIn(i.costo) : ''}"></div>
    <div><label class="campo" for="nMin">Avisar cuando queden</label><input class="in numin" id="nMin" type="text" inputmode="decimal" autocomplete="off" value="${fmtIn(i ? i.minimo : 0)}"></div></div>
    ${nuevo ? `<label class="campo" for="nStock">Stock inicial (opcional)</label><input class="in numin" id="nStock" type="text" inputmode="decimal" autocomplete="off" placeholder="Lo que hay hoy; se guarda como conteo">` : `<p class="muted" style="font-size:14px;margin:10px 0 0">Stock actual: <b>${cant(i.stock, i.unidad)}</b>. Para corregirlo usá "Hacer conteo".</p>`}
    <label class="check"><input type="checkbox" id="nPack" ${i?.es_packaging ? 'checked' : ''}> Es packaging (no limita la venta)</label>
    <label class="check"><input type="checkbox" id="nAct" ${!i || i.activo ? 'checked' : ''}> Activo</label>
    ${usos.length ? `<p class="muted" style="font-size:14px">Lo usan: ${usos.map(esc).join(', ')}. Si lo desactivás, esas recetas lo siguen usando hasta que lo cambies.</p>` : ''}
    <div class="fila"><button class="btn lite" data-cerrar>Cancelar</button><button class="btn" id="nOk">${nuevo ? 'Crear insumo' : 'Guardar'}</button></div>`, (c, cerrar) => {
    $('#nOk', c).onclick = async () => {
      const nombre = $('#nNom', c).value.trim(); if (!nombre) return toast('Poné un nombre', true);
      if ($('#nStock', c)) $('#nStock', c).dataset.entero = $('#nUni', c).value === 'u' ? '1' : '';
      if (!camposOk($$('.numin', c))) return;
      const datos = { nombre, grupo: $('#nGru', c).value.trim() || 'Otros', unidad: $('#nUni', c).value, costo: valNum($('#nCos', c), 0),
        minimo: valNum($('#nMin', c), 0), es_packaging: $('#nPack', c).checked, activo: $('#nAct', c).checked };
      $('#nOk', c).disabled = true;
      if (nuevo) {
        const { data, error } = await sb.from('insumos').insert({ ...datos, orden: 1000 }).select().single();
        if (error) { $('#nOk', c).disabled = false; return fallo(error, 'crear el insumo (¿ya existe ese nombre?)'); }
        const st = valNum($('#nStock', c));
        if (st > 0) { const r = await sb.rpc('registrar_conteo', { items: [{ insumo_id: data.id, stock: st, nota: 'Stock inicial' }] }); if (r.error) fallo(r.error, 'guardar el stock inicial'); }
      } else {
        const { error } = await sb.from('insumos').update(datos).eq('id', i.id);
        if (error) { $('#nOk', c).disabled = false; return fallo(error, 'guardar el insumo (¿ya existe ese nombre?)'); }
      }
      cerrar(); toast(nuevo ? 'Insumo creado' : 'Insumo guardado'); await cargarCatalogo(); pintarStock();
    };
  });
}

/* Catálogo: precios, recetas y costos de insumos */
function pintarCatalogo(body) {
  const cats = [...new Set(S.prods.map((p) => p.categoria))];
  body.innerHTML = `
    <p class="muted">El costo de cada producto sale de su receta: cuánto lleva de cada insumo × lo que cuesta ese insumo. Si cambia el precio de un insumo, se actualizan solos los costos (las ventas ya hechas guardan el costo de ese momento).</p>
    <div class="fila" style="margin-bottom:10px"><button class="btn" id="pNuevo">Nuevo producto</button></div>
    ${cats.map((c) => `<h3>${esc(c)}</h3>${S.prods.filter((p) => p.categoria === c).map((p) => {
      const m = p.precio ? (p.precio - p.costo) / p.precio : 0;
      const rec = S.receta.filter((r) => r.producto_id === p.id);
      return `<details class="tarjeta" data-p="${p.id}"><summary class="cab"><b>${esc(p.nombre)}${p.activo ? '' : ' <span class="muted">(no se vende)</span>'}</b>
        <span class="precios"><span class="num muted">costo ${plata(p.costo)}</span><span class="num">${plata(p.precio)}</span><span class="margen ${m >= 0.4 ? 'bien' : 'mal'}">margen ${Math.round(m * 100)}%</span></span></summary>
        <div class="receta"><b style="font-size:14px">Receta:</b>
        ${rec.map((r) => { const i = insumo(r.insumo_id); return `<div class="ri-ver"><span>${esc(i?.nombre || '¿?')}${i && !i.activo ? ' <small class="muted">(desactivado)</small>' : ''}</span><span class="num muted">${cant(r.cantidad, i?.unidad)} · ${plata(r.cantidad * (i?.costo || 0))}</span></div>`; }).join('') || '<p class="muted">Sin receta: no descuenta stock ni tiene costo.</p>'}</div>
        <div class="fila" style="margin-top:12px"><button class="btn sec" data-pdup="${p.id}">Duplicar producto</button><button class="btn" data-pedit="${p.id}">Editar</button></div>
      </details>`; }).join('')}`).join('')}
    <h2>Costo de los insumos</h2>
    <p class="muted">El costo se actualiza solo cuando cargás una compra con importe; lo podés corregir acá. Para cambiar nombre, grupo, unidad o desactivar un insumo, usá "Editar" en Stock › Insumos.</p>
    <table class="tabla stack"><thead><tr><th>Insumo</th><th class="r">Costo ($ por u o ml)</th><th class="r">Avisar con</th><th class="r">Packaging</th></tr></thead><tbody>
    ${S.ins.filter((i) => i.activo).map((i) => `<tr><td>${esc(i.nombre)}</td><td class="r"><input class="in numin" type="text" inputmode="decimal" autocomplete="off" data-icosto="${i.id}" value="${fmtIn(i.costo)}"></td>
      <td class="r"><input class="in numin" type="text" inputmode="decimal" autocomplete="off" data-imin="${i.id}" value="${fmtIn(i.minimo)}"></td>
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
  if (t.id === 'pNuevo') return editarProducto();
  if (t.dataset.pedit) return editarProducto(prod(+t.dataset.pedit));
  if (t.dataset.pdup) return editarProducto(prod(+t.dataset.pdup), true);
}
$('#stockBody').addEventListener('change', (e) => {
  const t = e.target;
  let val = null;
  if (t.classList.contains('numin')) { const r = campoNum(t); if (!r.ok || r.n == null) return; val = r.n; }
  if (t.dataset.icosto && val >= 0) guardarYRefrescar(sb.from('insumos').update({ costo: val }).eq('id', +t.dataset.icosto), 'cambiar el costo');
  else if (t.dataset.ipack) guardarYRefrescar(sb.from('insumos').update({ es_packaging: t.checked }).eq('id', +t.dataset.ipack), 'cambiar el insumo');
  else if (t.dataset.imin && val >= 0) guardarYRefrescar(sb.from('insumos').update({ minimo: val }).eq('id', +t.dataset.imin), 'cambiar el mínimo');
});
function editarProducto(p = null, duplicar = false) {
  // Crear (p = null), editar, o duplicar (copia nombre, precio y receta en un producto nuevo)
  const nuevo = !p || duplicar;
  const cats = [...new Set(S.prods.map((x) => x.categoria))];
  let filas = p ? S.receta.filter((r) => r.producto_id === p.id).map((r) => ({ insumo_id: r.insumo_id, cantidad: r.cantidad })) : [];
  const titulo = duplicar ? 'Duplicar producto' : nuevo ? 'Nuevo producto' : 'Editar producto';
  modal(`<h2>${titulo}</h2>
    ${duplicar ? `<p class="muted" style="font-size:14px;margin-top:-4px">Copia de "${esc(p.nombre)}". Cambiá el nombre y ajustá la receta (por ejemplo, el envase y la cantidad de líquido).</p>` : ''}
    <label class="campo" for="pNom">Nombre</label><input class="in" id="pNom" value="${esc(p ? (duplicar ? p.nombre + ' (copia)' : p.nombre) : '')}" placeholder="Ej. Difusor 250ml Cher">
    <div class="fila"><div><label class="campo" for="pCat">Categoría</label><input class="in" id="pCat" list="cats" value="${esc(p?.categoria || '')}" placeholder="Ej. Difusores 250ml"><datalist id="cats">${cats.map((c) => `<option value="${esc(c)}">`).join('')}</datalist></div>
    <div><label class="campo" for="pPre">Precio de venta ($)</label><input class="in numin" id="pPre" type="text" inputmode="decimal" autocomplete="off" value="${p ? fmtIn(p.precio) : ''}"></div></div>
    <div class="foto-campo"><span id="pFotoVer"></span><div><label class="campo" for="pFoto">Foto</label><select class="in" id="pFoto"><option value="">Sin foto</option>${p?.foto ? `<option value="${esc(p.foto)}" selected>${esc(p.foto)}</option>` : ''}</select></div></div>
    <label class="check"><input type="checkbox" id="pAct" ${!p || p.activo ? 'checked' : ''}> Se vende (aparece en Vender)</label>
    <h3>Receta</h3>
    <div id="pRec"></div>
    <button class="btn lite" id="pRecMas" style="margin-top:8px">+ Agregar insumo</button>
    <p class="muted" style="font-size:13.5px">¿Falta un insumo? Crealo en Stock › Insumos › Nuevo insumo y volvé.</p>
    <div class="costo-est" id="pCosto"></div>
    <div class="fila"><button class="btn lite" data-cerrar>Cancelar</button><button class="btn" id="pOk">${nuevo ? 'Crear producto' : 'Guardar cambios'}</button></div>`, (c, cerrar) => {
    const opts = (sel) => `<option value="">Elegí un insumo…</option>` + [...new Set(S.ins.map((i) => i.grupo))].map((g) => {
      const lista = S.ins.filter((i) => i.grupo === g && (i.activo || i.id === +sel));
      return lista.length ? `<optgroup label="${esc(g)}">${lista.map((i) => `<option value="${i.id}" ${+sel === i.id ? 'selected' : ''}>${esc(i.nombre)}${i.activo ? '' : ' (desactivado)'}</option>`).join('')}</optgroup>` : '';
    }).join('');
    const costo = () => {
      const tot = filas.reduce((a, f) => a + (aNumero(f.cantidad) || 0) * (insumo(+f.insumo_id)?.costo || 0), 0), pre = valNum($('#pPre', c), 0);
      $('#pCosto', c).innerHTML = `Costo según la receta: <b class="num">${plata(tot)}</b>${pre ? ` · ganancia <b class="num">${plata(pre - tot)}</b> (${Math.round(((pre - tot) / pre) * 100)}%)` : ''}`;
    };
    const pintar = () => {
      $('#pRec', c).innerHTML = filas.length ? filas.map((f, k) => { const i = insumo(+f.insumo_id); return `<div class="rf" data-k="${k}">
        <select class="in" data-rf="insumo_id" aria-label="Insumo">${opts(f.insumo_id)}</select>
        <div class="rf-cant"><input class="in numin" type="text" inputmode="decimal" autocomplete="off" data-rf="cantidad" value="${esc(typeof f.cantidad === 'number' ? fmtIn(f.cantidad) : f.cantidad)}" aria-label="Cantidad"><span class="muted">${i?.unidad === 'ml' ? 'ml' : 'u'}</span></div>
        <button class="mini" data-rfdel="${k}" aria-label="Quitar insumo">✕</button></div>`; }).join('')
        : '<p class="muted">Sin insumos todavía. Sin receta, el producto no descuenta stock ni tiene costo.</p>';
      costo();
    };
    pintar();
    const verFoto = () => { $('#pFotoVer', c).innerHTML = fotoHtml({ foto: $('#pFoto', c).value }, 'mini-foto grande'); };
    verFoto(); $('#pFoto', c).onchange = verFoto;
    cargarListaFotos().then((fs) => {
      const sel = $('#pFoto', c); if (!sel) return; const actual = sel.value;
      sel.innerHTML = '<option value="">Sin foto</option>' + [...new Set([...fs, ...(actual ? [actual] : [])])].sort()
        .map((f) => `<option value="${esc(f)}" ${f === actual ? 'selected' : ''}>${esc(f.replace(/\.[a-z]+$/i, '').replace(/-/g, ' '))}</option>`).join('');
    });
    $('#pRecMas', c).onclick = () => { filas.push({ insumo_id: '', cantidad: 1 }); pintar(); $$('#pRec select', c).at(-1)?.focus(); };
    c.oninput = (e) => {
      const row = e.target.closest('[data-k]');
      if (row && e.target.dataset.rf) { filas[+row.dataset.k][e.target.dataset.rf] = e.target.value; if (e.target.dataset.rf === 'insumo_id') pintar(); else costo(); }
      if (e.target.id === 'pPre') costo();
    };
    $('#pRec', c).onclick = (e) => { const b = e.target.closest('[data-rfdel]'); if (b) { filas.splice(+b.dataset.rfdel, 1); pintar(); } };
    $('#pOk', c).onclick = async () => {
      const nombre = $('#pNom', c).value.trim(), categoria = $('#pCat', c).value.trim();
      if (!nombre || !categoria) return toast('Completá nombre y categoría', true);
      if (!camposOk($$('.numin', c))) return;
      const q = (f) => (typeof f.cantidad === 'number' ? f.cantidad : aNumero(f.cantidad));
      const rec = filas.filter((f) => f.insumo_id && q(f) > 0).map((f) => ({ insumo_id: +f.insumo_id, cantidad: q(f) }));
      if (new Set(rec.map((f) => f.insumo_id)).size !== rec.length) return toast('Hay un insumo repetido en la receta', true);
      if (filas.some((f) => f.insumo_id && !(q(f) > 0))) return toast('Revisá las cantidades de la receta: tienen que ser mayores que 0', true);
      const datos = { nombre, categoria, precio: valNum($('#pPre', c), 0), activo: $('#pAct', c).checked, foto: $('#pFoto', c).value || null };
      const ok = $('#pOk', c); ok.disabled = true;
      let id = p?.id;
      if (nuevo) {
        const { data, error } = await sb.from('productos').insert({ ...datos, orden: (p?.orden ?? 1000) + (duplicar ? 0.5 : 0) | 0 }).select().single();
        if (error) { ok.disabled = false; return fallo(error, 'crear el producto (¿ya existe ese nombre?)'); }
        id = data.id;
      } else {
        const { error } = await sb.from('productos').update(datos).eq('id', id);
        if (error) { ok.disabled = false; return fallo(error, 'guardar el producto (¿ya existe ese nombre?)'); }
        // Quita de la receta los insumos que se sacaron
        const quitar = S.receta.filter((r) => r.producto_id === id && !rec.some((f) => f.insumo_id === r.insumo_id)).map((r) => r.id);
        if (quitar.length) { const r = await sb.from('receta').delete().in('id', quitar); if (r.error) { ok.disabled = false; return fallo(r.error, 'actualizar la receta'); } }
      }
      if (rec.length) {
        const r = await sb.from('receta').upsert(rec.map((f) => ({ producto_id: id, ...f })), { onConflict: 'producto_id,insumo_id' });
        if (r.error) { ok.disabled = false; return fallo(r.error, 'guardar la receta'); }
      }
      cerrar(); toast(nuevo ? 'Producto creado' : 'Cambios guardados'); await cargarCatalogo(); pintarStock();
      const d = $(`details[data-p="${id}"]`); d?.setAttribute('open', ''); d?.scrollIntoView({ block: 'center' });
    };
  }, 'ancha');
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
      <input class="in numin" type="text" inputmode="decimal" autocomplete="off" placeholder="${insumo(+l.insumo_id)?.unidad === 'ml' ? 'ml' : 'Cantidad'}" ${insumo(+l.insumo_id)?.unidad === 'u' ? 'data-entero="1"' : ''} data-cl="cantidad" value="${esc(l.cantidad)}">
      <input class="in numin" type="text" inputmode="decimal" autocomplete="off" placeholder="Pagaste $" data-cl="total" value="${esc(l.total)}">
      <button class="mini" data-cldel="${k}" aria-label="Quitar línea">✕</button></div>`).join('')}</div>
    <button class="btn lite" id="cMas" style="margin-top:8px">+ Otra línea</button>
    <label class="campo" for="cMon">Monto total ($)</label><input class="in numin" type="text" inputmode="decimal" autocomplete="off" id="cMon" placeholder="Se completa con la suma de las líneas">
    <p class="muted" style="font-size:14px">Si ponés cuánto pagaste en cada línea, se actualiza el costo de ese insumo. El líquido va en ml (4 litros = 4000).</p>
    <button class="btn full" id="cGuardar">Guardar compra</button></div>`;
}
$('#compraForm').addEventListener('input', (e) => {
  const t = e.target, row = t.closest('[data-k]');
  if (row && t.dataset.cl) {
    S.lineasCompra[+row.dataset.k][t.dataset.cl] = t.value;
    if (t.dataset.cl === 'insumo_id') { const cantEl = $('[data-cl="cantidad"]', row); const u = insumo(+t.value)?.unidad; cantEl.placeholder = u === 'ml' ? 'ml' : 'Cantidad'; cantEl.dataset.entero = u === 'u' ? '1' : ''; }
    const suma = S.lineasCompra.reduce((a, l) => a + (aNumero(l.total) || 0), 0);
    if (suma) $('#cMon').placeholder = 'Suma de líneas: ' + plata(suma);
  }
  if (t.id === 'cPor') guardar('pagador', t.value);
});
$('#compraForm').addEventListener('click', async (e) => {
  const t = e.target;
  if (t.id === 'cMas') { S.lineasCompra.push({ insumo_id: '', cantidad: '', total: '' }); pintarFormCompra(); }
  else if (t.dataset.cldel) { S.lineasCompra.splice(+t.dataset.cldel, 1); pintarFormCompra(); }
  else if (t.id === 'cGuardar') {
    if (!camposOk($$('#compraForm .numin'))) return;
    const items = S.lineasCompra.filter((l) => l.insumo_id && aNumero(l.cantidad) > 0).map((l) => ({ insumo_id: +l.insumo_id, cantidad: aNumero(l.cantidad), total: aNumero(l.total) }));
    const suma = items.reduce((a, l) => a + (l.total || 0), 0);
    const monto = valNum($('#cMon'), suma);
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
