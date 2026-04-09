// ── Estado global ──────────────────────────────────────────────
let perfil = 'empresa';
let currentSection = 'dashboard';
let editingId = null;
let cuentasFiltro = 'cobrar';
let chartBarras = null;
let chartTorta = null;

// ── Datos en localStorage ──────────────────────────────────────
function getData(key) {
  return JSON.parse(localStorage.getItem(`conta_${perfil}_${key}`) || '[]');
}
function setData(key, val) {
  localStorage.setItem(`conta_${perfil}_${key}`, JSON.stringify(val));
}
function genId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

// ── Perfil ─────────────────────────────────────────────────────
function setPerfil(p) {
  perfil = p;
  document.getElementById('btnEmpresa').classList.toggle('active', p === 'empresa');
  document.getElementById('btnPersonal').classList.toggle('active', p === 'personal');
  document.getElementById('perfilBadge').textContent = p === 'empresa' ? '🏢 Empresa' : '👤 Personal';
  refreshAll();
}

// ── Navegación ─────────────────────────────────────────────────
function showSection(name) {
  document.querySelectorAll('.section').forEach(s => s.classList.remove('active'));
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  document.getElementById('sec-' + name).classList.add('active');
  const titles = { dashboard: 'Dashboard', ingresos: 'Ingresos', gastos: 'Gastos', cuentas: 'Cuentas', inventario: 'Inventario' };
  document.getElementById('pageTitle').textContent = titles[name];
  currentSection = name;
  const items = document.querySelectorAll('.nav-item');
  items.forEach(i => { if (i.getAttribute('onclick').includes(name)) i.classList.add('active'); });
  if (name === 'dashboard') renderDashboard();
  if (name === 'ingresos') renderIngresos();
  if (name === 'gastos') renderGastos();
  if (name === 'cuentas') renderCuentas();
  if (name === 'inventario') renderInventario();
  if (window.innerWidth <= 700) document.getElementById('sidebar').classList.remove('open');
}

function toggleSidebar() {
  document.getElementById('sidebar').classList.toggle('open');
}

// ── Formato ────────────────────────────────────────────────────
function fmt(n) {
  return '$' + Number(n).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
function fmtDate(d) {
  if (!d) return '';
  const [y, m, day] = d.split('-');
  return `${day}/${m}/${y}`;
}
function mesActual() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

// ── DASHBOARD ──────────────────────────────────────────────────
function renderDashboard() {
  const ingresos = getData('ingresos');
  const gastos = getData('gastos');
  const cuentas = getData('cuentas');
  const mes = mesActual();

  const totalIng = ingresos.filter(i => i.fecha.startsWith(mes)).reduce((a, b) => a + Number(b.monto), 0);
  const totalGas = gastos.filter(g => g.fecha.startsWith(mes)).reduce((a, b) => a + Number(b.monto), 0);
  const pendientes = cuentas.filter(c => c.estado === 'pendiente').length;

  document.getElementById('dash-ingresos').textContent = fmt(totalIng);
  document.getElementById('dash-gastos').textContent = fmt(totalGas);
  document.getElementById('dash-balance').textContent = fmt(totalIng - totalGas);
  document.getElementById('dash-cuentas').textContent = pendientes;

  // Últimas transacciones
  const todas = [
    ...ingresos.map(i => ({ ...i, tipo: 'ingreso' })),
    ...gastos.map(g => ({ ...g, tipo: 'gasto' }))
  ].sort((a, b) => b.fecha.localeCompare(a.fecha)).slice(0, 8);

  const tbody = document.getElementById('dash-tabla');
  tbody.innerHTML = todas.map(t => `
    <tr>
      <td>${fmtDate(t.fecha)}</td>
      <td>${t.descripcion}</td>
      <td>${t.categoria}</td>
      <td><span class="badge badge-${t.tipo}">${t.tipo === 'ingreso' ? 'Ingreso' : 'Gasto'}</span></td>
      <td style="color:${t.tipo === 'ingreso' ? 'var(--green)' : 'var(--red)'}; font-weight:600">${t.tipo === 'ingreso' ? '+' : '-'}${fmt(t.monto)}</td>
    </tr>
  `).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--text-light);padding:2rem">Sin transacciones</td></tr>';

  // Gráfico barras (últimos 6 meses)
  const meses = [];
  const dataIng = [];
  const dataGas = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date();
    d.setMonth(d.getMonth() - i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleString('es', { month: 'short' });
    meses.push(label);
    dataIng.push(ingresos.filter(x => x.fecha.startsWith(key)).reduce((a, b) => a + Number(b.monto), 0));
    dataGas.push(gastos.filter(x => x.fecha.startsWith(key)).reduce((a, b) => a + Number(b.monto), 0));
  }

  if (chartBarras) chartBarras.destroy();
  chartBarras = new Chart(document.getElementById('chartBarras'), {
    type: 'bar',
    data: {
      labels: meses,
      datasets: [
        { label: 'Ingresos', data: dataIng, backgroundColor: '#10b98133', borderColor: '#10b981', borderWidth: 2 },
        { label: 'Gastos', data: dataGas, backgroundColor: '#ef444433', borderColor: '#ef4444', borderWidth: 2 }
      ]
    },
    options: { responsive: true, plugins: { legend: { position: 'bottom' } }, scales: { y: { beginAtZero: true } } }
  });

  // Gráfico torta (gastos por categoría del mes)
  const catGastos = {};
  gastos.filter(g => g.fecha.startsWith(mes)).forEach(g => {
    catGastos[g.categoria] = (catGastos[g.categoria] || 0) + Number(g.monto);
  });
  const cats = Object.keys(catGastos);
  const vals = Object.values(catGastos);
  const colors = ['#3b82f6','#ef4444','#10b981','#f59e0b','#8b5cf6','#ec4899','#06b6d4'];

  if (chartTorta) chartTorta.destroy();
  if (cats.length > 0) {
    chartTorta = new Chart(document.getElementById('chartTorta'), {
      type: 'doughnut',
      data: { labels: cats, datasets: [{ data: vals, backgroundColor: colors.slice(0, cats.length) }] },
      options: { responsive: true, plugins: { legend: { position: 'bottom' } } }
    });
  }
}

// ── INGRESOS ───────────────────────────────────────────────────
function renderIngresos() {
  const mes = document.getElementById('filtro-mes-ingresos').value || mesActual();
  const cat = document.getElementById('filtro-cat-ingresos').value;
  let data = getData('ingresos').filter(i => i.fecha.startsWith(mes));
  if (cat) data = data.filter(i => i.categoria === cat);
  data.sort((a, b) => b.fecha.localeCompare(a.fecha));

  const total = data.reduce((a, b) => a + Number(b.monto), 0);
  document.getElementById('total-ingresos').textContent = fmt(total);

  document.getElementById('tabla-ingresos').innerHTML = data.map(i => `
    <tr>
      <td>${fmtDate(i.fecha)}</td>
      <td>${i.descripcion}</td>
      <td>${i.categoria}</td>
      <td style="color:var(--green);font-weight:600">${fmt(i.monto)}</td>
      <td>
        <button class="btn-icon" onclick="editItem('ingreso','${i.id}')" title="Editar">✏️</button>
        <button class="btn-icon" onclick="deleteItem('ingreso','${i.id}')" title="Eliminar">🗑️</button>
      </td>
    </tr>
  `).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--text-light);padding:2rem">Sin ingresos</td></tr>';
}

// ── GASTOS ─────────────────────────────────────────────────────
function renderGastos() {
  const mes = document.getElementById('filtro-mes-gastos').value || mesActual();
  const cat = document.getElementById('filtro-cat-gastos').value;
  let data = getData('gastos').filter(g => g.fecha.startsWith(mes));
  if (cat) data = data.filter(g => g.categoria === cat);
  data.sort((a, b) => b.fecha.localeCompare(a.fecha));

  const total = data.reduce((a, b) => a + Number(b.monto), 0);
  document.getElementById('total-gastos').textContent = fmt(total);

  document.getElementById('tabla-gastos').innerHTML = data.map(g => `
    <tr>
      <td>${fmtDate(g.fecha)}</td>
      <td>${g.descripcion}</td>
      <td>${g.categoria}</td>
      <td style="color:var(--red);font-weight:600">${fmt(g.monto)}</td>
      <td>
        <button class="btn-icon" onclick="editItem('gasto','${g.id}')" title="Editar">✏️</button>
        <button class="btn-icon" onclick="deleteItem('gasto','${g.id}')" title="Eliminar">🗑️</button>
      </td>
    </tr>
  `).join('') || '<tr><td colspan="5" style="text-align:center;color:var(--text-light);padding:2rem">Sin gastos</td></tr>';
}

// ── CUENTAS ────────────────────────────────────────────────────
function filterCuentas(tipo, btn) {
  cuentasFiltro = tipo;
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  renderCuentas();
}

function renderCuentas() {
  let data = getData('cuentas');
  if (cuentasFiltro !== 'todas') data = data.filter(c => c.tipo === cuentasFiltro);
  data.sort((a, b) => a.vencimiento.localeCompare(b.vencimiento));

  const hoy = new Date().toISOString().split('T')[0];

  document.getElementById('tabla-cuentas').innerHTML = data.map(c => {
    let estado = c.estado;
    if (estado === 'pendiente' && c.vencimiento < hoy) estado = 'vencido';
    return `
      <tr>
        <td>${fmtDate(c.vencimiento)}</td>
        <td>${c.descripcion}</td>
        <td><span class="badge badge-${c.tipo}">${c.tipo === 'cobrar' ? 'Por Cobrar' : 'Por Pagar'}</span></td>
        <td style="font-weight:600">${fmt(c.monto)}</td>
        <td><span class="badge badge-${estado}">${estado.charAt(0).toUpperCase() + estado.slice(1)}</span></td>
        <td>
          ${c.estado === 'pendiente' ? `<button class="btn-icon" onclick="marcarPagado('${c.id}')" title="Marcar pagado">✅</button>` : ''}
          <button class="btn-icon" onclick="editItem('cuenta','${c.id}')" title="Editar">✏️</button>
          <button class="btn-icon" onclick="deleteItem('cuenta','${c.id}')" title="Eliminar">🗑️</button>
        </td>
      </tr>
    `;
  }).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--text-light);padding:2rem">Sin cuentas</td></tr>';
}

function marcarPagado(id) {
  const data = getData('cuentas');
  const idx = data.findIndex(c => c.id === id);
  if (idx !== -1) { data[idx].estado = 'pagado'; setData('cuentas', data); renderCuentas(); }
}

// ── INVENTARIO ─────────────────────────────────────────────────
function renderInventario() {
  const q = (document.getElementById('filtro-inv').value || '').toLowerCase();
  let data = getData('inventario');
  if (q) data = data.filter(p => p.nombre.toLowerCase().includes(q) || p.categoria.toLowerCase().includes(q));

  const valorTotal = data.reduce((a, b) => a + Number(b.stock) * Number(b.precio), 0);
  document.getElementById('total-productos').textContent = data.length;
  document.getElementById('valor-inventario').textContent = fmt(valorTotal);

  document.getElementById('tabla-inventario').innerHTML = data.map(p => `
    <tr>
      <td>${p.nombre}</td>
      <td>${p.categoria}</td>
      <td class="${Number(p.stock) <= Number(p.stockMin) ? 'stock-low' : ''}">${p.stock} ${Number(p.stock) <= Number(p.stockMin) ? '⚠️' : ''}</td>
      <td>${fmt(p.precio)}</td>
      <td>${fmt(Number(p.stock) * Number(p.precio))}</td>
      <td>
        <button class="btn-icon" onclick="editItem('producto','${p.id}')" title="Editar">✏️</button>
        <button class="btn-icon" onclick="deleteItem('producto','${p.id}')" title="Eliminar">🗑️</button>
      </td>
    </tr>
  `).join('') || '<tr><td colspan="6" style="text-align:center;color:var(--text-light);padding:2rem">Sin productos</td></tr>';
}

// ── MODAL ──────────────────────────────────────────────────────
function openModal(tipo, item = null) {
  editingId = item ? item.id : null;
  const titles = { ingreso: 'Ingreso', gasto: 'Gasto', cuenta: 'Cuenta', producto: 'Producto' };
  document.getElementById('modal-title').textContent = (item ? 'Editar' : 'Nuevo') + ' ' + titles[tipo];
  document.getElementById('modal-body').innerHTML = getForm(tipo, item);
  document.getElementById('modalOverlay').classList.add('open');
  document.getElementById('modal').classList.add('open');
}

function closeModal() {
  document.getElementById('modalOverlay').classList.remove('open');
  document.getElementById('modal').classList.remove('open');
  editingId = null;
}

function getForm(tipo, item) {
  const v = item || {};
  const today = new Date().toISOString().split('T')[0];

  if (tipo === 'ingreso') return `
    <div class="form-row">
      <div class="form-group"><label>Fecha</label><input type="date" id="f-fecha" value="${v.fecha || today}" /></div>
      <div class="form-group"><label>Monto ($)</label><input type="number" id="f-monto" value="${v.monto || ''}" min="0" step="0.01" placeholder="0.00" /></div>
    </div>
    <div class="form-group"><label>Descripción</label><input type="text" id="f-desc" value="${v.descripcion || ''}" placeholder="Ej: Venta de productos" /></div>
    <div class="form-group"><label>Categoría</label>
      <select id="f-cat">
        ${['Ventas','Servicios','Inversiones','Otros'].map(c => `<option ${v.categoria===c?'selected':''}>${c}</option>`).join('')}
      </select>
    </div>
    <div class="form-group"><label>Notas</label><input type="text" id="f-notas" value="${v.notas || ''}" placeholder="Opcional" /></div>
    <div class="modal-footer">
      <button class="btn-cancel" onclick="closeModal()">Cancelar</button>
      <button class="btn-primary" onclick="saveItem('ingreso')">Guardar</button>
    </div>`;

  if (tipo === 'gasto') return `
    <div class="form-row">
      <div class="form-group"><label>Fecha</label><input type="date" id="f-fecha" value="${v.fecha || today}" /></div>
      <div class="form-group"><label>Monto ($)</label><input type="number" id="f-monto" value="${v.monto || ''}" min="0" step="0.01" placeholder="0.00" /></div>
    </div>
    <div class="form-group"><label>Descripción</label><input type="text" id="f-desc" value="${v.descripcion || ''}" placeholder="Ej: Pago de alquiler" /></div>
    <div class="form-group"><label>Categoría</label>
      <select id="f-cat">
        ${['Alquiler','Sueldos','Servicios','Compras','Impuestos','Otros'].map(c => `<option ${v.categoria===c?'selected':''}>${c}</option>`).join('')}
      </select>
    </div>
    <div class="form-group"><label>Notas</label><input type="text" id="f-notas" value="${v.notas || ''}" placeholder="Opcional" /></div>
    <div class="modal-footer">
      <button class="btn-cancel" onclick="closeModal()">Cancelar</button>
      <button class="btn-primary" onclick="saveItem('gasto')">Guardar</button>
    </div>`;

  if (tipo === 'cuenta') return `
    <div class="form-row">
      <div class="form-group"><label>Tipo</label>
        <select id="f-tipo">
          <option value="cobrar" ${v.tipo==='cobrar'?'selected':''}>Por Cobrar</option>
          <option value="pagar" ${v.tipo==='pagar'?'selected':''}>Por Pagar</option>
        </select>
      </div>
      <div class="form-group"><label>Monto ($)</label><input type="number" id="f-monto" value="${v.monto || ''}" min="0" step="0.01" placeholder="0.00" /></div>
    </div>
    <div class="form-group"><label>Descripción</label><input type="text" id="f-desc" value="${v.descripcion || ''}" placeholder="Ej: Factura cliente ABC" /></div>
    <div class="form-row">
      <div class="form-group"><label>Vencimiento</label><input type="date" id="f-venc" value="${v.vencimiento || today}" /></div>
      <div class="form-group"><label>Estado</label>
        <select id="f-estado">
          <option value="pendiente" ${v.estado==='pendiente'?'selected':''}>Pendiente</option>
          <option value="pagado" ${v.estado==='pagado'?'selected':''}>Pagado</option>
        </select>
      </div>
    </div>
    <div class="form-group"><label>Notas</label><input type="text" id="f-notas" value="${v.notas || ''}" placeholder="Opcional" /></div>
    <div class="modal-footer">
      <button class="btn-cancel" onclick="closeModal()">Cancelar</button>
      <button class="btn-primary" onclick="saveItem('cuenta')">Guardar</button>
    </div>`;

  if (tipo === 'producto') return `
    <div class="form-group"><label>Nombre del producto</label><input type="text" id="f-nombre" value="${v.nombre || ''}" placeholder="Ej: Silla de oficina" /></div>
    <div class="form-group"><label>Categoría</label><input type="text" id="f-cat" value="${v.categoria || ''}" placeholder="Ej: Mobiliario" /></div>
    <div class="form-row">
      <div class="form-group"><label>Stock actual</label><input type="number" id="f-stock" value="${v.stock || 0}" min="0" /></div>
      <div class="form-group"><label>Stock mínimo</label><input type="number" id="f-stockmin" value="${v.stockMin || 0}" min="0" /></div>
    </div>
    <div class="form-group"><label>Precio unitario ($)</label><input type="number" id="f-precio" value="${v.precio || ''}" min="0" step="0.01" placeholder="0.00" /></div>
    <div class="form-group"><label>Notas</label><input type="text" id="f-notas" value="${v.notas || ''}" placeholder="Opcional" /></div>
    <div class="modal-footer">
      <button class="btn-cancel" onclick="closeModal()">Cancelar</button>
      <button class="btn-primary" onclick="saveItem('producto')">Guardar</button>
    </div>`;
}

// ── GUARDAR ────────────────────────────────────────────────────
function saveItem(tipo) {
  let item = {};

  if (tipo === 'ingreso' || tipo === 'gasto') {
    const fecha = document.getElementById('f-fecha').value;
    const monto = document.getElementById('f-monto').value;
    const desc = document.getElementById('f-desc').value;
    const cat = document.getElementById('f-cat').value;
    if (!fecha || !monto || !desc) return alert('Completá los campos obligatorios');
    item = { id: editingId || genId(), fecha, monto: parseFloat(monto), descripcion: desc, categoria: cat, notas: document.getElementById('f-notas').value };
    const key = tipo === 'ingreso' ? 'ingresos' : 'gastos';
    const data = getData(key);
    const idx = data.findIndex(x => x.id === editingId);
    if (idx !== -1) data[idx] = item; else data.push(item);
    setData(key, data);
    closeModal();
    tipo === 'ingreso' ? renderIngresos() : renderGastos();
  }

  if (tipo === 'cuenta') {
    const monto = document.getElementById('f-monto').value;
    const desc = document.getElementById('f-desc').value;
    const venc = document.getElementById('f-venc').value;
    if (!monto || !desc || !venc) return alert('Completá los campos obligatorios');
    item = { id: editingId || genId(), tipo: document.getElementById('f-tipo').value, monto: parseFloat(monto), descripcion: desc, vencimiento: venc, estado: document.getElementById('f-estado').value, notas: document.getElementById('f-notas').value };
    const data = getData('cuentas');
    const idx = data.findIndex(x => x.id === editingId);
    if (idx !== -1) data[idx] = item; else data.push(item);
    setData('cuentas', data);
    closeModal();
    renderCuentas();
  }

  if (tipo === 'producto') {
    const nombre = document.getElementById('f-nombre').value;
    const cat = document.getElementById('f-cat').value;
    const precio = document.getElementById('f-precio').value;
    if (!nombre || !precio) return alert('Completá los campos obligatorios');
    item = { id: editingId || genId(), nombre, categoria: cat, stock: parseInt(document.getElementById('f-stock').value) || 0, stockMin: parseInt(document.getElementById('f-stockmin').value) || 0, precio: parseFloat(precio), notas: document.getElementById('f-notas').value };
    const data = getData('inventario');
    const idx = data.findIndex(x => x.id === editingId);
    if (idx !== -1) data[idx] = item; else data.push(item);
    setData('inventario', data);
    closeModal();
    renderInventario();
  }
}

// ── EDITAR ─────────────────────────────────────────────────────
function editItem(tipo, id) {
  const keyMap = { ingreso: 'ingresos', gasto: 'gastos', cuenta: 'cuentas', producto: 'inventario' };
  const data = getData(keyMap[tipo]);
  const item = data.find(x => x.id === id);
  if (item) openModal(tipo, item);
}

// ── ELIMINAR ───────────────────────────────────────────────────
function deleteItem(tipo, id) {
  if (!confirm('¿Eliminar este registro?')) return;
  const keyMap = { ingreso: 'ingresos', gasto: 'gastos', cuenta: 'cuentas', producto: 'inventario' };
  const key = keyMap[tipo];
  const data = getData(key).filter(x => x.id !== id);
  setData(key, data);
  if (tipo === 'ingreso') renderIngresos();
  if (tipo === 'gasto') renderGastos();
  if (tipo === 'cuenta') renderCuentas();
  if (tipo === 'producto') renderInventario();
}

// ── REFRESH ────────────────────────────────────────────────────
function refreshAll() {
  if (currentSection === 'dashboard') renderDashboard();
  if (currentSection === 'ingresos') renderIngresos();
  if (currentSection === 'gastos') renderGastos();
  if (currentSection === 'cuentas') renderCuentas();
  if (currentSection === 'inventario') renderInventario();
}

// ── INIT ───────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  const mesInput = document.getElementById('filtro-mes-ingresos');
  const mesGastos = document.getElementById('filtro-mes-gastos');
  if (mesInput) mesInput.value = mesActual();
  if (mesGastos) mesGastos.value = mesActual();
  renderDashboard();
});
