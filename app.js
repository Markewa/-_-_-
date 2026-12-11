/* Портал закупок УОГ — демонстрационный прототип.
   Одностраничное приложение без сервера: данные в assets/data.js,
   изменения сохраняются в localStorage браузера. */
(function () {
  'use strict';

  /* ---------- Состояние ---------- */
  const SEED = window.SEED;
  const KEY = 'uog-portal-demo';
  const clone = (o) => JSON.parse(JSON.stringify(o));
  let S = null;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const x = JSON.parse(raw); if (x && x.v === SEED.v) S = x; }
  } catch (e) { /* хранилище недоступно */ }
  if (!S) S = clone(SEED);
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* ignore */ } }

  const METHODS = SEED.methods;
  const USERS = {
    customer: { name: 'Сериков Арман Болатович', short: 'Сериков А. Б.', pos: 'Менеджер по закупкам', org: 'c1', label: 'Заказчик' },
    supplier: { name: 'Ахметова Динара Кайратовна', short: 'Ахметова Д. К.', pos: 'Директор', org: 's1', label: 'Поставщик' },
    admin: { name: 'Жумабаева Алия Сериковна', short: 'Жумабаева А. С.', pos: 'Администратор портала', org: 'c1', label: 'Администратор' }
  };
  const shortName = (n) => { const p = String(n).split(' '); return p[0] + (p[1] ? ' ' + p[1][0] + '.' : '') + (p[2] ? ' ' + p[2][0] + '.' : ''); };
  function supUser(oid) {
    oid = oid || S.supOrg || 's1';
    const st = S.staff.find((u) => u.org === oid && u.role === 'Администратор организации') || S.staff.find((u) => u.org === oid);
    return { name: st ? st.name : 'Руководитель организации', short: st ? shortName(st.name) : 'Руководитель', pos: st ? st.pos : 'Директор', org: oid, label: 'Поставщик' };
  }
  const userFor = (r) => (r === 'supplier' ? supUser() : USERS[r]);
  const me = () => (S.role === 'guest' ? null : userFor(S.role));
  const activeSuppliers = () => S.orgs.filter((o) => o.type === 'supplier' && o.status === 'Активна');
  const isCust = () => S.role === 'customer' || S.role === 'admin';
  const isSup = () => S.role === 'supplier';
  const myOrg = () => (me() ? me().org : null);

  /* ---------- Утилиты ---------- */
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n, w) => String(n).padStart(w || 2, '0');
  const fmtNum = (n, d) => Number(n || 0).toLocaleString('ru-RU', { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 });
  const money = (n) => fmtNum(n, 2) + ' ₸';
  const moneyShort = (n) => {
    n = Number(n || 0);
    if (n >= 1e9) return fmtNum(n / 1e9, 2) + ' млрд ₸';
    if (n >= 1e6) return fmtNum(n / 1e6, 1) + ' млн ₸';
    return fmtNum(n) + ' ₸';
  };
  function fmtDate(d) {
    if (!d) return '—';
    const [dt, tm] = String(d).split(' ');
    const p = dt.split('-');
    return p[2] + '.' + p[1] + '.' + p[0] + (tm ? ' ' + tm : '');
  }
  function nowStr() {
    const d = new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  const today = () => nowStr().slice(0, 10);
  function addDays(dateStr, n) {
    const d = new Date(dateStr + 'T00:00:00');
    d.setDate(d.getDate() + n);
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }
  const uid = (p) => p + Date.now().toString(36) + Math.floor(Math.random() * 1000);

  const org = (id) => S.orgs.find((o) => o.id === id) || { name: '—' };
  const ann = (id) => S.anns.find((a) => a.id === id);
  const lotById = (lid) => { const a = ann(lid.split('-')[0]); return a ? a.lots.find((l) => l.id === lid) : null; };
  const annSum = (a) => a.lots.reduce((s, l) => s + l.qty * l.price, 0);
  function bidTotal(b) {
    const a = ann(b.ann);
    return Object.keys(b.prices).reduce((s, lid) => { const l = a.lots.find((x) => x.id === lid); return s + (l ? l.qty * b.prices[lid] : 0); }, 0);
  }
  const condPrice = (b, lid) => b.prices[lid] * (b.domestic ? 1 - S.settings.domesticDiscount / 100 : 1);
  const annBids = (a) => S.bids.filter((b) => b.ann === a.id);
  const onAppeal = (a) => S.complaints.some((c) => c.ann === a.id && (c.status === 'Зарегистрирована' || c.status === 'На рассмотрении'));
  const appealBadge = (a) => (onAppeal(a) ? ' <span class="badge t-wait">На обжаловании</span>' : '');
  const ext = (f) => (String(f).split('.').pop() || '').toUpperCase().slice(0, 4);

  /* Тон статуса: act — идёт процесс; wait — ждёт решения; done — завершено; off — отменено/отклонено */
  const BADGE = {
    'Опубликовано': 'act', 'Приём заявок': 'act', 'Подана': 'act', 'Действует': 'act', 'Исполняется': 'act', 'Утверждён': 'act', 'Активна': 'act', 'Активен': 'act', 'Допущена': 'act',
    'Рассмотрение': 'wait', 'На подписании': 'wait', 'На рассмотрении': 'wait', 'Зарегистрирована': 'wait', 'На обжаловании': 'wait', 'Корректировка': 'wait', 'На проверке': 'wait', 'Черновик': 'wait',
    'Итоги подведены': 'done', 'Исполнен': 'done', 'Удовлетворена': 'done', 'Победитель': 'win',
    'Отменено': 'off', 'Отклонена': 'off', 'Отозвана': 'off', 'Расторгнут': 'off', 'Заблокирован': 'off'
  };
  const SL = { 'Итоги подведены': 'Завершено' };
  const sl = (s) => SL[s] || s;
  const badge = (s) => '<span class="badge t-' + (BADGE[s] || 'done') + '">' + esc(sl(s)) + '</span>';
  const subj = (a) => a.subject || (/^С \d/.test(a.term || '') ? 'Услуга' : 'Товар');

  function log(action, obj) {
    const u = me();
    S.audit.unshift({ t: nowStr(), user: u ? u.short : 'Гость', role: u ? u.label : '—', action, obj: obj || '—' });
    save();
  }

  function toast(msg, err) {
    const el = document.createElement('div');
    el.className = 'toast' + (err ? ' err' : '');
    el.textContent = msg;
    $('#toast').appendChild(el);
    setTimeout(() => el.remove(), 3600);
  }

  /* ---------- Модальные окна и ЭЦП ---------- */
  let modalGen = 0;
  function modal(title, body, buttons) {
    modalGen++;
    const m = $('#modal');
    m.innerHTML = '<div class="modal-back"></div><div class="modal" role="dialog" aria-modal="true"><div class="modal-h">' + esc(title) +
      '<button class="x" aria-label="Закрыть">×</button></div><div class="modal-b">' + body + '</div><div class="modal-f"></div></div>';
    m.hidden = false;
    setButtons(m, buttons || []);
    $('.x', m).onclick = closeModal;
    $('.modal-back', m).onclick = closeModal;
    const first = $('input, select, textarea', $('.modal-b', m));
    if (first) first.focus();
    return m;
  }
  function setButtons(m, buttons) {
    const f = $('.modal-f', m);
    f.innerHTML = '';
    buttons.forEach((b) => {
      const el = document.createElement('button');
      el.className = 'btn ' + (b.cls || '');
      el.textContent = b.t;
      el.onclick = () => {
        const gen = modalGen;
        if (b.fn && b.fn(m) === false) return;
        if (!b.keep && gen === modalGen) closeModal(); // не закрывать окно, открытое из обработчика (например, подпись ЭЦП)
      };
      f.appendChild(el);
    });
  }
  function closeModal() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modal').hidden) closeModal(); });

  const CERTS = {
    customer: { cn: 'СЕРИКОВ АРМАН', org: 'УОГ', role: 'customer' },
    supplier: { cn: 'АХМЕТОВА ДИНАРА', org: 'ТОО «Жайык Снаб Сервис»', role: 'supplier' },
    admin: { cn: 'ЖУМАБАЕВА АЛИЯ', org: 'УОГ', role: 'admin' },
    guest: { cn: 'РУКОВОДИТЕЛЬ ОРГАНИЗАЦИИ', org: 'Регистрируемая организация', role: 'guest' }
  };

  function certFor(role, oid) {
    if (role === 'supplier') { const u = supUser(oid); return { cn: u.name.split(' ').slice(0, 2).join(' ').toUpperCase(), org: org(u.org).name, role: 'supplier', orgId: u.org }; }
    return CERTS[role] || CERTS.guest;
  }
  /* Имитация подписания через NCALayer. cb(cert) вызывается после подписи. */
  function sign(what, cb, certs) {
    certs = certs || [certFor(S.role)];
    const m = modal('Подписание ЭЦП — NCALayer', '<div class="ncal"><div class="spin"></div>Подключение к NCALayer…</div>', []);
    setTimeout(() => {
      const body = $('.modal-b', m);
      if (!body) return;
      body.innerHTML =
        '<p class="small muted" style="margin-top:0">Документ: <b style="color:var(--t)">' + esc(what) + '</b></p>' +
        '<div class="field"><label>Тип хранилища ключа</label><select><option>Персональный компьютер (PKCS#12)</option><option>Казтокен</option><option>Удостоверение личности</option></select></div>' +
        '<div class="lbl-s" style="margin-bottom:6px">Выберите сертификат</div>' +
        certs.map((c, i) => '<label class="cert"><input type="radio" name="cert" value="' + i + '"' + (i ? '' : ' checked') + '><div><b>' + esc(c.cn) +
          '</b><br><span class="muted small">' + esc(c.org) + ' · ключ ГОСТ · действителен до 14.03.2027</span></div></label>').join('');
      setButtons(m, [
        { t: 'Отмена' },
        { t: 'Подписать', cls: 'primary', keep: true, fn: () => {
          const idx = +($('input[name=cert]:checked', m) || { value: 0 }).value;
          body.innerHTML = '<div class="ncal"><div class="spin"></div>Формирование подписи…</div>';
          $('.modal-f', m).innerHTML = '';
          setTimeout(() => {
            body.innerHTML = '<div class="ncal ncal-ok">✓ Документ подписан</div><p class="small muted">Подписант: ' + esc(certs[idx].cn) + ', ' + esc(certs[idx].org) + '</p>';
            setTimeout(() => { closeModal(); cb(certs[idx]); }, 650);
          }, 700);
        } }
      ]);
    }, 650);
  }

  function confirmBox(title, text, okText, fn, danger) {
    modal(title, '<p style="margin:0">' + text + '</p>', [{ t: 'Отмена' }, { t: okText, cls: danger ? 'danger' : 'primary', fn }]);
  }

  /* Модальная форма: fields — HTML, onSubmit(formData-объект, m) возвращает false, если нельзя закрыть */
  function formModal(title, fields, okText, onSubmit) {
    const m = modal(title, '<form id="mform" onsubmit="return false">' + fields + '</form>', [
      { t: 'Отмена' },
      { t: okText, cls: 'primary', fn: (mm) => {
        const f = $('#mform', mm);
        const data = {};
        $$('input, select, textarea', f).forEach((el) => {
          if (!el.name) return;
          if (el.type === 'checkbox') data[el.name] = el.checked;
          else if (el.type === 'file') data[el.name] = Array.from(el.files).map((x) => x.name);
          else data[el.name] = el.value.trim();
        });
        const bad = $$('[required]', f).find((el) => (el.type === 'file' ? !el.files.length : !el.value.trim()));
        if (bad) { bad.focus(); toast('Заполните обязательные поля', true); return false; }
        return onSubmit(data, mm);
      } }
    ]);
    return m;
  }

  /* ---------- Маршрутизация ---------- */
  let P = new URLSearchParams();
  function parse() {
    const h = location.hash.slice(1) || '/';
    const i = h.indexOf('?');
    return { path: i < 0 ? h : h.slice(0, i), q: new URLSearchParams(i < 0 ? '' : h.slice(i + 1)) };
  }
  const go = (h) => { location.hash = h; };
  const set = (html) => { $('#app').innerHTML = html; };
  function need(role, fn) {
    return function () {
      if (S.role === 'guest') return vNeedLogin();
      if (role === 'customer' && !isCust()) return vDenied();
      if (role === 'supplier' && !isSup()) return vDenied();
      if (role === 'admin' && S.role !== 'admin') return vDenied();
      return fn.apply(null, arguments);
    };
  }

  const routes = [
    [/^\/$/, vHome],
    [/^\/search$/, vSearch],
    [/^\/ann\/([\w-]+)$/, vAnn],
    [/^\/lot\/([\w-]+)$/, vLot],
    [/^\/plans$/, vPlansPublic],
    [/^\/rules$/, vRules],
    [/^\/verify$/, vVerify],
    [/^\/stats$/, vStats],
    [/^\/login$/, vLogin],
    [/^\/register$/, vRegister],
    [/^\/protocol\/([\w-]+)$/, vProtocol],
    [/^\/complaints$/, vComplaints],
    [/^\/complaint\/([\w-]+)$/, vComplaint],
    [/^\/complaints\/new$/, need('supplier', vComplaintNew)],
    [/^\/c\/plans$/, need('customer', vCPlans)],
    [/^\/c\/ann$/, need('customer', vCAnns)],
    [/^\/c\/new$/, need('customer', vCNew)],
    [/^\/c\/ann\/([\w-]+)$/, need('customer', vCAnn)],
    [/^\/contracts$/, need('any', vContracts)],
    [/^\/contract\/([\w-]+)$/, need('any', vContract)],
    [/^\/contract\/([\w-]+)\/print$/, need('any', vContractPrint)],
    [/^\/s\/bids$/, need('supplier', vSBids)],
    [/^\/s\/apply\/([\w-]+)$/, need('supplier', vSApply)],
    [/^\/s\/subs$/, need('supplier', vSSubs)],
    [/^\/staff$/, need('any', vStaff)],
    [/^\/audit$/, need('customer', vAudit)],
    [/^\/orgs$/, need('admin', vOrgs)]
  ];

  function applyZoom() { document.body.style.zoom = S.zoom || 1; }
  applyZoom();
  let lastPath = null;
  /* Автоматическая смена статусов по датам: начало и окончание приёма заявок (окончание в 18:00) */
  function autoStatus() {
    const now = nowStr(), d = now.slice(0, 10), hh = +now.slice(11, 13);
    let changed = false;
    const sys = (action, obj) => { S.audit.unshift({ t: now, user: 'Система', role: '—', action, obj }); changed = true; };
    S.anns.forEach((a) => {
      if (a.status === 'Опубликовано' && a.start && a.start <= d) { a.status = 'Приём заявок'; sys('Начат приём заявок (по графику)', a.num); }
      if (a.status === 'Приём заявок' && a.end && (a.end < d || (a.end === d && hh >= 18)) && !onAppeal(a)) { a.status = 'Рассмотрение'; sys('Окончен приём заявок, заявки вскрыты автоматически', a.num); }
    });
    if (changed) save();
  }

  function render() {
    autoStatus();
    const r = parse();
    P = r.q;
    if (lastPath !== null && lastPath !== r.path && !$('#modal').hidden) closeModal();
    chrome(r.path);
    let done = false;
    for (const [re, fn] of routes) {
      const m = r.path.match(re);
      if (m) { fn.apply(null, m.slice(1)); done = true; break; }
    }
    if (!done) vNotFound();
    cardTables();
    if (lastPath !== r.path) window.scrollTo(0, 0);
    lastPath = r.path;
    const h1 = $('#app h1');
    document.title = (h1 ? trS(h1.textContent) + ' — ' : '') + trS('Портал закупок УОГ');
    document.documentElement.lang = S.lang === 'kz' ? 'kk' : 'ru';
  }
  window.addEventListener('hashchange', render);

  /* На телефоне строки таблиц показываются карточками: подписи колонок берутся из заголовков */
  function cardTables() {
    $$('#app table.t').forEach((t) => {
      if (t.closest('.protocol') || t.querySelector('[rowspan]')) return;
      const heads = $$('thead th', t).map((th) => th.textContent.trim());
      if (!heads.length) return;
      t.classList.add('cards');
      $$('tbody tr', t).forEach((tr) => {
        Array.from(tr.children).forEach((td, i) => { if (td.tagName === 'TD' && !td.hasAttribute('colspan')) { td.setAttribute('data-label', heads[i] || ''); if (/^Статус/.test(heads[i] || '') && td.querySelector('.badge')) td.classList.add('st'); } });
      });
    });
  }

  /* ---------- Шапка ---------- */
  const PUB_NAV = [['/', 'Главная'], ['/search', 'Закупки'], ['/plans', 'Планы закупок'], ['/stats', 'Отчётность'], ['/complaints', 'Реестр жалоб'], ['/rules', 'Регламенты'], ['/verify', 'Проверка подписи']];
  const CAB_NAV = {
    customer: [['/c/plans', 'Планы закупок'], ['/c/ann', 'Мои объявления'], ['/contracts', 'Договоры'], ['/staff', 'Сотрудники'], ['/audit', 'Журнал действий']],
    supplier: [['/s/bids', 'Мои заявки'], ['/s/subs', 'Подписки'], ['/contracts', 'Мои договоры'], ['/staff', 'Сотрудники']]
  };
  CAB_NAV.admin = [['/orgs', 'Организации'], ['/complaints', 'Рассмотрение жалоб'], ['/c/ann', 'Объявления'], ['/contracts', 'Договоры'], ['/staff', 'Сотрудники'], ['/audit', 'Журнал действий']];

  const LOGO = '<svg class="logo-mark" viewBox="0 0 44 44" aria-hidden="true"><rect width="44" height="44" rx="4" fill="#1f4e79"/><rect x="0" y="36" width="44" height="8" rx="0" fill="#163b5e"/><path d="M8 36 L8 30 L15 30 L15 36 Z M18 36 L18 24 L26 24 L26 36 Z M29 36 L29 18 L36 18 L36 36 Z" fill="#9fc3e6" opacity=".35"/><text x="22" y="22" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="13" font-weight="700" fill="#fff" letter-spacing=".5">УОГ</text></svg>';
  function chrome(path) {
    const u = me();
    const pubOn = (p) => (p === '/' ? path === '/' : (path === p || path.startsWith(p + '/') ||
      (p === '/search' && /^\/(ann|lot|protocol)\//.test(path)) || (p === '/complaints' && /^\/complaint/.test(path))));
    const cabOn = (p) => path === p || path.startsWith(p + '/') || (p === '/c/ann' && path === '/c/new') || (p === '/contracts' && path.startsWith('/contract/')) || (p === '/s/bids' && path.startsWith('/s/apply'));
    const roleOpts = ['guest', 'customer', 'supplier', 'admin'].map((r) =>
      '<option value="' + r + '"' + (S.role === r ? ' selected' : '') + '>' + (r === 'guest' ? 'Гость (без входа)' : userFor(r).label + ' — ' + userFor(r).short) + '</option>').join('');
    $('#chrome').innerHTML =
      '<div class="topbar"><div class="wrap"><span class="seg" role="group" aria-label="Язык">' + (S.lang === 'kz' ? '<a href="#" id="ru">РУС</a><b>ҚАЗ</b>' : '<b>РУС</b><a href="#" id="kz">ҚАЗ</a>') + '</span><span class="fs">Размер шрифта: ' + [1, 1.1, 1.2].map((z, i) => '<button class="fsb' + ((S.zoom || 1) === z ? ' on' : '') + '" data-z="' + z + '" style="font-size:' + (11 + i * 2) + 'px">А</button>').join('') + '</span><span class="sp"></span>' +
      '<label class="tsel-l"><span>Режим</span><select class="tsel" id="roleSel" title="Режим просмотра">' + roleOpts + '</select></label>' +
      (isSup() ? '<label class="tsel-l"><span>Организация</span><select class="tsel" id="supSel">' + activeSuppliers().map((o) => '<option value="' + o.id + '"' + (o.id === (S.supOrg || 's1') ? ' selected' : '') + '>' + esc(o.name) + '</option>').join('') + '</select></label>' : '') + '<a href="#" id="resetDemo" class="icon-btn" title="Сбросить данные" aria-label="Сбросить данные"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/></svg></a></div></div>' +
      '<div class="header"><div class="wrap"><a class="logo" href="#/">' + LOGO + '<span class="logo-t"><b>Портал закупок УОГ</b><span>Электронные закупки товаров, работ и услуг</span></span></a>' +
      '<div class="user">' + (u
        ? bellHtml() + '<span class="uname"><b>' + esc(u.short) + '</b> · <a href="#" id="logout">Выйти</a><br><span class="muted">' + esc(u.pos) + ', ' + esc(org(u.org).name) + '</span></span>'
        : '<span class="sup">Служба поддержки<br><b>пн–пт, 9:00–18:00</b></span><a class="btn primary" href="#/login">Войти через ЭЦП</a> <a class="btn" href="#/register">Регистрация</a>') + '</div></div></div>' +
      '<nav class="nav"><div class="wrap">' + PUB_NAV.map(([p, t]) => '<a href="#' + p + '"' + (pubOn(p) ? ' class="on"' : '') + '>' + t + '</a>').join('') + '</div></nav>' +
      (u ? '<div class="subnav"><div class="wrap"><span class="lbl">' + (isSup() ? 'Кабинет поставщика' : S.role === 'admin' ? 'Администрирование' : 'Кабинет заказчика') + '</span>' +
        CAB_NAV[S.role].map(([p, t]) => '<a href="#' + p + '"' + (cabOn(p) ? ' class="on"' : '') + '>' + t + '</a>').join('') + '</div></div>' : '');
    $('#roleSel').onchange = (e) => {
      S.role = e.target.value; save();
      if (S.role !== 'guest') log('Вход в систему (ЭЦП)');
      toast(S.role === 'guest' ? 'Вы вышли из системы' : 'Вход выполнен: ' + me().label);
      go(S.role === 'customer' || S.role === 'admin' ? '#/c/ann' : S.role === 'supplier' ? '#/s/bids' : '#/');
      render();
    };
    const ss = $('#supSel');
    if (ss) ss.onchange = (e) => { S.supOrg = e.target.value; save(); log('Вход в систему (ЭЦП)'); toast('Вход выполнен: ' + org(S.supOrg).name); go('#/s/bids'); render(); };
    $('#resetDemo').onclick = (e) => {
      e.preventDefault();
      confirmBox('Сброс данных', 'Все внесённые изменения будут удалены, и данные вернутся к исходному состоянию.', 'Сбросить', () => {
        S = clone(SEED); save(); go('#/'); render(); toast('Данные восстановлены');
      }, true);
    };
    $$('.fsb').forEach((b) => { b.onclick = () => { S.zoom = +b.dataset.z; save(); applyZoom(); chrome(path); }; });
    const kzA = $('#kz'), ruA = $('#ru');
    if (kzA) kzA.onclick = (e) => { e.preventDefault(); S.lang = 'kz'; save(); render(); translateAll(); };
    if (ruA) ruA.onclick = (e) => { e.preventDefault(); S.lang = 'ru'; save(); location.reload(); };
    bindBell();
    const lo = $('#logout');
    if (lo) lo.onclick = (e) => { e.preventDefault(); log('Выход из системы'); S.role = 'guest'; save(); go('#/'); render(); };
  }

  /* ---------- Уведомления (вычисляются из данных; прочитанные хранятся в S.read) ---------- */
  function notifs() {
    const out = [];
    const add = (id, text, href, kind) => out.push({ id, text, href, kind: kind || 'info' });
    if (isCust()) {
      S.contracts.filter((k) => k.status === 'На подписании' && !k.signC).forEach((k) => add('kc-' + k.id, 'Договор ' + k.num + ' ожидает вашей подписи', '#/contract/' + k.id, 'warn'));
      S.anns.filter((a) => a.status === 'Рассмотрение').forEach((a) => add('rv-' + a.id, 'Закупка ' + a.num + ': заявки вскрыты, требуется рассмотрение', '#/c/ann/' + a.id, 'warn'));
      S.complaints.filter((c) => c.status === 'Зарегистрирована' || c.status === 'На рассмотрении').forEach((c) => add('cm-' + c.id + c.status, (S.role === 'admin' ? 'Жалоба ' + c.num + ' ожидает рассмотрения' : 'По закупке ' + ann(c.ann).num + ' подана жалоба ' + c.num), '#/complaint/' + c.id, 'err'));
      if (S.role === 'admin') S.orgs.filter((o) => o.status === 'На проверке').forEach((o) => add('org-' + o.id, 'Новое заявление на регистрацию: ' + o.name, '#/orgs'));
    }
    if (isSup()) {
      const oid = myOrg();
      const sub = S.subs[oid];
      if (sub) {
        const words = sub.keywords.split(',').map((w) => w.trim().toLowerCase()).filter(Boolean);
        S.anns.filter((a) => a.status === 'Приём заявок' && sub.methods.includes(a.method) && !S.bids.some((b) => b.ann === a.id && b.sup === oid && b.status !== 'Отозвана') &&
          (!words.length || words.some((w) => (a.title + ' ' + a.lots.map((l) => l.name).join(' ')).toLowerCase().includes(w))))
          .forEach((a) => add('sub-' + a.id, 'Новая закупка по подписке: ' + a.num + ' — ' + a.title, '#/ann/' + a.id));
      }
      S.bids.filter((b) => b.sup === oid).forEach((b) => {
        const a = ann(b.ann);
        if (a.status === 'Итоги подведены' && Object.values(a.winners).includes(b.id)) add('win-' + b.id, 'Вы признаны победителем по закупке ' + a.num, '#/protocol/' + a.id, 'ok');
        else if (a.status === 'Рассмотрение' && (b.status === 'Допущена' || b.status === 'Отклонена')) add('bs-' + b.id + b.status, 'Ваша заявка по закупке ' + a.num + ' ' + (b.status === 'Допущена' ? 'допущена' : 'отклонена'), '#/s/bids', b.status === 'Допущена' ? 'ok' : 'err');
      });
      S.contracts.filter((k) => k.sup === oid && k.status === 'На подписании' && k.signC && !k.signS).forEach((k) => add('ks-' + k.id, 'Договор ' + k.num + ' ожидает вашей подписи', '#/contract/' + k.id, 'warn'));
      S.complaints.filter((c) => c.sup === oid && c.decision).forEach((c) => add('cd-' + c.id, 'По жалобе ' + c.num + ' вынесено решение', '#/complaint/' + c.id));
    }
    const key = S.role + ':' + (myOrg() || '');
    const read = (S.read && S.read[key]) || [];
    out.forEach((n) => { n.read = read.includes(n.id); });
    return out;
  }
  function markRead(ids) {
    const key = S.role + ':' + (myOrg() || '');
    S.read = S.read || {};
    S.read[key] = Array.from(new Set((S.read[key] || []).concat(ids)));
    save();
  }
  function bellHtml() {
    const list = notifs(), unread = list.filter((n) => !n.read).length;
    return '<span class="bell-w"><button class="bell" id="bell" aria-label="Уведомления" title="Уведомления"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/></svg>' +
      (unread ? '<span class="bell-n">' + unread + '</span>' : '') + '</button><div class="bell-p" id="bellP" hidden><div class="bell-h">Уведомления' + (unread ? '<a href="#" id="readAll">Отметить все прочитанными</a>' : '') + '</div>' +
      (list.length ? list.map((n) => '<a class="bell-i k-' + n.kind + (n.read ? '' : ' unread') + '" href="' + n.href + '" data-nid="' + n.id + '">' + esc(n.text) + '</a>').join('') : '<div class="empty small">Новых уведомлений нет</div>') + '</div></span>';
  }
  function bindBell() {
    const b = $('#bell'), p = $('#bellP');
    if (!b) return;
    b.onclick = (e) => { e.stopPropagation(); p.hidden = !p.hidden; };
    p.onclick = (e) => e.stopPropagation();
    $$('.bell-i', p).forEach((a) => { a.onclick = () => { markRead([a.dataset.nid]); p.hidden = true; }; });
    const ra = $('#readAll');
    if (ra) ra.onclick = (e) => { e.preventDefault(); markRead(notifs().map((n) => n.id)); render(); };
  }
  document.addEventListener('click', () => { const p = $('#bellP'); if (p) p.hidden = true; });

  /* ---------- Общие куски разметки ---------- */
  function crumbs(list) {
    return '<div class="crumbs"><a href="#/">Главная</a>' + list.map((c) => ' / ' + (c[0] ? '<a href="' + c[0] + '">' + esc(c[1]) + '</a>' : '<span>' + esc(c[1]) + '</span>')).join('') + '</div>';
  }
  function head(title, sub, acts) {
    return '<div class="ph"><div><h1>' + esc(title) + '</h1>' + (sub ? '<div class="sub">' + sub + '</div>' : '') + '</div>' + (acts ? '<div class="acts">' + acts + '</div>' : '') + '</div>';
  }
  function annTable(list, opts) {
    opts = opts || {};
    if (!list.length) return emptyBox('Объявления не найдены', 'Измените условия поиска или сбросьте фильтры.');
    const link = (a) => (opts.manage ? '#/c/ann/' + a.id : '#/ann/' + a.id);
    const opened = (a) => ['Рассмотрение', 'Итоги подведены'].includes(a.status);
    const dt = (d, t) => (d ? fmtDate(d) + '<div class="small muted">' + t + '</div>' : '—');
    return '<div class="tw"><table class="t ann-t"><thead><tr><th>№</th><th>Наименование объявления</th>' + (opts.compact ? '' : '<th>Способ</th>') +
      (opts.compact ? '' : '<th>Начало приема заявок</th>') + '<th>Окончание приема заявок</th><th class="num">Сумма, ₸</th><th>Статус</th>' +
      (opts.manage ? '<th class="num">Заявок</th>' : '') + '</tr></thead><tbody>' +
      list.map((a) => '<tr><td class="nw c-num"><b>' + esc(a.num) + '</b><div class="small muted">Лотов: ' + a.lots.length + '</div></td>' +
        '<td class="c-title"><a href="' + link(a) + '">' + esc(a.title) + '</a><div class="small muted">' + (opts.compact ? METHODS[a.method] + ' · ' + subj(a) : 'Организатор: ' + esc(org(a.customer).name) + ' · ' + subj(a)) + '</div></td>' +
        (opts.compact ? '' : '<td class="c-opt">' + METHODS[a.method] + '</td>') + (opts.compact ? '' : '<td class="nw c-opt">' + dt(a.start, '09:00') + '</td>') +
        '<td class="nw c-end">' + dt(a.end, '18:00') + '</td><td class="num c-sum"><b>' + fmtNum(annSum(a), 2) + '</b></td><td class="stc"><div class="stw">' + badge(onAppeal(a) ? 'На обжаловании' : a.status) + '</div></td>' +
        (opts.manage ? '<td class="num c-opt">' + (opened(a) ? annBids(a).filter((b) => b.status !== 'Отозвана').length : '—') + '</td>' : '') + '</tr>').join('') +
      '</tbody></table></div>';
  }
  const methodOpts = (sel, any) => (any ? '<option value="">Все способы</option>' : '') + Object.keys(METHODS).map((k) => '<option value="' + k + '"' + (sel === k ? ' selected' : '') + '>' + METHODS[k] + '</option>').join('');
  const fileList = (files) => (files && files.length
    ? '<ul class="files">' + files.map((f) => '<li><span class="ext">' + esc(ext(f)) + '</span><a href="#" class="dl-doc">' + esc(f) + '</a></li>').join('') + '</ul>'
    : '<div class="muted small">Файлы не приложены</div>');
  function bindDocs() {
    $$('.dl-doc').forEach((a) => { a.onclick = (e) => { e.preventDefault(); toast('Файл «' + a.textContent + '» скачивается…'); }; });
  }
  const STAGES = ['Черновик', 'Опубликовано', 'Приём заявок', 'Рассмотрение', 'Итоги подведены'];
  function stepper(a) {
    if (a.status === 'Отменено') return '<div class="stepper"><div class="cancel">Закупка отменена: ' + esc(a.cancelReason || '') + '</div></div>';
    const cur = STAGES.indexOf(a.status);
    return '<div class="stepper">' + STAGES.map((s, i) => '<div class="' + (i < cur ? 'done' : i === cur ? 'cur' : '') + '">' + (i + 1) + '. ' + sl(s) + '</div>').join('') + '</div>';
  }
  const publicAnns = () => S.anns.filter((a) => a.status !== 'Черновик');
  function emptyBox(title, hint, action) {
    return '<div class="empty-box"><svg width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7l9-4 9 4v10l-9 4-9-4z"/><path d="M3 7l9 4 9-4M12 11v10"/></svg>' +
      '<div class="eb-t">' + esc(title) + '</div>' + (hint ? '<div class="eb-h">' + esc(hint) + '</div>' : '') + (action || '') + '</div>';
  }

  /* ================= ПУБЛИЧНАЯ ЧАСТЬ ================= */

  function vHome() {
    const pub = publicAnns();
    const active = pub.filter((a) => a.status === 'Приём заявок' || a.status === 'Опубликовано');
    const recent = pub.slice().sort((a, b) => (b.pub || '').localeCompare(a.pub || '')).slice(0, 7);
    const sups = S.orgs.filter((o) => o.type === 'supplier' && o.status === 'Активна').length;
    const contrSum = S.contracts.filter((k) => k.status !== 'На подписании').reduce((s, k) => s + k.sum, 0);
    const dayDiff = (d) => Math.round((new Date(d + 'T00:00:00') - new Date(today() + 'T00:00:00')) / 864e5);
    const soon = active.slice().sort((a, b) => ((a.status === 'Опубликовано' ? a.start : a.end) || '').localeCompare((b.status === 'Опубликовано' ? b.start : b.end) || '')).slice(0, 4);
    const left = (a) => { if (a.status === 'Опубликовано') return 'приём с ' + fmtDate(a.start); const n = dayDiff(a.end); return n <= 0 ? 'сегодня до 18:00' : 'осталось ' + n + ' дн.'; };
    set('<section class="hero2"><div class="h2-main"><div class="h2-kicker">Электронные закупки</div><h1>Закупки товаров, работ и услуг УОГ</h1><p>Планы закупок, объявления, приём заявок, итоги и договоры в одном месте. Участие — по ЭЦП.</p>' +
      '<form id="qs" class="qs"><input name="q" placeholder="Номер объявления, наименование закупки или лота"><button class="btn primary">Найти</button></form>' +
      '<div class="qs-links">Быстрый переход: <a href="#/search?status=' + encodeURIComponent('Приём заявок') + '">идёт приём заявок</a> · <a href="#/search?tab=lots">поиск по лотам</a> · <a href="#/plans">планы закупок на 2026 год</a></div></div>' +
      '<div class="h2-side"><div class="h2-side-h">Ближайшие сроки приёма заявок</div>' +
      (soon.length ? soon.map((a) => '<a class="dl-item" href="#/ann/' + a.id + '"><span class="dl-date"><b>' + fmtDate(a.status === 'Опубликовано' ? a.start : a.end).slice(0, 5) + '</b><span>' + (a.status === 'Опубликовано' ? '09:00' : '18:00') + '</span></span><span class="dl-body"><span class="dl-title">' + esc(a.title) + '</span><span class="dl-meta">' + esc(a.num) + ' · ' + left(a) + '</span></span></a>').join('')
        : '<div class="dl-empty">Сейчас нет закупок с открытым приёмом заявок</div>') + '</div></section>' +
      '<div class="kpis">' +
      '<div class="kpi"><div class="v">' + active.length + '</div><div class="l">Активных закупок</div></div>' +
      '<div class="kpi"><div class="v">' + moneyShort(active.reduce((s, a) => s + annSum(a), 0)) + '</div><div class="l">Сумма активных закупок</div></div>' +
      '<div class="kpi"><div class="v">' + sups + '</div><div class="l">Зарегистрированных поставщиков</div></div>' +
      '<div class="kpi"><div class="v">' + moneyShort(contrSum) + '</div><div class="l">Заключено договоров в 2026 году</div></div></div>' +
      '<div class="grid2"><div class="panel"><div class="panel-h">Последние объявления<a class="r" href="#/search">Все объявления →</a></div>' + annTable(recent, { compact: true }) + '</div>' +
      '<aside><div class="panel"><div class="panel-h">Способы закупок</div><ul class="side-list">' +
      Object.keys(METHODS).map((k) => '<li><a href="#/search?method=' + k + '">' + METHODS[k] + '</a><span class="muted">' + pub.filter((a) => a.method === k).length + '</span></li>').join('') + '</ul></div>' +
      '<div class="panel"><div class="panel-h">Как принять участие</div><ol class="steps"><li><a href="#/register">Зарегистрируйте организацию</a></li><li>Войдите с помощью ЭЦП через NCALayer</li><li>Настройте подписки на закупки</li><li>Подайте заявку и обеспечение</li><li>Подпишите договор ЭЦП</li></ol></div>' +
      '<div class="panel"><div class="panel-h">Документы<a class="r" href="#/rules">Все →</a></div><ul class="side-list">' +
      S.regulations.slice(0, 3).map((r) => '<li><a href="#/rules">' + esc(r.name) + '</a></li>').join('') + '</ul></div></aside></div>');
    $('#qs').onsubmit = (e) => { e.preventDefault(); go('#/search?q=' + encodeURIComponent(e.target.q.value.trim())); };
  }

  function filterAnns(list, q) {
    const s = (q.get('q') || '').toLowerCase();
    return list.filter((a) =>
      (!s || (a.num + ' ' + a.title + ' ' + a.lots.map((l) => l.name).join(' ')).toLowerCase().includes(s)) &&
      (!q.get('num') || a.num.toLowerCase().includes(q.get('num').toLowerCase())) &&
      (!q.get('method') || a.method === q.get('method')) &&
      (!q.get('status') || a.status === q.get('status')) &&
      (!q.get('subj') || subj(a) === q.get('subj')) &&
      (!q.get('year') || (a.pub || '').startsWith(q.get('year'))) &&
      (!q.get('min') || annSum(a) >= +q.get('min')) &&
      (!q.get('max') || annSum(a) <= +q.get('max')));
  }

  function vSearch() {
    const tab = P.get('tab') || 'ann';
    const canContracts = isCust();
    const statuses = ['Опубликовано', 'Приём заявок', 'Рассмотрение', 'Итоги подведены', 'Отменено'];
    const SORTS = { pub: (a, b) => (b.pub || '').localeCompare(a.pub || ''), end: (a, b) => (a.end || '').localeCompare(b.end || ''), sum: (a, b) => annSum(b) - annSum(a), sum_asc: (a, b) => annSum(a) - annSum(b) };
    const sortKey = SORTS[P.get('sort')] ? P.get('sort') : 'pub';
    const anns = filterAnns(publicAnns(), P).sort(SORTS[sortKey]);
    const PAGE = 10;
    const page = Math.max(1, +P.get('p') || 1);
    const slice = (arr) => arr.slice((page - 1) * PAGE, page * PAGE);
    const pageUrl = (n) => { const q = new URLSearchParams(P); q.set('p', n); return '#/search?' + q.toString(); };
    const pager = (total) => { const pages = Math.ceil(total / PAGE); if (pages < 2) return '';
      return '<div class="pager">' + (page > 1 ? '<a href="' + pageUrl(page - 1) + '">‹</a>' : '<span class="dis">‹</span>') +
        Array.from({ length: pages }, (_, i) => (i + 1 === page ? '<span class="cur">' + (i + 1) + '</span>' : '<a href="' + pageUrl(i + 1) + '">' + (i + 1) + '</a>')).join('') +
        (page < pages ? '<a href="' + pageUrl(page + 1) + '">›</a>' : '<span class="dis">›</span>') + '</div>'; };
    const lots = [];
    anns.forEach((a) => a.lots.forEach((l) => lots.push({ a, l })));
    const s = (P.get('q') || '').toLowerCase();
    const lotsF = lots.filter((x) => !s || (x.l.name + ' ' + x.a.num).toLowerCase().includes(s) || x.a.title.toLowerCase().includes(s));
    const tabUrl = (t) => { const q = new URLSearchParams(P); q.set('tab', t); q.delete('p'); return '#/search?' + q.toString(); };

    let body = '';
    if (tab === 'ann') body = annTable(slice(anns)) + pager(anns.length);
    else if (tab === 'lots') {
      body = lotsF.length ? '<div class="tw"><table class="t"><thead><tr><th>№ лота</th><th>Наименование лота</th><th>Объявление</th><th class="num">Кол-во</th><th>Ед.</th><th class="num">Цена за ед., ₸</th><th class="num">Сумма, ₸</th><th>Окончание приёма</th><th>Статус</th></tr></thead><tbody>' +
        slice(lotsF).map((x) => '<tr><td class="nw"><a href="#/lot/' + x.l.id + '">' + esc(x.a.num) + '-' + x.l.n + '</a></td><td><a href="#/lot/' + x.l.id + '">' + esc(x.l.name) + '</a></td><td class="nw"><a href="#/ann/' + x.a.id + '">' + esc(x.a.num) + '</a></td><td class="num">' + fmtNum(x.l.qty) + '</td><td>' + esc(x.l.unit) + '</td><td class="num">' + fmtNum(x.l.price, 2) + '</td><td class="num">' + fmtNum(x.l.qty * x.l.price, 2) + '</td><td class="nw">' + fmtDate(x.a.end) + '</td><td>' + badge(x.a.status) + '</td></tr>').join('') +
        '</tbody></table></div>' + pager(lotsF.length) : emptyBox('Лоты не найдены', 'Измените условия поиска или сбросьте фильтры.');
    } else if (tab === 'contracts') {
      if (!canContracts) body = '<div class="note lock">🔒 Поиск по договорам доступен только сотрудникам УОГ. <a href="#/login">Войдите через ЭЦП</a> под учётной записью заказчика.</div>';
      else {
        const ks = S.contracts.filter((k) => !s || (k.num + ' ' + org(k.sup).name + ' ' + lotById(k.lot).name).toLowerCase().includes(s));
        body = contractsTable(ks);
      }
    }
    const pubAll = publicAnns();
    const totSum = pubAll.reduce((x, a) => x + annSum(a), 0);
    const statTable = '<div class="panel" id="statBox" hidden><div class="panel-h">Статистика по опубликованным объявлениям за 2026 год</div><div class="tw"><table class="t"><thead><tr><th>№</th><th>Способ закупки</th><th class="num">Количество</th><th class="num">Сумма, тыс. ₸</th><th class="num">%</th></tr></thead><tbody>' +
      Object.keys(METHODS).map((k, i) => { const l = pubAll.filter((a) => a.method === k); const sm = l.reduce((x, a) => x + annSum(a), 0);
        return '<tr><td>' + (i + 1) + '</td><td>' + METHODS[k] + '</td><td class="num">' + l.length + '</td><td class="num">' + fmtNum(sm / 1000, 2) + '</td><td class="num">' + (totSum ? (sm / totSum * 100).toFixed(2).replace('.', ',') : '0') + '</td></tr>'; }).join('') +
      '</tbody><tfoot><tr><td></td><td>Всего:</td><td class="num">' + pubAll.length + '</td><td class="num">' + fmtNum(totSum / 1000, 2) + '</td><td class="num">100</td></tr></tfoot></table></div></div>';
    const opt = (name, list, any) => '<option value="">' + any + '</option>' + list.map((x) => '<option value="' + x + '"' + (P.get(name) === x ? ' selected' : '') + '>' + sl(x) + '</option>').join('');
    const shown = tab === 'ann' ? anns.length : tab === 'lots' ? lotsF.length : S.contracts.length;
    set(crumbs([[null, 'Объявления о закупках']]) + head('Объявления о проведении закупок', 'Поиск объявлений (общий)') +
      '<div class="panel"><div class="panel-b"><form id="flt" class="filters" style="grid-template-columns:repeat(4,1fr)">' +
      '<div class="field"><label>Наименование объявления</label><input name="q" value="' + esc(P.get('q') || '') + '" placeholder="Наименование закупки или лота"></div>' +
      '<div class="field"><label>Номер</label><input name="num" value="' + esc(P.get('num') || '') + '" placeholder="Номер объявления"></div>' +
      '<div class="field"><label>Финансовый год</label><select name="year">' + opt('year', ['2026', '2027'], 'Все') + '</select></div>' +
      '<div class="field"><label>Предмет закупки</label><select name="subj">' + opt('subj', ['Товар', 'Работа', 'Услуга'], 'Все') + '</select></div>' +
      '<div class="field"><label>Статус</label><select name="status">' + opt('status', statuses, 'Все статусы') + '</select></div>' +
      '<div class="field"><label>Способ закупки</label><select name="method">' + methodOpts(P.get('method'), true) + '</select></div>' +
      '<div class="field"><label>Сумма закупки с, ₸</label><input type="number" name="min" value="' + esc(P.get('min') || '') + '"></div>' +
      '<div class="field"><label>Сумма закупки по, ₸</label><input type="number" name="max" value="' + esc(P.get('max') || '') + '"></div>' +
      '<div class="fa" style="grid-column:1/-1"><button class="btn primary">Найти</button><a class="btn" href="#/search?tab=' + tab + '">Отменить</a><button type="button" class="btn" id="statBtn" style="margin-left:auto">Статистика</button></div></form></div></div>' + statTable +
      '<div class="tabs"><a href="' + tabUrl('ann') + '"' + (tab === 'ann' ? ' class="on"' : '') + '>Объявления <span class="cnt">' + anns.length + '</span></a>' +
      '<a href="' + tabUrl('lots') + '"' + (tab === 'lots' ? ' class="on"' : '') + '>Лоты <span class="cnt">' + lotsF.length + '</span></a>' +
      '<a href="' + tabUrl('contracts') + '"' + (tab === 'contracts' ? ' class="on"' : '') + '>Договоры ' + (canContracts ? '<span class="cnt">' + S.contracts.length + '</span>' : '🔒') + '</a></div>' +
      '<div class="panel">' + (tab !== 'contracts' || canContracts ? '<div class="panel-h" style="font-weight:400">' +
        (tab === 'contracts' ? 'Показано с ' + (shown ? 1 : 0) + ' по ' + shown + ' из ' + shown + ' записей' : 'Показано с ' + (shown ? (page - 1) * PAGE + 1 : 0) + ' по ' + Math.min(page * PAGE, shown) + ' из ' + shown + ' записей') +
        (tab !== 'contracts' ? '<span class="r"><label class="sort-l">Сортировка: <select id="sortSel">' + [['pub', 'По дате публикации'], ['end', 'По сроку окончания приёма'], ['sum', 'По сумме (по убыванию)'], ['sum_asc', 'По сумме (по возрастанию)']].map(([v, t]) => '<option value="' + v + '"' + (v === sortKey ? ' selected' : '') + '>' + t + '</option>').join('') + '</select></label></span>' : '') +
        '</div>' : '') + body + '</div>');
    const so = $('#sortSel');
    if (so) so.onchange = () => { const q = new URLSearchParams(P); q.set('sort', so.value); q.delete('p'); go('#/search?' + q.toString()); };
    $('#statBtn').onclick = () => { const b = $('#statBox'); b.hidden = !b.hidden; };
    $('#flt').onsubmit = (e) => {
      e.preventDefault();
      const q = new URLSearchParams();
      q.set('tab', tab);
      ['q', 'num', 'year', 'subj', 'method', 'status', 'min', 'max'].forEach((k) => { const v = e.target[k].value.trim(); if (v) q.set(k, v); });
      if (P.get('sort')) q.set('sort', P.get('sort'));
      go('#/search?' + q.toString());
    };
  }

  function vAnn(id) {
    const a = ann(id);
    if (!a || (a.status === 'Черновик' && !isCust())) return vNotFound();
    const sum = annSum(a);
    const sec = a.method === 'tender' ? S.settings.securityPct + '% от суммы лота (' + money(sum * S.settings.securityPct / 100) + ' по всем лотам)' : 'Не требуется';
    const myBid = isSup() ? annBids(a).find((b) => b.sup === myOrg() && b.status !== 'Отозвана') : null;
    let acts = '';
    if (isSup() && a.status === 'Приём заявок') acts += myBid ? '<a class="btn" href="#/s/apply/' + a.id + '">Изменить мою заявку</a>' : '<a class="btn primary" href="#/s/apply/' + a.id + '">Подать заявку</a>';
    if (isSup() && a.status !== 'Отменено') acts += '<a class="btn" href="#/complaints/new?ann=' + a.id + '">Подать жалобу</a>';
    if (isCust()) acts += '<a class="btn primary" href="#/c/ann/' + a.id + '">Управление закупкой</a>';
    if (a.status === 'Итоги подведены') acts += '<a class="btn" href="#/protocol/' + a.id + '">Протокол итогов</a>';

    let results = '';
    if (a.status === 'Итоги подведены') {
      results = '<div class="panel"><div class="panel-h">Итоги закупки<span class="r muted">Подведены ' + fmtDate(a.results) + '</span></div><div class="tw"><table class="t"><thead><tr><th>Лот</th><th>Победитель</th><th class="num">Цена за ед., ₸</th><th class="num">Сумма договора, ₸</th></tr></thead><tbody>' +
        a.lots.map((l) => { const b = S.bids.find((x) => x.id === a.winners[l.id]);
          return '<tr><td>' + l.n + '. ' + esc(l.name) + '</td><td>' + (b ? esc(org(b.sup).name) : '<span class="muted">Не состоялся (нет допущенных заявок)</span>') + '</td><td class="num">' + (b ? fmtNum(b.prices[l.id], 2) : '—') + '</td><td class="num">' + (b ? fmtNum(b.prices[l.id] * l.qty, 2) : '—') + '</td></tr>'; }).join('') +
        '</tbody></table></div></div>';
    }
    set(crumbs([['#/search', 'Объявления о закупках'], [null, a.num]]) +
      head(a.title, esc(a.num) + ' · ' + METHODS[a.method] + ' · ' + badge(onAppeal(a) ? 'На обжаловании' : a.status), acts) +
      (onAppeal(a) ? '<div class="note warn">По закупке подана жалоба. Вскрытие заявок и подведение итогов приостановлены до вынесения решения.</div>' : '') +
      (myBid ? '<div class="note ok">Ваша заявка подана ' + fmtDate(myBid.at) + ', статус: ' + esc(myBid.status) + '. <a href="#/s/bids">Мои заявки →</a></div>' : '') +
      (a.status === 'Отменено' ? '<div class="note warn">Закупка отменена. Причина: ' + esc(a.cancelReason) + '</div>' : '') +
      '<div class="grid2"><div>' +
      '<div class="panel"><div class="panel-h">Общие сведения</div><div class="panel-b"><div class="dl">' +
      '<div>Номер объявления</div><div>' + esc(a.num) + '</div>' +
      '<div>Заказчик / организатор</div><div>' + esc(org(a.customer).name) + '</div>' +
      '<div>Способ закупки</div><div>' + METHODS[a.method] + '</div>' +
      '<div>Дата публикации</div><div>' + fmtDate(a.pub) + '</div>' +
      '<div>Начало приёма заявок</div><div>' + fmtDate(a.start) + ' 09:00</div>' +
      '<div>Окончание приёма заявок</div><div>' + fmtDate(a.end) + ' 18:00</div>' +
      '<div>Общая сумма закупки</div><div><b>' + money(sum) + '</b> без НДС</div>' +
      '<div>Обеспечение заявки</div><div>' + sec + '</div>' +
      '<div>Место поставки</div><div>' + esc(a.place) + '</div>' +
      '<div>Срок поставки / оказания услуг</div><div>' + esc(a.term) + '</div>' +
      '<div>Приоритет отечественным производителям</div><div>Условное снижение цены на ' + S.settings.domesticDiscount + '% при наличии сертификата СТ-KZ' + (a.lots.some((l) => l.dom) ? '. Квота: лоты с отметкой доступны только отечественным производителям' : '') + '</div>' +
      '</div></div></div>' +
      '<div class="panel"><div class="panel-h">Лоты <span class="muted" style="font-weight:400">(' + a.lots.length + ')</span></div><div class="tw"><table class="t"><thead><tr><th>№</th><th>Наименование</th><th class="num">Кол-во</th><th>Ед.</th><th class="num">Цена за ед., ₸</th><th class="num">Сумма, ₸</th></tr></thead><tbody>' +
      a.lots.map((l) => '<tr><td>' + l.n + '</td><td><a href="#/lot/' + l.id + '">' + esc(l.name) + '</a>' + (l.dom ? ' <span class="badge t-act">только отеч. производители</span>' : '') + '</td><td class="num">' + fmtNum(l.qty) + '</td><td>' + esc(l.unit) + '</td><td class="num">' + fmtNum(l.price, 2) + '</td><td class="num">' + fmtNum(l.qty * l.price, 2) + '</td></tr>').join('') +
      '</tbody><tfoot><tr><td colspan="5">Итого</td><td class="num">' + fmtNum(sum, 2) + '</td></tr></tfoot></table></div></div>' + results +
      '</div><aside>' +
      '<div class="panel"><div class="panel-h">Документация</div><div class="panel-b">' + fileList(a.docs) + '</div></div>' +
      '<div class="panel"><div class="panel-h">Изменения и поправки</div><div class="panel-b">' + (a.amend.length ? a.amend.map((x) => '<div class="small" style="margin-bottom:8px"><b>' + fmtDate(x.date) + '</b><br>' + esc(x.text) + '</div>').join('') : '<div class="muted small">Изменений не вносилось</div>') + '</div></div>' +
      '<div class="panel"><div class="panel-h">Заявки</div><div class="panel-b small">' + bidsPublicInfo(a) + '</div></div>' +
      '</aside></div>');
    bindDocs();
  }
  function bidsPublicInfo(a) {
    const n = annBids(a).filter((b) => b.status !== 'Отозвана').length;
    if (a.status === 'Приём заявок' || a.status === 'Опубликовано') return 'Сведения о количестве и содержании заявок не отображаются до окончания приёма заявок.';
    if (a.status === 'Отменено') return 'Закупка отменена.';
    return 'Подано заявок: <b>' + n + '</b>.' + (a.status === 'Итоги подведены' ? ' <a href="#/protocol/' + a.id + '">Протокол итогов →</a>' : ' Идёт рассмотрение.');
  }

  function vLot(lid) {
    const l = lotById(lid);
    const a = l ? ann(lid.split('-')[0]) : null;
    if (!l || (a.status === 'Черновик' && !isCust())) return vNotFound();
    const w = a.winners[l.id] ? S.bids.find((b) => b.id === a.winners[l.id]) : null;
    set(crumbs([['#/search?tab=lots', 'Объявления о закупках'], ['#/ann/' + a.id, a.num], [null, 'Лот ' + l.n]]) +
      head(l.name, 'Лот № ' + esc(a.num) + '-' + l.n + ' · ' + badge(a.status), '<a class="btn" href="#/ann/' + a.id + '">Карточка объявления</a>' + (isSup() && a.status === 'Приём заявок' ? '<a class="btn primary" href="#/s/apply/' + a.id + '">Подать заявку</a>' : '')) +
      '<div class="panel"><div class="panel-b"><div class="dl">' +
      '<div>Объявление</div><div><a href="#/ann/' + a.id + '">' + esc(a.num) + '</a> — ' + esc(a.title) + '</div>' +
      '<div>Способ закупки</div><div>' + METHODS[a.method] + '</div>' +
      '<div>Количество</div><div>' + fmtNum(l.qty) + ' ' + esc(l.unit) + '</div>' +
      '<div>Цена за единицу</div><div>' + money(l.price) + '</div>' +
      '<div>Сумма лота</div><div><b>' + money(l.qty * l.price) + '</b> без НДС</div>' +
      '<div>Обеспечение заявки</div><div>' + (a.method === 'tender' ? money(l.qty * l.price * S.settings.securityPct / 100) : 'Не требуется') + '</div>' +
      '<div>Место поставки</div><div>' + esc(a.place) + '</div>' +
      '<div>Срок поставки</div><div>' + esc(a.term) + '</div>' +
      '<div>Участники</div><div>' + (l.dom ? 'Только отечественные производители (квота)' : 'Все зарегистрированные поставщики') + '</div>' +
      '<div>Техническая спецификация</div><div>Согласно приложению 1 к документации закупки. Товар новый, не бывший в употреблении, с документами о качестве.</div>' +
      '<div>Окончание приёма заявок</div><div>' + fmtDate(a.end) + ' 18:00</div>' +
      (w ? '<div>Победитель</div><div><b>' + esc(org(w.sup).name) + '</b>, ' + money(w.prices[l.id]) + ' за ед.</div>' : '') +
      '</div></div></div>');
  }

  function vPlansPublic() {
    const year = P.get('year') || '2026';
    const s = (P.get('q') || '').toLowerCase();
    const list = S.plans.filter((p) => String(p.year) === year && (!s || (p.num + ' ' + p.name).toLowerCase().includes(s)) && (!P.get('method') || p.method === P.get('method')));
    set(crumbs([[null, 'Планы закупок']]) + head('Планы закупок', 'Годовой план закупок товаров, работ и услуг УОГ') +
      '<div class="panel"><div class="panel-b"><form id="pf" class="filters" style="grid-template-columns:2fr 1.3fr 1fr auto">' +
      '<div class="field"><label>Номер или наименование</label><input name="q" value="' + esc(P.get('q') || '') + '"></div>' +
      '<div class="field"><label>Способ закупки</label><select name="method">' + methodOpts(P.get('method'), true) + '</select></div>' +
      '<div class="field"><label>Год</label><select name="year"><option' + (year === '2026' ? ' selected' : '') + '>2026</option><option' + (year === '2027' ? ' selected' : '') + '>2027</option></select></div>' +
      '<div class="fa"><button class="btn primary">Найти</button></div></form></div></div>' +
      '<div class="panel"><div class="panel-h">Пунктов плана: ' + list.length + '<span class="r">Общая сумма: <b>' + money(list.reduce((x, p) => x + p.qty * p.price, 0)) + '</b></span></div>' + plansTable(list, false) + '</div>');
    $('#pf').onsubmit = (e) => { e.preventDefault(); const q = new URLSearchParams(); ['q', 'method', 'year'].forEach((k) => { const v = e.target[k].value.trim(); if (v) q.set(k, v); }); go('#/plans?' + q.toString()); };
  }
  function plansTable(list, manage) {
    if (!list.length) return emptyBox('Пункты плана не найдены', 'Выберите другой год или измените условия поиска.');
    return '<div class="tw"><table class="t"><thead><tr><th>№ пункта</th><th>Наименование</th><th>Способ закупки</th><th class="num">Кол-во</th><th>Ед.</th><th class="num">Сумма, ₸</th><th>Срок</th><th>Версия</th><th>Статус</th>' + (manage ? '<th></th>' : '') + '</tr></thead><tbody>' +
      list.map((p) => '<tr><td class="nw">' + esc(p.num) + '</td><td>' + esc(p.name) + '</td><td>' + METHODS[p.method] + '</td><td class="num">' + fmtNum(p.qty) + '</td><td>' + esc(p.unit) + '</td><td class="num">' + fmtNum(p.qty * p.price, 2) + '</td><td class="nw">' + esc(p.month) + ' ' + p.year + '</td><td class="nw">' +
        (p.ver > 1 ? '<span title="' + esc(p.hist.map((h) => 'в.' + h.ver + ' → ' + fmtDate(h.date) + ': ' + h.reason).join('\n')) + '">в.' + p.ver + ' ✎</span>' : 'в.1') + '</td><td>' + badge(p.status) + '</td>' +
        (manage ? '<td class="nw"><div class="actions"><button class="btn sm" data-edit="' + p.id + '">Корректировать</button>' + (p.status !== 'Исполнен' ? '<a class="btn sm" href="#/c/new?plan=' + p.id + '">Создать объявление</a>' : '') + '</div></td>' : '') + '</tr>').join('') +
      '</tbody></table></div>';
  }

  function vRules() {
    set(crumbs([[null, 'Регламенты']]) + head('Регламенты и нормативные документы', 'Документы, регулирующие закупки УОГ и работу портала') +
      '<div class="panel"><div class="tw"><table class="t"><thead><tr><th>Документ</th><th>Дата редакции</th><th>Формат</th><th>Размер</th></tr></thead><tbody>' +
      S.regulations.map((r) => '<tr><td><a href="#" class="dl-doc">' + esc(r.name) + '</a></td><td class="nw">' + fmtDate(r.date) + '</td><td>PDF</td><td class="nw">' + esc(r.size) + '</td></tr>').join('') +
      '</tbody></table></div></div>');
    bindDocs();
  }

  function vVerify() {
    set(crumbs([[null, 'Проверка подписи']]) + head('Проверка подписания документов', 'Проверка ЭЦП документов, сформированных на портале: протоколов, договоров, заявок') +
      '<div class="grid-half"><div class="panel"><div class="panel-h">Документ для проверки</div><div class="panel-b">' +
      '<div class="field"><label class="req">Файл документа или подписи (.pdf, .xml, .cms)</label><input type="file" id="vf"></div>' +
      '<div class="field"><label>или номер документа на портале</label><input id="vn" placeholder="Например, Д-2026-0412 или ЗК-2026-0131"></div>' +
      '<button class="btn primary" id="vbtn">Проверить</button></div></div><div id="vres"></div></div>');
    $('#vbtn').onclick = () => {
      const f = $('#vf').files[0];
      const n = $('#vn').value.trim();
      if (!f && !n) { toast('Выберите файл или укажите номер документа', true); return; }
      const k = S.contracts.find((x) => x.num.toLowerCase() === n.toLowerCase());
      const a = S.anns.find((x) => x.num.toLowerCase() === n.toLowerCase());
      $('#vres').innerHTML = '<div class="panel"><div class="panel-b"><div class="ncal"><div class="spin"></div>Проверка подписи…</div></div></div>';
      setTimeout(() => {
        if (n && !k && !a && !f) {
          $('#vres').innerHTML = '<div class="panel"><div class="panel-h">Результат</div><div class="panel-b"><div class="note warn" style="margin:0">Документ с номером «' + esc(n) + '» на портале не найден.</div></div></div>';
          return;
        }
        const rows = k
          ? [['Документ', 'Договор ' + k.num], ['Подписант 1', 'СЕРИКОВ АРМАН, УОГ — ' + fmtDate(k.signC)], ['Подписант 2', k.signS ? org(k.sup).name + ' — ' + fmtDate(k.signS) : 'Подпись поставщика отсутствует']]
          : [['Документ', a ? 'Протокол итогов ' + a.num : f.name], ['Подписант', 'ТУЛЕГЕНОВ ЕРБОЛАТ, УОГ (председатель комиссии)'], ['Дата подписания', a && a.results ? fmtDate(a.results) + ' 17:30' : fmtDate(nowStr())]];
        const ok = !k || k.signS;
        $('#vres').innerHTML = '<div class="panel"><div class="panel-h">Результат проверки</div><div class="panel-b"><div class="note ' + (ok ? 'ok' : 'warn') + '">' + (ok ? '✓ Подпись действительна, документ не изменялся после подписания' : 'Документ подписан не всеми сторонами') + '</div><div class="dl">' +
          rows.map((r) => '<div>' + r[0] + '</div><div>' + esc(r[1]) + '</div>').join('') + '<div>Сертификат</div><div>Действителен, отзыв не зарегистрирован</div><div>Алгоритм</div><div>ГОСТ</div></div></div></div>';
      }, 800);
    };
  }

  function vStats() {
    const pub = publicAnns();
    const done = pub.filter((a) => a.status === 'Итоги подведены');
    const planned = done.reduce((s, a) => s + annSum(a), 0);
    const contracted = done.reduce((s, a) => s + a.lots.reduce((x, l) => { const b = S.bids.find((y) => y.id === a.winners[l.id]); return x + (b ? b.prices[l.id] * l.qty : 0); }, 0), 0);
    const econ = planned - contracted;
    const bidsN = S.bids.filter((b) => b.status !== 'Отозвана');
    const avgBids = (bidsN.length / Math.max(1, pub.filter((a) => a.status !== 'Отменено').length)).toFixed(1).replace('.', ',');
    const domSum = S.contracts.filter((k) => org(k.sup).domestic).reduce((s, k) => s + k.sum, 0);
    const allK = S.contracts.reduce((s, k) => s + k.sum, 0);
    const bars = (rows, fmt) => { const max = Math.max.apply(null, rows.map((r) => r[1]).concat([1]));
      return rows.map((r) => '<div class="bar-row"><span>' + esc(r[0]) + '</span><div class="bar"><i style="width:' + (r[1] / max * 100).toFixed(1) + '%"></i></div><span class="num">' + fmt(r[1]) + '</span></div>').join(''); };
    const byMethod = Object.keys(METHODS).map((k) => [METHODS[k], pub.filter((a) => a.method === k).reduce((s, a) => s + annSum(a), 0)]);
    const byStatus = ['Опубликовано', 'Приём заявок', 'Рассмотрение', 'Итоги подведены', 'Отменено'].map((st) => [sl(st), pub.filter((a) => a.status === st).length]);
    const months = [['2026-10', 'Октябрь 2026'], ['2026-11', 'Ноябрь 2026'], ['2026-12', 'Декабрь 2026']].map(([m, t]) => [t, pub.filter((a) => (a.pub || '').startsWith(m)).length]);
    const top = {};
    S.contracts.forEach((k) => { top[k.sup] = (top[k.sup] || 0) + k.sum; });
    const topRows = Object.keys(top).sort((x, y) => top[y] - top[x]);
    set(crumbs([[null, 'Статистика и отчёты']]) + head('Статистика, аналитика и отчёты', 'Данные по закупкам УОГ за 2026 год', '<button class="btn" id="xls">Выгрузить в Excel</button><button class="btn" onclick="window.print()">Печать</button>') +
      '<div class="kpis"><div class="kpi"><div class="v">' + pub.length + '</div><div class="l">Объявлено закупок</div></div>' +
      '<div class="kpi"><div class="v">' + moneyShort(econ) + '</div><div class="l">Экономия по итогам (' + (planned ? (econ / planned * 100).toFixed(1).replace('.', ',') : 0) + '%)</div></div>' +
      '<div class="kpi"><div class="v">' + avgBids + '</div><div class="l">Заявок на одну закупку в среднем</div></div>' +
      '<div class="kpi"><div class="v">' + (allK ? Math.round(domSum / allK * 100) : 0) + '%</div><div class="l">Доля отечественных поставщиков в договорах</div></div></div>' +
      '<div class="grid-half"><div class="panel"><div class="panel-h">Сумма закупок по способам</div><div class="panel-b">' + bars(byMethod, moneyShort) + '</div></div>' +
      '<div class="panel"><div class="panel-h">Закупки по статусам</div><div class="panel-b">' + bars(byStatus, (v) => v + ' шт.') + '</div></div>' +
      '<div class="panel"><div class="panel-h">Публикации по месяцам</div><div class="panel-b">' + bars(months, (v) => v + ' шт.') + '</div></div>' +
      '<div class="panel"><div class="panel-h">Крупнейшие поставщики по сумме договоров</div><div class="tw"><table class="t"><thead><tr><th>Поставщик</th><th>Отеч. производитель</th><th class="num">Договоров</th><th class="num">Сумма, ₸</th></tr></thead><tbody>' +
      topRows.map((sid) => '<tr><td>' + esc(org(sid).name) + '</td><td>' + (org(sid).domestic ? 'Да' : 'Нет') + '</td><td class="num">' + S.contracts.filter((k) => k.sup === sid).length + '</td><td class="num">' + fmtNum(top[sid], 2) + '</td></tr>').join('') +
      '</tbody></table></div></div></div>');
    $('#xls').onclick = () => {
      const rows = [['№ объявления', 'Наименование', 'Способ', 'Сумма', 'Статус', 'Публикация']].concat(pub.map((a) => [a.num, a.title, METHODS[a.method], annSum(a), a.status, fmtDate(a.pub)]));
      const csv = '﻿' + rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(';')).join('\r\n');
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a'); link.href = url; link.download = 'Отчёт по закупкам УОГ.csv'; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      log('Выгружен отчёт по закупкам', 'CSV');
    };
  }

  /* ---------- Вход и регистрация ---------- */
  function vLogin() {
    set(crumbs([[null, 'Вход']]) + '<div style="max-width:520px;margin:20px auto"><div class="panel"><div class="panel-h">Вход на портал</div><div class="panel-b">' +
      '<p style="margin-top:0">Вход выполняется с помощью электронной цифровой подписи (ЭЦП) через NCALayer. Убедитесь, что NCALayer запущен на вашем компьютере.</p>' +
      '<button class="btn primary" id="loginBtn" style="width:100%;padding:10px">Войти через ЭЦП</button>' +
      '<p class="small muted" style="margin-bottom:0">Нет учётной записи? <a href="#/register">Зарегистрируйте организацию</a></p></div></div>' +
      '</div>');
    $('#loginBtn').onclick = () => sign('Аутентификация на портале закупок УОГ', (c) => {
      S.role = c.role; if (c.orgId) S.supOrg = c.orgId; save(); log('Вход в систему (ЭЦП)');
      toast('Добро пожаловать, ' + me().short);
      go(isSup() ? '#/s/bids' : '#/c/ann');
    }, [CERTS.customer, CERTS.admin].concat(activeSuppliers().map((o) => certFor('supplier', o.id))));
  }

  function vRegister() {
    const nr = P.get('t') === 'nr';
    const f = nr
      ? '<div class="field"><label class="req">Страна регистрации</label><select name="country"><option>Российская Федерация</option><option>Республика Беларусь</option><option>Республика Узбекистан</option><option>Кыргызская Республика</option><option>Китайская Народная Республика</option><option>Турецкая Республика</option><option>Другая</option></select></div>' +
        '<div class="field"><label class="req">Регистрационный номер в стране резидентства</label><input name="bin" required></div>' +
        '<div class="field full"><label class="req">Полное наименование организации</label><input name="name" required></div>' +
        '<div class="field"><label class="req">Налоговый номер (ИНН / TIN)</label><input name="tin" required></div>' +
        '<div class="field"><label class="req">Город</label><input name="city" required></div>'
      : '<div class="field"><label class="req">БИН</label><input name="bin" maxlength="12" required placeholder="12 цифр"></div>' +
        '<div class="field"><label class="req">Организационно-правовая форма</label><select name="opf"><option>ТОО</option><option>АО</option><option>ИП</option><option>ПК</option></select></div>' +
        '<div class="field full"><label class="req">Наименование организации</label><input name="name" required></div>' +
        '<div class="field"><label class="req">Город</label><input name="city" required></div>' +
        '<div class="field"><label>Отечественный производитель</label><select name="dom"><option value="0">Нет</option><option value="1">Да, есть сертификат СТ-KZ</option></select></div>';
    set(crumbs([[null, 'Регистрация']]) + head('Регистрация участника', 'Регистрация потенциального поставщика на портале закупок УОГ') +
      '<div class="tabs"><a href="#/register"' + (nr ? '' : ' class="on"') + '>Резидент РК</a><a href="#/register?t=nr"' + (nr ? ' class="on"' : '') + '>Нерезидент РК</a></div>' +
      '<div class="panel" style="max-width:860px"><div class="panel-b"><form id="rf" class="form-grid">' + f +
      '<div class="field full"><label class="req">Юридический адрес</label><input name="addr" required></div>' +
      '<div class="field"><label class="req">Руководитель (ФИО)</label><input name="head" required></div>' +
      '<div class="field"><label class="req">Контактный телефон</label><input name="phone" required placeholder="+7"></div>' +
      '<div class="field"><label class="req">Электронная почта</label><input type="email" name="email" required></div>' +
      '<div class="field"><label>' + (nr ? 'Учредительные документы (с переводом)' : 'Устав и справка о регистрации') + '</label><input type="file" name="files" multiple></div>' +
      '<div class="full"><label class="chk"><input type="checkbox" name="agree" required> <span>Подтверждаю достоверность сведений и согласие с <a href="#/rules">регламентом работы портала</a></span></label>' +
      '<button class="btn primary">Подписать ЭЦП и отправить</button></div></form></div></div>');
    $('#rf').onsubmit = (e) => {
      e.preventDefault();
      const fm = e.target;
      const bad = $$('[required]', fm).find((el) => (el.type === 'checkbox' ? !el.checked : !el.value.trim()));
      if (bad) { bad.focus(); toast('Заполните обязательные поля', true); return; }
      if (!nr && !/^\d{12}$/.test(fm.bin.value.trim())) { fm.bin.focus(); toast('БИН должен состоять из 12 цифр', true); return; }
      sign('Заявление на регистрацию: ' + fm.name.value.trim(), () => {
        const o = { id: uid('s'), name: (nr ? '' : fm.opf.value + ' ') + '«' + fm.name.value.trim().replace(/[«»"]/g, '') + '»', type: 'supplier', bin: nr ? '' : fm.bin.value.trim(), regNum: nr ? fm.bin.value.trim() : '', resident: !nr, country: nr ? fm.country.value : '', city: fm.city.value.trim(), domestic: !nr && fm.dom.value === '1', status: 'На проверке', reg: today() };
        S.orgs.push(o); save();
        log('Регистрация организации (' + (nr ? 'нерезидент' : 'резидент') + ')', o.name);
        modal('Заявление принято', '<p style="margin-top:0">Заявление на регистрацию <b>' + esc(o.name) + '</b> подписано и отправлено.</p><p>Статус: ' + badge('На проверке') + '. После проверки сведений учётная запись будет активирована, уведомление придёт на ' + esc(fm.email.value.trim()) + '.</p>', [{ t: 'Перейти ко входу', cls: 'primary', fn: () => go('#/login') }]);
      });
    };
  }

  /* ---------- Протокол ---------- */
  function vProtocol(id) {
    const a = ann(id);
    if (!a || a.status !== 'Итоги подведены') return vNotFound();
    const bids = annBids(a).filter((b) => b.status !== 'Отозвана');
    const com = S.staff.filter((u) => u.org === 'c1' && /комиссии/.test(u.role));
    set(crumbs([['#/search', 'Объявления о закупках'], ['#/ann/' + a.id, a.num], [null, 'Протокол итогов']]) +
      '<div class="no-print" style="text-align:right;margin-bottom:10px"><button class="btn" onclick="window.print()">Печать / сохранить в PDF</button></div>' +
      '<div class="protocol"><h1>Протокол об итогах закупки</h1><div class="pc">способом «' + METHODS[a.method].toLowerCase() + '» № ' + esc(a.num) + '<br>' + esc(a.title) + '</div>' +
      '<div style="display:flex;justify-content:space-between"><span>г. Уральск</span><span>' + fmtDate(a.results) + '</span></div>' +
      '<p>Заказчик и организатор закупки: <b>' + esc(org(a.customer).name) + '</b>. Сумма, выделенная для закупки: <b>' + money(annSum(a)) + '</b> без НДС.</p>' +
      '<h3>1. Состав закупочной комиссии</h3><table class="t"><tbody>' + com.map((u) => '<tr><td>' + esc(u.name) + '</td><td>' + esc(u.pos) + '</td><td>' + esc(u.role) + '</td></tr>').join('') + '</tbody></table>' +
      '<h3>2. Представленные заявки</h3><table class="t"><thead><tr><th>№</th><th>Участник</th><th>Дата и время подачи</th><th>Отеч. произв.</th><th>Решение</th></tr></thead><tbody>' +
      bids.map((b, i) => '<tr><td>' + (i + 1) + '</td><td>' + esc(org(b.sup).name) + '</td><td>' + fmtDate(b.at) + '</td><td>' + (b.domestic ? 'Да' : 'Нет') + '</td><td>' + (b.status === 'Отклонена' ? 'Отклонена: ' + esc(b.reason || '') : 'Допущена') + '</td></tr>').join('') + '</tbody></table>' +
      '<h3>3. Итоги по лотам</h3><p class="small muted">При сравнении цен к заявкам отечественных производителей применено условное снижение цены на ' + S.settings.domesticDiscount + '%.</p>' +
      a.lots.map((l) => {
        const rows = bids.filter((b) => b.status === 'Допущена' && b.prices[l.id] != null).sort((x, y) => condPrice(x, l.id) - condPrice(y, l.id));
        return '<p style="margin:12px 0 6px"><b>Лот ' + l.n + '. ' + esc(l.name) + '</b> (' + fmtNum(l.qty) + ' ' + esc(l.unit) + ')</p>' +
          (rows.length ? '<table class="t"><thead><tr><th>Место</th><th>Участник</th><th class="num">Цена за ед., ₸</th><th class="num">Условная цена, ₸</th></tr></thead><tbody>' +
            rows.map((b, i) => '<tr' + (a.winners[l.id] === b.id ? ' class="win"' : '') + '><td>' + (i + 1) + (a.winners[l.id] === b.id ? ' — победитель' : '') + '</td><td>' + esc(org(b.sup).name) + '</td><td class="num">' + fmtNum(b.prices[l.id], 2) + '</td><td class="num">' + fmtNum(condPrice(b, l.id), 2) + '</td></tr>').join('') + '</tbody></table>'
            : '<p>Закупка по лоту признана несостоявшейся: нет допущенных заявок.</p>');
      }).join('') +
      '<h3>4. Решение</h3><p>Заключить договоры с победителями по ценам их заявок. Заказчику направить проекты договоров победителям в течение 5 рабочих дней.</p>' +
      '<div class="sig">' + com.map((u) => '<div><span>' + esc(u.role) + '</span><span>' + esc(u.name) + '</span><span class="small muted">Подписано ЭЦП ' + fmtDate(a.results) + '</span></div>').join('') + '</div></div>');
  }

  /* ---------- Жалобы ---------- */
  function vComplaints() {
    const list = isSup() ? S.complaints.filter((c) => c.sup === myOrg()) : S.complaints;
    const st = P.get('status');
    const shown = list.filter((c) => !st || c.status === st).sort((a, b) => b.date.localeCompare(a.date));
    set(crumbs([[null, 'Реестр жалоб']]) + head(isSup() ? 'Мои жалобы' : 'Реестр жалоб', 'Жалобы участников на действия заказчика и закупочной комиссии', isSup() ? '<a class="btn primary" href="#/complaints/new">Подать жалобу</a>' : '') +
      '<div class="tabs">' + ['', 'Зарегистрирована', 'На рассмотрении', 'Удовлетворена', 'Отклонена'].map((x) => '<a href="#/complaints' + (x ? '?status=' + encodeURIComponent(x) : '') + '"' + ((st || '') === x ? ' class="on"' : '') + '>' + (x || 'Все') + ' <span class="cnt">' + list.filter((c) => !x || c.status === x).length + '</span></a>').join('') + '</div>' +
      '<div class="panel">' + (shown.length ? '<div class="tw"><table class="t"><thead><tr><th>№ жалобы</th><th>Дата</th><th>Заявитель</th><th>Закупка</th><th>Предмет</th><th>Статус</th></tr></thead><tbody>' +
        shown.map((c) => '<tr><td class="nw"><a href="#/complaint/' + c.id + '">' + esc(c.num) + '</a></td><td class="nw">' + fmtDate(c.date) + '</td><td>' + esc(org(c.sup).name) + '</td><td class="nw"><a href="#/ann/' + c.ann + '">' + esc(ann(c.ann).num) + '</a></td><td>' + esc(c.subject) + '</td><td>' + badge(c.status) + '</td></tr>').join('') +
        '</tbody></table></div>' : emptyBox('Жалоб нет', 'В этом разделе пока нет жалоб.')) + '</div>');
  }

  function vComplaint(id) {
    const c = S.complaints.find((x) => x.id === id);
    if (!c) return vNotFound();
    const a = ann(c.ann);
    const canReview = S.role === 'admin' && (c.status === 'Зарегистрирована' || c.status === 'На рассмотрении');
    set(crumbs([['#/complaints', 'Реестр жалоб'], [null, c.num]]) + head('Жалоба ' + c.num, badge(c.status) + ' · подана ' + fmtDate(c.date),
      canReview ? (c.status === 'Зарегистрирована' ? '<button class="btn primary" id="take">Принять к рассмотрению</button>' : '<button class="btn primary" id="decide">Вынести решение</button>') : '') +
      '<div class="panel"><div class="panel-b"><div class="dl">' +
      '<div>Заявитель</div><div>' + esc(org(c.sup).name) + '</div>' +
      '<div>Закупка</div><div><a href="#/ann/' + a.id + '">' + esc(a.num) + '</a> — ' + esc(a.title) + '</div>' +
      '<div>Предмет обжалования</div><div>' + esc(c.subject) + '</div>' +
      '<div>Текст жалобы</div><div>' + esc(c.text) + '</div>' +
      '<div>Решение</div><div>' + (c.decision ? esc(c.decision) + '<br><span class="muted small">' + fmtDate(c.decided) + '</span>' : '<span class="muted">Решение ещё не принято. Срок рассмотрения — 10 рабочих дней.</span>') + '</div>' +
      '</div></div></div>');
    const t = $('#take');
    if (t) t.onclick = () => { c.status = 'На рассмотрении'; log('Жалоба принята к рассмотрению', c.num); toast('Жалоба принята к рассмотрению'); render(); };
    const d = $('#decide');
    if (d) d.onclick = () => formModal('Решение по жалобе ' + c.num,
      '<div class="field"><label class="req">Решение</label><select name="res"><option value="Удовлетворена">Удовлетворить жалобу</option><option value="Отклонена">Отклонить жалобу</option></select></div>' +
      '<div class="field"><label class="req">Обоснование</label><textarea name="text" required></textarea></div>', 'Подписать ЭЦП', (dt) => {
        sign('Решение по жалобе ' + c.num, () => { c.status = dt.res; c.decision = dt.text; c.decided = today(); log('Вынесено решение по жалобе: ' + dt.res.toLowerCase(), c.num); toast('Решение по жалобе сохранено'); render(); });
      });
  }

  function vComplaintNew() {
    const pre = P.get('ann');
    const list = publicAnns().filter((a) => a.status !== 'Черновик');
    set(crumbs([['#/complaints', 'Жалобы'], [null, 'Новая жалоба']]) + head('Подача жалобы', 'Жалоба на действия (бездействие) заказчика или закупочной комиссии') +
      '<div class="panel" style="max-width:820px"><div class="panel-b"><form id="cf">' +
      '<div class="field"><label class="req">Закупка</label><select name="ann" required><option value="">Выберите объявление</option>' + list.map((a) => '<option value="' + a.id + '"' + (pre === a.id ? ' selected' : '') + '>' + esc(a.num + ' — ' + a.title) + '</option>').join('') + '</select></div>' +
      '<div class="field"><label class="req">Предмет обжалования</label><select name="subject"><option>Положения документации</option><option>Действия закупочной комиссии</option><option>Итоги закупки</option><option>Отмена закупки</option><option>Иное</option></select></div>' +
      '<div class="field"><label class="req">Суть жалобы и требования</label><textarea name="text" required style="min-height:140px"></textarea></div>' +
      '<div class="field"><label>Подтверждающие документы</label><input type="file" name="files" multiple></div>' +
      '<button class="btn primary">Подписать ЭЦП и подать</button></form></div></div>');
    $('#cf').onsubmit = (e) => {
      e.preventDefault();
      const f = e.target;
      if (!f.ann.value || !f.text.value.trim()) { toast('Заполните обязательные поля', true); return; }
      const nextN = Math.max.apply(null, S.complaints.map((c) => +c.num.slice(-4))) + 1;
      sign('Жалоба по закупке ' + ann(f.ann.value).num, () => {
        const c = { id: uid('cm'), num: 'Ж-2026-' + pad(nextN, 4), ann: f.ann.value, sup: myOrg(), date: today(), subject: f.subject.value, text: f.text.value.trim(), status: 'Зарегистрирована', decision: null, decided: null };
        S.complaints.push(c); log('Подана жалоба', c.num); toast('Жалоба ' + c.num + ' зарегистрирована');
        go('#/complaint/' + c.id);
      });
    };
  }

  /* ================= КАБИНЕТ ЗАКАЗЧИКА ================= */

  function vCPlans() {
    const year = P.get('year') || '2026';
    const list = S.plans.filter((p) => String(p.year) === year);
    set(crumbs([[null, 'Планы закупок']]) + head('План закупок УОГ на ' + year + ' год', 'Пунктов: ' + list.length + ' · сумма: ' + money(list.reduce((s, p) => s + p.qty * p.price, 0)),
      '<a class="btn' + (year === '2026' ? ' primary' : '') + '" href="#/c/plans?year=2026">2026</a><a class="btn' + (year === '2027' ? ' primary' : '') + '" href="#/c/plans?year=2027">2027</a><button class="btn primary" id="addPlan">+ Добавить пункт плана</button>') +
      '<div class="panel">' + plansTable(list, true) + '</div>');
    const fields = (p) => '<div class="form-grid">' +
      (p ? '' : '<div class="field full"><label class="req">Наименование товара, работы, услуги</label><input name="name" required></div>' +
        '<div class="field"><label class="req">Способ закупки</label><select name="method">' + methodOpts('tender') + '</select></div>' +
        '<div class="field"><label class="req">Единица измерения</label><input name="unit" required value="шт."></div>') +
      '<div class="field"><label class="req">Количество</label><input type="number" name="qty" required value="' + (p ? p.qty : '') + '"></div>' +
      '<div class="field"><label class="req">Цена за единицу, ₸</label><input type="number" step="0.01" name="price" required value="' + (p ? p.price : '') + '"></div>' +
      '<div class="field"><label class="req">Срок закупки (месяц)</label><select name="month">' + ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'].map((m) => '<option' + (p && p.month === m ? ' selected' : '') + '>' + m + '</option>').join('') + '</select></div>' +
      (p ? '<div class="field full"><label class="req">Основание корректировки</label><textarea name="reason" required></textarea></div>' : '') + '</div>';
    $('#addPlan').onclick = () => formModal('Новый пункт плана закупок', fields(null), 'Подписать ЭЦП и добавить', (d) => {
      if (!(+d.qty > 0) || !(+d.price > 0)) { toast('Количество и цена должны быть больше нуля', true); return false; }
      const yr = +year;
      const maxN = Math.max.apply(null, S.plans.filter((p) => p.year === yr).map((p) => +p.num.slice(-4)).concat([0]));
      sign('Пункт плана закупок: ' + d.name, () => {
        const p = { id: uid('p'), num: 'ПП-' + yr + '-' + pad(maxN + 1, 4), year: yr, name: d.name, method: d.method, unit: d.unit, qty: +d.qty, price: +d.price, month: d.month, status: 'Утверждён', ver: 1, hist: [] };
        S.plans.push(p); log('Добавлен пункт плана закупок', p.num); toast('Пункт ' + p.num + ' добавлен в план'); render();
      });
    });
    $$('[data-edit]').forEach((b) => { b.onclick = () => {
      const p = S.plans.find((x) => x.id === b.dataset.edit);
      formModal('Корректировка пункта ' + p.num, '<p class="small muted" style="margin-top:0">' + esc(p.name) + ' · текущая версия ' + p.ver + '</p>' + fields(p), 'Подписать ЭЦП и сохранить', (d) => {
        sign('Корректировка плана: ' + p.num, () => {
          p.hist.push({ ver: p.ver, date: today(), reason: d.reason });
          p.ver += 1; p.qty = +d.qty; p.price = +d.price; p.month = d.month;
          if (p.status === 'Корректировка') p.status = 'Утверждён';
          log('Корректировка пункта плана (версия ' + p.ver + ')', p.num); toast('Пункт ' + p.num + ' скорректирован, версия ' + p.ver); render();
        });
      });
    }; });
  }

  function vCAnns() {
    const st = P.get('status') || '';
    const all = S.anns.filter((a) => a.customer === 'c1').sort((a, b) => (b.pub || '9999').localeCompare(a.pub || '9999'));
    const list = all.filter((a) => !st || a.status === st);
    set(crumbs([[null, 'Мои объявления']]) + head('Объявления о закупках', 'Все закупки УОГ, включая черновики', '<a class="btn primary" href="#/c/new">+ Создать объявление</a>') +
      '<div class="tabs">' + ['', 'Черновик', 'Приём заявок', 'Рассмотрение', 'Итоги подведены', 'Отменено'].map((x) => '<a href="#/c/ann' + (x ? '?status=' + encodeURIComponent(x) : '') + '"' + (st === x ? ' class="on"' : '') + '>' + (x ? sl(x) : 'Все') + ' <span class="cnt">' + all.filter((a) => !x || a.status === x).length + '</span></a>').join('') + '</div>' +
      '<div class="panel">' + annTable(list, { manage: true }) + '</div>');
  }

  function vCNew() {
    const plan = S.plans.find((p) => p.id === P.get('plan'));
    const lotRow = (l) => '<tr><td><input name="ln" value="' + esc(l ? l.name : '') + '" placeholder="Наименование лота"></td><td style="width:110px"><input name="lu" value="' + esc(l ? l.unit : 'шт.') + '"></td><td style="width:120px"><input type="number" name="lq" value="' + (l ? l.qty : '') + '"></td><td style="width:150px"><input type="number" step="0.01" name="lp" value="' + (l ? l.price : '') + '"></td><td class="num lsum" style="width:150px">—</td><td style="width:90px;text-align:center"><input type="checkbox" name="ld" title="Квота: только отечественные производители"></td><td style="width:40px"><button type="button" class="btn sm danger rm" title="Удалить лот">×</button></td></tr>';
    const t = today();
    set(crumbs([['#/c/ann', 'Мои объявления'], [null, 'Новое объявление']]) + head('Создание объявления о закупке', plan ? 'На основании пункта плана ' + esc(plan.num) : '') +
      '<form id="nf"><div class="panel"><div class="panel-h">1. Общие сведения</div><div class="panel-b form-grid">' +
      '<div class="field full"><label class="req">Наименование закупки</label><input name="title" required value="' + esc(plan ? plan.name : '') + '"></div>' +
      '<div class="field"><label class="req">Способ закупки</label><select name="method">' + methodOpts(plan ? plan.method : 'tender') + '</select></div>' +
      '<div class="field"><label class="req">Предмет закупки</label><select name="subject"><option>Товар</option><option>Работа</option><option>Услуга</option></select></div>' +
      '<div class="field"><label>Пункт плана закупок</label><select name="plan"><option value="">— не выбран —</option>' + S.plans.filter((p) => p.status !== 'Исполнен').map((p) => '<option value="' + p.id + '"' + (plan && plan.id === p.id ? ' selected' : '') + '>' + esc(p.num + ' — ' + p.name) + '</option>').join('') + '</select></div>' +
      '<div class="field"><label class="req">Начало приёма заявок</label><input type="date" name="start" value="' + t + '" required></div>' +
      '<div class="field"><label class="req">Окончание приёма заявок</label><input type="date" name="end" value="' + addDays(t, 15) + '" required><span class="hint">Для тендера — не менее 15 календарных дней</span></div>' +
      '<div class="field"><label class="req">Место поставки</label><input name="place" value="ЗКО, месторождение Рожковское" required></div>' +
      '<div class="field"><label class="req">Срок поставки / оказания услуг</label><input name="term" value="В течение 30 календарных дней с даты заключения договора" required></div>' +
      '</div></div>' +
      '<div class="panel"><div class="panel-h">2. Лоты<span class="r"><button type="button" class="btn sm" id="addLot">+ Добавить лот</button></span></div><div class="tw"><table class="t" id="lots"><thead><tr><th>Наименование</th><th>Ед. изм.</th><th>Количество</th><th>Цена за ед., ₸</th><th class="num">Сумма, ₸</th><th title="Только отечественные производители">Квота</th><th></th></tr></thead><tbody>' +
      lotRow(plan ? { name: plan.name, unit: plan.unit, qty: plan.qty, price: plan.price } : null) + '</tbody><tfoot><tr><td colspan="4">Итого</td><td class="num" id="ltot">—</td><td></td><td></td></tr></tfoot></table></div></div>' +
      '<div class="panel"><div class="panel-h">3. Документация</div><div class="panel-b"><div class="field"><label>Техническая спецификация, проект договора, квалификационные требования</label><input type="file" name="docs" multiple></div><div class="hint">Если файлы не выбраны, к объявлению будет приложен типовой комплект документации.</div></div></div>' +
      '<div class="actions"><button type="button" class="btn" id="saveDraft">Сохранить черновик</button><button class="btn primary">Подписать ЭЦП и опубликовать</button><a class="btn" href="#/c/ann">Отмена</a></div></form>');
    const tb = $('#lots tbody');
    const recalc = () => {
      let tot = 0;
      $$('tr', tb).forEach((tr) => { const q = +$('[name=lq]', tr).value, p = +$('[name=lp]', tr).value; const s = q * p; tot += s || 0; $('.lsum', tr).textContent = s ? fmtNum(s, 2) : '—'; });
      $('#ltot').textContent = tot ? fmtNum(tot, 2) : '—';
    };
    const bindRows = () => { $$('.rm', tb).forEach((b) => { b.onclick = () => { if ($$('tr', tb).length > 1) { b.closest('tr').remove(); recalc(); } else toast('Должен остаться хотя бы один лот', true); }; }); };
    tb.oninput = recalc;
    $('#addLot').onclick = () => { tb.insertAdjacentHTML('beforeend', lotRow(null)); bindRows(); };
    bindRows(); recalc();
    const collect = (publish) => {
      const f = $('#nf');
      const lots = $$('tr', tb).map((tr) => ({ name: $('[name=ln]', tr).value.trim(), unit: $('[name=lu]', tr).value.trim() || 'шт.', qty: +$('[name=lq]', tr).value, price: +$('[name=lp]', tr).value, dom: $('[name=ld]', tr).checked }));
      if (!f.title.value.trim()) { f.title.focus(); toast('Укажите наименование закупки', true); return null; }
      if (lots.some((l) => !l.name || !(l.qty > 0) || !(l.price > 0))) { toast('Заполните наименование, количество и цену для каждого лота', true); return null; }
      if (publish && f.end.value <= f.start.value) { toast('Дата окончания приёма должна быть позже даты начала', true); return null; }
      if (publish && f.method.value === 'tender' && f.end.value < addDays(f.start.value, 15)) { toast('Для открытого тендера срок приёма заявок — не менее 15 календарных дней', true); return null; }
      const maxN = Math.max.apply(null, S.anns.map((a) => +a.num.slice(-4)));
      const id = uid('a');
      const docs = Array.from(f.docs.files).map((x) => x.name);
      return {
        id, num: 'ЗК-2026-' + pad(maxN + 1, 4), title: f.title.value.trim(), method: f.method.value, subject: f.subject.value, status: 'Черновик', plan: f.plan.value || null, customer: 'c1',
        pub: null, start: f.start.value, end: f.end.value, place: f.place.value.trim(), term: f.term.value.trim(),
        docs: docs.length ? docs : (f.method.value === 'tender' ? ['Тендерная документация.pdf'] : []).concat(['Техническая спецификация.pdf', 'Проект договора.pdf', 'Квалификационные требования.pdf']),
        amend: [], winners: {}, results: null, cancelReason: null,
        lots: lots.map((l, i) => Object.assign({ id: id + '-' + (i + 1), n: i + 1 }, l))
      };
    };
    $('#saveDraft').onclick = () => { const a = collect(false); if (!a) return; S.anns.push(a); log('Создан черновик объявления', a.num); toast('Черновик ' + a.num + ' сохранён'); go('#/c/ann/' + a.id); };
    $('#nf').onsubmit = (e) => {
      e.preventDefault();
      const a = collect(true); if (!a) return;
      sign('Объявление о закупке ' + a.num, () => {
        a.pub = today(); a.status = a.start > today() ? 'Опубликовано' : 'Приём заявок';
        const pl = S.plans.find((x) => x.id === a.plan); if (pl && pl.status === 'Утверждён') pl.status = 'Исполняется';
        S.anns.push(a); log('Опубликовано объявление', a.num); toast('Объявление ' + a.num + ' опубликовано'); go('#/c/ann/' + a.id);
      });
    };
  }

  function vCAnn(id) {
    const a = ann(id);
    if (!a) return vNotFound();
    const bids = annBids(a).filter((b) => b.status !== 'Отозвана');
    const opened = ['Рассмотрение', 'Итоги подведены'].includes(a.status);
    let acts = '';
    if (a.status === 'Черновик') acts += '<button class="btn primary" id="pub">Подписать и опубликовать</button>';
    if (a.status === 'Опубликовано') acts += '<button class="btn primary" id="startRecv">Начать приём заявок</button>';
    if (a.status === 'Приём заявок') acts += '<button class="btn" id="amend">Внести изменения</button><button class="btn primary" id="open">Завершить приём и вскрыть заявки</button>';
    if (a.status === 'Рассмотрение') acts += '<button class="btn primary" id="results">Подвести итоги</button>';
    if (a.status === 'Итоги подведены') acts += '<a class="btn" href="#/protocol/' + a.id + '">Протокол итогов</a><button class="btn" id="revise">Пересмотр итогов</button>';
    if (!['Итоги подведены', 'Отменено'].includes(a.status)) acts += '<button class="btn danger" id="cancel">Отменить закупку</button>';
    acts += '<a class="btn" href="#/ann/' + a.id + '">Публичная карточка</a>';

    let bidsBlock = '';
    if (a.status === 'Приём заявок' || a.status === 'Опубликовано') {
      bidsBlock = '<div class="panel"><div class="panel-h">Заявки</div><div class="panel-b">' + (a.status === 'Опубликовано' ? 'Приём заявок откроется автоматически ' + fmtDate(a.start) + ' в 09:00.' : 'Приём заявок завершится автоматически ' + fmtDate(a.end) + ' в 18:00, после чего заявки будут вскрыты и станут доступны комиссии.') + '</div></div>';
    } else if (opened) {
      bidsBlock = '<div class="panel"><div class="panel-h">Рассмотрение заявок <span class="muted" style="font-weight:400">(' + bids.length + ')</span></div>' + (bids.length ? '<div class="tw"><table class="t bids-t"><thead><tr><th>Участник</th><th class="num">Сумма заявки, ₸</th><th>Обеспечение</th><th>Статус</th>' + (a.status === 'Рассмотрение' ? '<th>Решение комиссии</th>' : '') + '</tr></thead><tbody>' +
        bids.map((b) => '<tr><td><b>' + esc(org(b.sup).name) + '</b><div class="small muted">Подана ' + fmtDate(b.at) + ' · ' + b.docs.length + ' файл(ов)</div><div class="tags">' + (b.domestic ? '<span class="tag">СТ-KZ</span>' : '') + (org(b.sup).resident === false ? '<span class="tag">нерезидент</span>' : '') + '</div>' +
          (a.status === 'Рассмотрение' ? '<a href="#" class="small" data-chk="' + b.id + '">Проверить по реестрам</a>' : '') + '</td>' +
          '<td class="num"><b>' + fmtNum(bidTotal(b), 2) + '</b></td><td class="small">' + (b.security ? esc(b.security.type) : (a.method === 'tender' ? '<b>Не представлено</b>' : 'Не требуется')) + '</td><td>' + badge(b.status) + (b.reason ? '<div class="small muted">' + esc(b.reason) + '</div>' : '') + '</td>' +
          (a.status === 'Рассмотрение' ? '<td class="nw"><div class="act-col"><button class="btn sm' + (b.status === 'Допущена' ? ' on' : '') + '" data-ok="' + b.id + '">Допустить</button><button class="btn sm' + (b.status === 'Отклонена' ? ' on' : '') + '" data-no="' + b.id + '">Отклонить</button></div></td>' : '') + '</tr>').join('') +
        '</tbody></table></div>' : '<div class="panel-b">Заявок не поступило. Закупка будет признана несостоявшейся.</div>') + '</div>' +
        '<div class="panel"><div class="panel-h">Сравнение ценовых предложений по лотам<span class="r small muted">Условное снижение для отечественных производителей: ' + S.settings.domesticDiscount + '%</span></div><div class="tw"><table class="t"><thead><tr><th>Лот</th><th>Участник</th><th class="num">Цена за ед., ₸</th><th class="num">Условная цена, ₸</th><th class="num">Отклонение от плановой</th><th>Статус</th></tr></thead><tbody>' +
        a.lots.map((l) => {
          const rows = bids.filter((b) => b.prices[l.id] != null).sort((x, y) => condPrice(x, l.id) - condPrice(y, l.id));
          if (!rows.length) return '<tr><td>' + l.n + '. ' + esc(l.name) + '</td><td colspan="5" class="muted">Заявок по лоту нет</td></tr>';
          return rows.map((b, i) => '<tr' + (a.winners[l.id] === b.id ? ' class="win"' : '') + '>' + (i === 0 ? '<td rowspan="' + rows.length + '">' + l.n + '. ' + esc(l.name) + '<div class="small muted">план: ' + fmtNum(l.price, 2) + ' ₸</div></td>' : '') +
            '<td>' + esc(org(b.sup).name) + (b.domestic ? ' <span class="badge t-act">СТ-KZ</span>' : '') + '</td><td class="num">' + fmtNum(b.prices[l.id], 2) + '</td><td class="num">' + fmtNum(condPrice(b, l.id), 2) + '</td><td class="num">' + ((b.prices[l.id] / l.price - 1) * 100).toFixed(1).replace('.', ',') + '%</td><td>' + (a.winners[l.id] === b.id ? badge('Победитель') : badge(b.status)) + '</td></tr>').join('');
        }).join('') + '</tbody></table></div></div>';
    }

    let contractsBlock = '';
    if (a.status === 'Итоги подведены') {
      contractsBlock = '<div class="panel"><div class="panel-h">Договоры по итогам</div><div class="tw"><table class="t"><thead><tr><th>Лот</th><th>Победитель</th><th class="num">Сумма, ₸</th><th>Договор</th></tr></thead><tbody>' +
        a.lots.map((l) => {
          const b = S.bids.find((x) => x.id === a.winners[l.id]);
          if (!b) return '<tr><td>' + l.n + '. ' + esc(l.name) + '</td><td colspan="3" class="muted">Лот не состоялся</td></tr>';
          const k = S.contracts.find((x) => x.lot === l.id);
          return '<tr><td>' + l.n + '. ' + esc(l.name) + '</td><td>' + esc(org(b.sup).name) + '</td><td class="num">' + fmtNum(b.prices[l.id] * l.qty, 2) + '</td><td>' + (k ? '<a href="#/contract/' + k.id + '">' + esc(k.num) + '</a> ' + badge(k.status) : '<button class="btn sm primary" data-mk="' + l.id + '">Сформировать договор</button>') + '</td></tr>';
        }).join('') + '</tbody></table></div></div>';
    }

    set(crumbs([['#/c/ann', 'Мои объявления'], [null, a.num]]) + head(a.title, esc(a.num) + ' · ' + METHODS[a.method] + ' · ' + badge(onAppeal(a) ? 'На обжаловании' : a.status), acts) + stepper(a) +
      (onAppeal(a) ? '<div class="note warn">По закупке есть нерассмотренная жалоба (<a href="#/complaints">реестр жалоб</a>). Вскрытие заявок и подведение итогов приостановлены до решения.</div>' : '') +
      '<div class="grid2"><div>' + bidsBlock + contractsBlock +
      '<div class="panel"><div class="panel-h">Лоты</div><div class="tw"><table class="t"><thead><tr><th>№</th><th>Наименование</th><th class="num">Кол-во</th><th>Ед.</th><th class="num">Цена за ед., ₸</th><th class="num">Сумма, ₸</th></tr></thead><tbody>' +
      a.lots.map((l) => '<tr><td>' + l.n + '</td><td>' + esc(l.name) + '</td><td class="num">' + fmtNum(l.qty) + '</td><td>' + esc(l.unit) + '</td><td class="num">' + fmtNum(l.price, 2) + '</td><td class="num">' + fmtNum(l.qty * l.price, 2) + '</td></tr>').join('') +
      '</tbody><tfoot><tr><td colspan="5">Итого</td><td class="num">' + fmtNum(annSum(a), 2) + '</td></tr></tfoot></table></div></div></div>' +
      '<aside><div class="panel"><div class="panel-h">Сроки</div><div class="panel-b"><div class="dl" style="grid-template-columns:1fr 1fr"><div>Публикация</div><div>' + fmtDate(a.pub) + '</div><div>Начало приёма</div><div>' + fmtDate(a.start) + '</div><div>Окончание приёма</div><div>' + fmtDate(a.end) + '</div><div>Итоги</div><div>' + fmtDate(a.results) + '</div></div></div></div>' +
      '<div class="panel"><div class="panel-h">Документация</div><div class="panel-b">' + fileList(a.docs) + '</div></div>' +
      '<div class="panel"><div class="panel-h">Поправки</div><div class="panel-b">' + (a.amend.length ? a.amend.map((x) => '<div class="small" style="margin-bottom:8px"><b>' + fmtDate(x.date) + '</b><br>' + esc(x.text) + '</div>').join('') : '<div class="muted small">Поправок нет</div>') + '</div></div></aside></div>');
    bindDocs();

    const on = (sel, fn) => { const el = $(sel); if (el) el.onclick = fn; };
    on('#pub', () => sign('Объявление о закупке ' + a.num, () => {
      a.pub = today(); if (!a.start || a.start < today()) a.start = today(); if (!a.end || a.end <= a.start) a.end = addDays(a.start, 10);
      a.status = a.start > today() ? 'Опубликовано' : 'Приём заявок'; log('Опубликовано объявление', a.num); toast('Объявление опубликовано'); render();
    }));
    on('#startRecv', () => { a.status = 'Приём заявок'; a.start = today(); log('Начат приём заявок', a.num); toast('Приём заявок открыт'); render(); });
    on('#amend', () => formModal('Внесение изменений в документацию', '<div class="field"><label class="req">Содержание изменений</label><textarea name="text" required></textarea></div>' +
      '<div class="field"><label>Новая дата окончания приёма заявок</label><input type="date" name="end" value="' + a.end + '"></div><div class="field"><label>Изменённые документы</label><input type="file" name="files" multiple></div>', 'Подписать ЭЦП', (d) => {
      sign('Изменения в документацию ' + a.num, () => {
        const extra = d.end && d.end !== a.end ? ' Срок окончания приёма заявок продлён до ' + fmtDate(d.end) + '.' : '';
        if (d.end) a.end = d.end;
        a.amend.push({ date: today(), text: d.text + extra });
        (d.files || []).forEach((n) => a.docs.push(n));
        log('Внесены изменения в документацию', a.num); toast('Изменения опубликованы'); render();
      });
    }));
    on('#open', () => onAppeal(a) ? toast('Процедура приостановлена: по закупке есть нерассмотренная жалоба', true) : confirmBox('Завершение приёма и вскрытие заявок', 'Приём заявок по закупке ' + esc(a.num) + ' будет завершён, комиссия получит доступ к поданным заявкам.', 'Вскрыть заявки', () => {
      a.status = 'Рассмотрение'; log('Вскрыты заявки', a.num); toast('Заявки вскрыты: ' + bids.length); render();
    }));
    on('#results', () => {
      if (onAppeal(a)) { toast('Процедура приостановлена: по закупке есть нерассмотренная жалоба', true); return; }
      const pending = bids.filter((b) => b.status === 'Подана');
      if (pending.length) { toast('Сначала рассмотрите все заявки: осталось ' + pending.length, true); return; }
      sign('Протокол об итогах закупки ' + a.num, () => {
        a.winners = {};
        a.lots.forEach((l) => {
          const c = bids.filter((b) => b.status === 'Допущена' && b.prices[l.id] != null).sort((x, y) => condPrice(x, l.id) - condPrice(y, l.id));
          if (c.length) a.winners[l.id] = c[0].id;
        });
        a.status = 'Итоги подведены'; a.results = today();
        log('Подведены итоги, сформирован протокол', a.num); toast('Итоги подведены, протокол сформирован'); render();
      });
    });
    on('#revise', () => formModal('Пересмотр итогов', '<p class="small muted" style="margin-top:0">Итоги будут аннулированы, закупка вернётся на стадию рассмотрения заявок.</p><div class="field"><label class="req">Основание пересмотра</label><textarea name="reason" required placeholder="Например, решение по жалобе Ж-2026-0021"></textarea></div>', 'Подписать ЭЦП', (d) => {
      if (S.contracts.some((k) => k.ann === a.id && k.status !== 'На подписании')) { toast('Нельзя пересмотреть итоги: по закупке есть подписанные договоры', true); return false; }
      sign('Решение о пересмотре итогов ' + a.num, () => {
        S.contracts = S.contracts.filter((k) => k.ann !== a.id);
        a.winners = {}; a.results = null; a.status = 'Рассмотрение';
        a.amend.push({ date: today(), text: 'Итоги пересмотрены. Основание: ' + d.reason });
        log('Пересмотр итогов закупки', a.num); toast('Итоги аннулированы, закупка возвращена на рассмотрение'); render();
      });
    }));
    on('#cancel', () => formModal('Отмена закупки ' + a.num, '<div class="field"><label class="req">Причина отмены</label><select name="r"><option>Изменение потребности заказчика</option><option>Сокращение финансирования</option><option>Решение по жалобе участника</option><option>Иное</option></select></div><div class="field"><label class="req">Обоснование</label><textarea name="text" required></textarea></div>', 'Подписать ЭЦП и отменить', (d) => {
      sign('Решение об отмене закупки ' + a.num, () => { a.status = 'Отменено'; a.cancelReason = d.r + ': ' + d.text; log('Закупка отменена', a.num); toast('Закупка отменена'); render(); });
    }));
    $$('[data-ok]').forEach((b) => { b.onclick = () => { const x = S.bids.find((y) => y.id === b.dataset.ok); x.status = 'Допущена'; x.reason = null; log('Заявка допущена: ' + org(x.sup).name, a.num); render(); }; });
    $$('[data-no]').forEach((b) => { b.onclick = () => {
      const x = S.bids.find((y) => y.id === b.dataset.no);
      formModal('Отклонение заявки', '<p class="small muted" style="margin-top:0">' + esc(org(x.sup).name) + '</p><div class="field"><label class="req">Основание отклонения</label><select name="r"><option>Не представлено обеспечение заявки</option><option>Несоответствие квалификационным требованиям</option><option>Несоответствие технической спецификации</option><option>Участник значится в реестре недобросовестных участников</option><option>Иное</option></select></div>', 'Отклонить', (d) => {
        x.status = 'Отклонена'; x.reason = d.r; log('Заявка отклонена: ' + org(x.sup).name, a.num); render();
      });
    }; });
    $$('[data-chk]').forEach((b) => { b.onclick = (e) => { if (e) e.preventDefault(); checkRegistries(S.bids.find((y) => y.id === b.dataset.chk)); }; });
    $$('[data-mk]').forEach((b) => { b.onclick = () => {
      const l = a.lots.find((x) => x.id === b.dataset.mk);
      const bid = S.bids.find((x) => x.id === a.winners[l.id]);
      const maxN = Math.max.apply(null, S.contracts.map((k) => +k.num.slice(-4)).concat([400]));
      const k = { id: uid('k'), num: 'Д-2026-' + pad(maxN + 1, 4), ann: a.id, lot: l.id, sup: bid.sup, bid: bid.id, sum: bid.prices[l.id] * l.qty, date: today(), status: 'На подписании', signC: null, signS: null, term: 'до 31.12.2027', acts: [] };
      S.contracts.push(k); log('Сформирован проект договора', k.num); toast('Проект договора ' + k.num + ' сформирован'); go('#/contract/' + k.id);
    }; });
  }

  /* Проверка участника по внешним реестрам (собственный реестр НПП исключён из объёма) */
  function checkRegistries(b) {
    const o = org(b.sup);
    const m = modal('Проверка по внешним реестрам', '<p class="small muted" style="margin-top:0">' + esc(o.name) + (o.bin ? ', БИН ' + esc(o.bin) : ', рег. № ' + esc(o.regNum || '')) + '</p><div class="ncal"><div class="spin"></div>Запрос к внешним источникам…</div>', [{ t: 'Закрыть' }]);
    setTimeout(() => {
      const body = $('.modal-b', m); if (!body) return;
      const nr = o.resident === false;
      const row = (src, res, ok) => '<tr><td>' + src + '</td><td>' + (ok ? '<span class="badge t-act">' + res + '</span>' : '<span class="badge t-done">' + res + '</span>') + '</td></tr>';
      body.innerHTML = '<p class="small muted" style="margin-top:0">' + esc(o.name) + '</p><table class="t"><thead><tr><th>Реестр</th><th>Результат</th></tr></thead><tbody>' +
        row('Реестр недобросовестных участников государственных закупок', nr ? 'Нет сведений (нерезидент)' : 'Не значится', !nr) +
        row('Реестр ненадёжных потенциальных поставщиков (внешний)', nr ? 'Нет сведений (нерезидент)' : 'Не значится', !nr) +
        '</tbody></table><p class="hint">Проверено ' + fmtDate(nowStr()) + '.</p>';
      log('Проверка по внешним реестрам: ' + o.name, ann(b.ann).num);
    }, 900);
  }

  /* ---------- Договоры ---------- */
  function contractsTable(list) {
    if (!list.length) return emptyBox('Договоров нет', 'Договоры появятся после подведения итогов закупок.');
    return '<div class="tw"><table class="t"><thead><tr><th>№ договора</th><th>Предмет</th><th>Поставщик</th><th class="num">Сумма, ₸</th><th>Дата</th><th>Статус</th><th>Исполнение</th></tr></thead><tbody>' +
      list.map((k) => { const p = execPct(k);
        return '<tr><td class="nw"><a href="#/contract/' + k.id + '">' + esc(k.num) + '</a></td><td>' + esc(lotById(k.lot).name) + '<div class="small muted">' + esc(ann(k.ann).num) + '</div></td><td>' + esc(org(k.sup).name) + '</td><td class="num">' + fmtNum(k.sum, 2) + '</td><td class="nw">' + fmtDate(k.date) + '</td><td>' + badge(k.status) + '</td><td class="nw"><div class="progress" title="' + p + '%"><i style="width:' + p + '%"></i></div><span class="small muted">' + p + '%</span></td></tr>'; }).join('') +
      '</tbody></table></div>';
  }
  const execPct = (k) => Math.min(100, Math.round(k.acts.reduce((s, x) => s + x.sum, 0) / k.sum * 100));

  function vContracts() {
    const list = (isSup() ? S.contracts.filter((k) => k.sup === myOrg()) : S.contracts).slice().sort((a, b) => b.date.localeCompare(a.date));
    const st = P.get('status') || '';
    const shown = list.filter((k) => !st || k.status === st);
    set(crumbs([[null, 'Договоры']]) + head(isSup() ? 'Мои договоры' : 'Реестр договоров и контроль исполнения', isSup() ? '' : 'Доступно только сотрудникам УОГ') +
      '<div class="tabs">' + ['', 'На подписании', 'Действует', 'Исполнен'].map((x) => '<a href="#/contracts' + (x ? '?status=' + encodeURIComponent(x) : '') + '"' + (st === x ? ' class="on"' : '') + '>' + (x || 'Все') + ' <span class="cnt">' + list.filter((k) => !x || k.status === x).length + '</span></a>').join('') + '</div>' +
      '<div class="panel">' + contractsTable(shown) + '</div>');
  }

  function vContract(id) {
    const k = S.contracts.find((x) => x.id === id);
    if (!k || (isSup() && k.sup !== myOrg())) return vNotFound();
    const a = ann(k.ann), l = lotById(k.lot), b = S.bids.find((x) => x.id === k.bid);
    const p = execPct(k), paid = k.acts.reduce((s, x) => s + x.sum, 0);
    let acts = '';
    if (k.status === 'На подписании' && isCust() && !k.signC) acts += '<button class="btn primary" id="signC">Подписать ЭЦП (заказчик)</button>';
    if (k.status === 'На подписании' && isSup() && k.signC && !k.signS) acts += '<button class="btn primary" id="signS">Подписать ЭЦП (поставщик)</button>';
    if (k.status === 'Действует' && isCust()) acts += '<button class="btn primary" id="addAct">+ Акт исполнения</button>';
    acts += '<button class="btn" id="pdf">Печатная форма договора</button>';
    const sigRow = (who, name, d) => '<div>' + who + '</div><div>' + (d ? '✓ ' + esc(name) + ' — подписано ЭЦП ' + fmtDate(d) : '<span class="muted">Ожидает подписания: ' + esc(name) + '</span>') + '</div>';
    set(crumbs([['#/contracts', 'Договоры'], [null, k.num]]) + head('Договор ' + k.num, badge(k.status) + ' · ' + esc(l.name), acts) +
      (k.status === 'На подписании' ? '<div class="note warn">Договор вступит в силу после подписания ЭЦП обеими сторонами. ' + (!k.signC ? 'Первым подписывает заказчик.' : 'Ожидается подпись поставщика.') + '</div>' : '') +
      '<div class="grid2"><div><div class="panel"><div class="panel-h">Сведения о договоре</div><div class="panel-b"><div class="dl">' +
      '<div>Заказчик</div><div>' + esc(org('c1').name) + '</div>' +
      '<div>Поставщик</div><div>' + esc(org(k.sup).name) + (org(k.sup).bin ? ', БИН ' + esc(org(k.sup).bin) : '') + '</div>' +
      '<div>Основание</div><div>Протокол итогов <a href="#/protocol/' + a.id + '">' + esc(a.num) + '</a>, лот ' + l.n + '</div>' +
      '<div>Предмет договора</div><div>' + esc(l.name) + ', ' + fmtNum(l.qty) + ' ' + esc(l.unit) + '</div>' +
      '<div>Цена за единицу</div><div>' + money(b ? b.prices[l.id] : k.sum / l.qty) + '</div>' +
      '<div>Сумма договора</div><div><b>' + money(k.sum) + '</b> без НДС</div>' +
      '<div>Дата договора</div><div>' + fmtDate(k.date) + '</div>' +
      '<div>Срок действия</div><div>' + esc(k.term) + '</div>' +
      sigRow('Подпись заказчика', 'УОГ', k.signC) + sigRow('Подпись поставщика', org(k.sup).name, k.signS) +
      '</div></div></div>' +
      '<div class="panel"><div class="panel-h">Контроль исполнения<span class="r">Исполнено ' + money(paid) + ' из ' + money(k.sum) + '</span></div><div class="panel-b" style="padding-bottom:0"><div class="progress" style="height:12px"><i style="width:' + p + '%"></i></div><p class="small muted">' + p + '% исполнения</p></div>' +
      (k.acts.length ? '<div class="tw"><table class="t"><thead><tr><th>Дата</th><th>Документ</th><th class="num">Сумма, ₸</th></tr></thead><tbody>' + k.acts.map((x) => '<tr><td class="nw">' + fmtDate(x.date) + '</td><td>' + esc(x.desc) + '</td><td class="num">' + fmtNum(x.sum, 2) + '</td></tr>').join('') + '</tbody></table></div>' : '<div class="panel-b muted">Актов исполнения пока нет.</div>') + '</div></div>' +
      '<aside><div class="panel"><div class="panel-h">Документы</div><div class="panel-b">' + fileList(['Договор ' + k.num + '.pdf', 'Техническая спецификация.pdf'].concat(k.acts.map((x, i) => 'Акт ' + (i + 1) + ' от ' + fmtDate(x.date) + '.pdf'))) + '</div></div></aside></div>');
    bindDocs();
    const on = (sel, fn) => { const el = $(sel); if (el) el.onclick = fn; };
    on('#pdf', () => go('#/contract/' + k.id + '/print'));
    on('#signC', () => sign('Договор ' + k.num, () => { k.signC = nowStr(); log('Договор подписан заказчиком', k.num); toast('Договор подписан. Ожидается подпись поставщика'); render(); }));
    on('#signS', () => sign('Договор ' + k.num, () => { k.signS = nowStr(); k.status = 'Действует'; log('Договор подписан поставщиком', k.num); toast('Договор подписан обеими сторонами и вступил в силу'); render(); }));
    on('#addAct', () => formModal('Акт исполнения по договору ' + k.num, '<div class="field"><label class="req">Документ</label><input name="desc" required placeholder="Например, Поставка партии №3, накладная №1234"></div>' +
      '<div class="form-grid"><div class="field"><label class="req">Дата</label><input type="date" name="date" value="' + today() + '" required></div><div class="field"><label class="req">Сумма, ₸</label><input type="number" step="0.01" name="sum" required value="' + Math.max(0, k.sum - paid) + '"></div></div>' +
      '<div class="field"><label>Скан акта / накладной</label><input type="file" name="f"></div>', 'Сохранить', (d) => {
      const s = +d.sum;
      if (!(s > 0) || s > k.sum - paid + 0.01) { toast('Сумма должна быть больше нуля и не превышать остаток ' + money(k.sum - paid), true); return false; }
      k.acts.push({ date: d.date, desc: d.desc, sum: s });
      if (execPct(k) >= 100) k.status = 'Исполнен';
      log('Добавлен акт исполнения', k.num); toast(k.status === 'Исполнен' ? 'Договор исполнен в полном объёме' : 'Акт исполнения добавлен'); render();
    }));
  }

  function vContractPrint(id) {
    const k = S.contracts.find((x) => x.id === id);
    if (!k || (isSup() && k.sup !== myOrg())) return vNotFound();
    const a = ann(k.ann), l = lotById(k.lot), b = S.bids.find((x) => x.id === k.bid), so = org(k.sup), co = org('c1');
    const price = b ? b.prices[l.id] : k.sum / l.qty;
    const head2 = S.staff.find((u) => u.org === k.sup && u.role === 'Администратор организации');
    const sig = (who, name, d) => '<div style="flex:1;min-width:240px"><b>' + who + '</b><br>' + esc(name) + '<div style="margin-top:10px;padding:8px 10px;border:1px dashed ' + (d ? '#2e7d32' : '#b9c3cd') + ';font-size:12px;color:' + (d ? '#23722a' : '#5d6976') + '">' + (d ? 'Подписано ЭЦП ' + fmtDate(d) : 'Не подписано') + '</div></div>';
    set(crumbs([['#/contracts', 'Договоры'], ['#/contract/' + k.id, k.num], [null, 'Печатная форма']]) +
      '<div class="no-print" style="display:flex;gap:8px;justify-content:flex-end;margin-bottom:10px"><a class="btn" href="#/contract/' + k.id + '">Назад к договору</a><button class="btn primary" onclick="window.print()">Печать / сохранить в PDF</button></div>' +
      '<div class="protocol"><h1>Договор № ' + esc(k.num) + '</h1><div class="pc">о закупке ' + (subj(a) === 'Товар' ? 'товаров' : subj(a) === 'Работа' ? 'работ' : 'услуг') + '</div>' +
      '<div style="display:flex;justify-content:space-between"><span>г. Уральск</span><span>' + fmtDate(k.date) + '</span></div>' +
      '<p><b>' + esc(co.name) + '</b>, именуемое в дальнейшем «Заказчик», с одной стороны, и <b>' + esc(so.name) + '</b>, именуемое в дальнейшем «Поставщик», в лице первого руководителя (' + esc(head2 ? head2.pos.toLowerCase() + ' — ' + head2.name : 'руководитель организации') + '), действующего на основании устава, с другой стороны, на основании протокола об итогах закупки № ' + esc(a.num) + ' от ' + fmtDate(a.results) + ' заключили настоящий договор о нижеследующем.</p>' +
      '<h3>1. Предмет договора</h3><p>1.1. Поставщик обязуется ' + (subj(a) === 'Товар' ? 'поставить' : subj(a) === 'Работа' ? 'выполнить' : 'оказать') + ', а Заказчик принять и оплатить:</p>' +
      '<table class="t"><thead><tr><th>№</th><th>Наименование</th><th>Ед.</th><th class="num">Кол-во</th><th class="num">Цена за ед., ₸</th><th class="num">Сумма, ₸</th></tr></thead><tbody><tr><td>1</td><td>' + esc(l.name) + '</td><td>' + esc(l.unit) + '</td><td class="num">' + fmtNum(l.qty) + '</td><td class="num">' + fmtNum(price, 2) + '</td><td class="num">' + fmtNum(k.sum, 2) + '</td></tr></tbody></table>' +
      '<h3>2. Цена договора и порядок оплаты</h3><p>2.1. Общая сумма договора составляет <b>' + money(k.sum) + '</b> без учёта НДС.</p><p>2.2. Оплата производится в течение 30 календарных дней после подписания сторонами акта приёма-передачи (акта выполненных работ, оказанных услуг).</p>' +
      '<h3>3. Сроки и место исполнения</h3><p>3.1. Срок: ' + esc(a.term) + '.</p><p>3.2. Место поставки: ' + esc(a.place) + '.</p><p>3.3. Договор действует ' + esc(k.term) + '.</p>' +
      '<h3>4. Ответственность сторон</h3><p>4.1. За просрочку исполнения обязательств Поставщик уплачивает неустойку в размере 0,1% от суммы неисполненных обязательств за каждый день просрочки, но не более 10% от суммы договора.</p><p>4.2. Споры разрешаются путём переговоров, а при недостижении согласия — в судебном порядке в соответствии с законодательством Республики Казахстан.</p>' +
      '<h3>5. Прочие условия</h3><p>5.1. Договор заключён в электронной форме на портале закупок УОГ и подписан электронными цифровыми подписями сторон.</p><p>5.2. Техническая спецификация является неотъемлемой частью договора.</p>' +
      '<h3>6. Реквизиты и подписи сторон</h3><div style="display:flex;gap:24px;flex-wrap:wrap">' +
      sig('Заказчик', co.name + ', БИН ' + co.bin + ', ' + (co.city || ''), k.signC) +
      sig('Поставщик', so.name + (so.bin ? ', БИН ' + so.bin : '') + ', ' + (so.city || ''), k.signS) + '</div></div>');
  }

  /* ================= КАБИНЕТ ПОСТАВЩИКА ================= */

  function vSBids() {
    const list = S.bids.filter((b) => b.sup === myOrg()).sort((a, b) => b.at.localeCompare(a.at));
    const open = publicAnns().filter((a) => a.status === 'Приём заявок' && !list.some((b) => b.ann === a.id && b.status !== 'Отозвана'));
    const res = (b) => { const a = ann(b.ann); if (a.status !== 'Итоги подведены') return '';
      const won = Object.keys(a.winners).filter((lid) => a.winners[lid] === b.id).length;
      return won ? '<div class="small" style="color:var(--ok)">Победитель по ' + won + ' лот(ам)</div>' : '<div class="small muted">Не победила</div>'; };
    set(crumbs([[null, 'Мои заявки']]) + head('Мои заявки', esc(org(myOrg()).name)) +
      '<div class="panel">' + (list.length ? '<div class="tw"><table class="t"><thead><tr><th>Закупка</th><th>Лоты</th><th class="num">Сумма заявки, ₸</th><th>Подана</th><th>Обеспечение</th><th>Статус закупки</th><th>Статус заявки</th><th></th></tr></thead><tbody>' +
        list.map((b) => { const a = ann(b.ann); const canEdit = a.status === 'Приём заявок' && b.status === 'Подана';
          return '<tr><td><a href="#/ann/' + a.id + '">' + esc(a.num) + '</a><div class="small">' + esc(a.title) + '</div></td><td class="small">' + Object.keys(b.prices).map((lid) => 'Лот ' + lotById(lid).n).join(', ') + '</td><td class="num">' + fmtNum(bidTotal(b), 2) + '</td><td class="nw">' + fmtDate(b.at) + '</td><td class="small">' + (b.security ? esc(b.security.type) : '—') + '</td><td>' + badge(a.status) + '</td><td>' + badge(b.status) + res(b) + '</td>' +
            '<td class="nw">' + (canEdit ? '<div class="actions"><a class="btn sm" href="#/s/apply/' + a.id + '">Изменить</a><button class="btn sm" data-add="' + b.id + '">Дополнить</button><button class="btn sm danger" data-wd="' + b.id + '">Отозвать</button></div>' : '') + '</td></tr>'; }).join('') +
        '</tbody></table></div>' : emptyBox('Вы ещё не подавали заявок', 'Выберите закупку из списка ниже и нажмите «Подать заявку».')) + '</div>' +
      '<div class="panel"><div class="panel-h">Открыт приём заявок<span class="r"><a href="#/s/subs">Мои подписки →</a></span></div>' + annTable(open, { compact: true }) + '</div>');
    $$('[data-wd]').forEach((el) => { el.onclick = () => { const b = S.bids.find((x) => x.id === el.dataset.wd);
      confirmBox('Отзыв заявки', 'Заявка по закупке ' + esc(ann(b.ann).num) + ' будет отозвана. До окончания приёма заявок вы сможете подать новую.', 'Подписать ЭЦП и отозвать', () => {
        sign('Отзыв заявки по закупке ' + ann(b.ann).num, () => { b.status = 'Отозвана'; log('Заявка отозвана', ann(b.ann).num); toast('Заявка отозвана'); render(); });
      }, true); }; });
    $$('[data-add]').forEach((el) => { el.onclick = () => { const b = S.bids.find((x) => x.id === el.dataset.add);
      formModal('Дополнение заявки', '<p class="small muted" style="margin-top:0">Закупка ' + esc(ann(b.ann).num) + '. Приложено документов: ' + b.docs.length + '</p><div class="field"><label class="req">Документы</label><input type="file" name="files" multiple required></div><div class="field"><label>Комментарий</label><input name="c"></div>', 'Подписать ЭЦП и отправить', (d) => {
        sign('Дополнение заявки по закупке ' + ann(b.ann).num, () => { d.files.forEach((n) => b.docs.push(n)); log('Заявка дополнена документами (' + d.files.length + ')', ann(b.ann).num); toast('Документы добавлены в заявку'); render(); });
      }); }; });
  }

  function vSApply(annId) {
    const a = ann(annId);
    if (!a) return vNotFound();
    if (a.status !== 'Приём заявок') {
      set(crumbs([['#/s/bids', 'Мои заявки'], [null, a.num]]) + head('Подача заявки', esc(a.num)) + '<div class="note warn">Приём заявок по закупке ' + esc(a.num) + ' не ведётся (статус: ' + esc(sl(a.status)) + ').</div>');
      return;
    }
    const o = org(myOrg());
    const ex = annBids(a).find((b) => b.sup === myOrg() && b.status !== 'Отозвана');
    const tender = a.method === 'tender';
    set(crumbs([['#/ann/' + a.id, a.num], [null, ex ? 'Изменение заявки' : 'Подача заявки']]) + head(ex ? 'Изменение заявки' : 'Подача заявки', esc(a.num) + ' — ' + esc(a.title) + ' · приём до ' + fmtDate(a.end) + ' 18:00') +
      '<form id="af"><div class="panel"><div class="panel-h">1. Лоты и ценовое предложение</div><div class="tw"><table class="t"><thead><tr><th style="width:36px"></th><th>Лот</th><th class="num">Кол-во</th><th class="num">Плановая цена, ₸</th><th style="width:170px">Ваша цена за ед., ₸</th><th class="num">Сумма, ₸</th></tr></thead><tbody>' +
      a.lots.map((l) => { const has = ex && ex.prices[l.id] != null;
        return '<tr><td><input type="checkbox" name="lot" value="' + l.id + '"' + (has || (!ex && a.lots.length === 1) ? ' checked' : '') + '></td><td>' + l.n + '. ' + esc(l.name) + (l.dom ? ' <span class="badge t-act">только отеч. производители</span>' : '') + '</td><td class="num">' + fmtNum(l.qty) + ' ' + esc(l.unit) + '</td><td class="num">' + fmtNum(l.price, 2) + '</td><td><input type="number" step="0.01" name="p-' + l.id + '" value="' + (has ? ex.prices[l.id] : '') + '" data-q="' + l.qty + '" data-plan="' + l.price + '"></td><td class="num ls">—</td></tr>'; }).join('') +
      '</tbody><tfoot><tr><td colspan="5">Итого по заявке</td><td class="num" id="atot">—</td></tr></tfoot></table></div></div>' +
      '<div class="grid-half"><div class="panel"><div class="panel-h">2. Документы заявки</div><div class="panel-b">' +
      (ex ? '<div class="lbl-s">Уже приложено:</div>' + fileList(ex.docs) + '<br>' : '') +
      '<div class="field"><label' + (ex ? '' : ' class="req"') + '>Ценовое предложение, техническое предложение, квалификационные документы</label><input type="file" name="docs" multiple></div>' +
      '<label class="chk"><input type="checkbox" name="dom"' + ((ex ? ex.domestic : o.domestic) ? ' checked' : '') + '> <span>Отечественный производитель (сертификат СТ-KZ). Применяется условное снижение цены на ' + S.settings.domesticDiscount + '%</span></label></div></div>' +
      '<div class="panel"><div class="panel-h">3. Обеспечение заявки</div><div class="panel-b">' + (tender
        ? '<p style="margin-top:0">Размер: ' + S.settings.securityPct + '% от суммы выбранных лотов — <b id="secSum">—</b></p><div class="field"><label class="req">Вид обеспечения</label><select name="secType"><option' + (ex && ex.security && ex.security.type === 'Банковская гарантия' ? ' selected' : '') + '>Банковская гарантия</option><option' + (ex && ex.security && ex.security.type === 'Гарантийный взнос' ? ' selected' : '') + '>Гарантийный взнос</option></select></div>' +
          '<div class="field"><label' + (ex && ex.security ? '' : ' class="req"') + '>Электронная банковская гарантия или платёжное поручение</label><input type="file" name="secFile">' + (ex && ex.security ? '<span class="hint">Приложено: ' + esc(ex.security.file) + '</span>' : '') + '</div>'
        : '<p class="muted" style="margin:0">Для способа «' + METHODS[a.method] + '» обеспечение заявки не требуется.</p>') + '</div></div></div>' +
      '<label class="chk"><input type="checkbox" name="agree"> <span>Подтверждаю согласие с условиями документации и проекта договора</span></label>' +
      '<div class="actions"><button class="btn primary">' + (ex ? 'Подписать ЭЦП и сохранить изменения' : 'Подписать ЭЦП и подать заявку') + '</button><a class="btn" href="#/ann/' + a.id + '">Отмена</a></div></form>');
    const f = $('#af');
    const recalc = () => {
      let tot = 0, plan = 0;
      $$('input[name=lot]', f).forEach((c) => {
        const pi = f.querySelector('[name="p-' + c.value + '"]');
        const s = c.checked ? (+pi.value || 0) * +pi.dataset.q : 0;
        if (c.checked) plan += +pi.dataset.q * +pi.dataset.plan;
        pi.closest('tr').querySelector('.ls').textContent = s ? fmtNum(s, 2) : '—';
        tot += s;
      });
      $('#atot').textContent = tot ? fmtNum(tot, 2) : '—';
      const ss = $('#secSum'); if (ss) ss.textContent = money(plan * S.settings.securityPct / 100);
    };
    f.oninput = recalc; f.onchange = recalc; recalc();
    f.onsubmit = (e) => {
      e.preventDefault();
      const sel = $$('input[name=lot]:checked', f).map((c) => c.value);
      if (!sel.length) { toast('Выберите хотя бы один лот', true); return; }
      const blocked = sel.filter((lid) => lotById(lid).dom && !f.dom.checked);
      if (blocked.length) { toast('Лот ' + lotById(blocked[0]).n + ' доступен только отечественным производителям (квота)', true); return; }
      const prices = {};
      for (const lid of sel) { const v = +f.querySelector('[name="p-' + lid + '"]').value; if (!(v > 0)) { toast('Укажите цену для лота ' + lotById(lid).n, true); return; } prices[lid] = v; }
      const docs = Array.from(f.docs.files).map((x) => x.name);
      if (!ex && !docs.length) { toast('Приложите документы заявки', true); return; }
      let security = ex ? ex.security : null;
      if (tender) {
        const sf = f.secFile.files[0];
        if (!sf && !(ex && ex.security)) { toast('Приложите документ обеспечения заявки', true); return; }
        security = { type: f.secType.value, file: sf ? sf.name : ex.security.file };
      }
      if (!f.agree.checked) { toast('Подтвердите согласие с условиями документации', true); return; }
      sign((ex ? 'Изменение заявки' : 'Заявка на участие') + ' в закупке ' + a.num, () => {
        if (ex) { ex.prices = prices; ex.domestic = f.dom.checked; ex.security = security; docs.forEach((n) => ex.docs.push(n)); ex.at = nowStr(); log('Заявка изменена', a.num); toast('Изменения в заявку сохранены'); }
        else { S.bids.push({ id: uid('b'), ann: a.id, sup: myOrg(), prices, status: 'Подана', at: nowStr(), domestic: f.dom.checked, security, docs }); log('Подана заявка', a.num); toast('Заявка подана и подписана ЭЦП'); }
        go('#/s/bids');
      });
    };
  }

  function vSSubs() {
    const sub = S.subs[myOrg()] || (S.subs[myOrg()] = { keywords: '', methods: Object.keys(METHODS), email: true });
    const words = sub.keywords.split(',').map((w) => w.trim().toLowerCase()).filter(Boolean);
    const match = publicAnns().filter((a) => ['Опубликовано', 'Приём заявок'].includes(a.status) && sub.methods.includes(a.method) &&
      (!words.length || words.some((w) => (a.title + ' ' + a.lots.map((l) => l.name).join(' ')).toLowerCase().includes(w))));
    set(crumbs([[null, 'Подписки']]) + head('Подписки на закупки', 'Уведомления о новых объявлениях по вашим параметрам') +
      '<div class="grid2"><div class="panel"><div class="panel-h">Подходящие закупки, открытые сейчас <span class="muted" style="font-weight:400">(' + match.length + ')</span></div>' + annTable(match, { compact: true }) + '</div>' +
      '<aside><div class="panel"><div class="panel-h">Параметры подписки</div><div class="panel-b"><form id="sf">' +
      '<div class="field"><label>Ключевые слова (через запятую)</label><textarea name="kw" style="min-height:70px">' + esc(sub.keywords) + '</textarea></div>' +
      '<div class="lbl-s" style="margin-bottom:6px">Способы закупки</div>' + Object.keys(METHODS).map((k) => '<label class="chk"><input type="checkbox" name="m" value="' + k + '"' + (sub.methods.includes(k) ? ' checked' : '') + '> ' + METHODS[k] + '</label>').join('') +
      '<label class="chk" style="margin-top:10px"><input type="checkbox" name="email"' + (sub.email ? ' checked' : '') + '> Уведомлять по электронной почте</label>' +
      '<button class="btn primary">Сохранить подписку</button></form></div></div></aside></div>');
    $('#sf').onsubmit = (e) => {
      e.preventDefault();
      sub.keywords = e.target.kw.value.trim();
      sub.methods = $$('input[name=m]:checked', e.target).map((c) => c.value);
      sub.email = e.target.email.checked;
      log('Изменены параметры подписки'); toast('Подписка сохранена'); render();
    };
  }

  /* ================= ОБЩЕЕ ================= */

  function vStaff() {
    const oid = myOrg();
    const o = org(oid);
    const list = S.staff.filter((u) => u.org === oid);
    const roles = oid === 'c1' ? ['Администратор организации', 'Менеджер закупок', 'Председатель комиссии', 'Член комиссии', 'Секретарь комиссии', 'Наблюдатель'] : ['Администратор организации', 'Подача заявок', 'Подписание договоров', 'Наблюдатель'];
    set(crumbs([[null, 'Сотрудники']]) + head('Сотрудники организации', esc(o.name) + ' · пользователей: ' + list.length, '<button class="btn primary" id="addU">+ Добавить сотрудника</button>') +
      '<div class="panel"><div class="tw"><table class="t"><thead><tr><th>ФИО</th><th>Должность</th><th>Роль на портале</th><th>Добавлен</th><th>Статус</th><th></th></tr></thead><tbody>' +
      list.map((u) => '<tr><td>' + esc(u.name) + '</td><td>' + esc(u.pos) + '</td><td>' + esc(u.role) + '</td><td class="nw">' + fmtDate(u.added) + '</td><td>' + badge(u.status) + '</td><td class="nw"><div class="actions"><button class="btn sm" data-role="' + u.id + '">Изменить роль</button><button class="btn sm' + (u.status === 'Активен' ? ' danger' : '') + '" data-bl="' + u.id + '">' + (u.status === 'Активен' ? 'Заблокировать' : 'Разблокировать') + '</button></div></td></tr>').join('') +
      '</tbody></table></div></div><div class="note small">Сотрудник входит на портал по своей ЭЦП. Права определяются ролью: например, подписывать договоры может только сотрудник с ролью «' + (oid === 'c1' ? 'Администратор организации' : 'Подписание договоров') + '».</div>');
    const roleSel = (cur) => '<select name="role">' + roles.map((r) => '<option' + (r === cur ? ' selected' : '') + '>' + r + '</option>').join('') + '</select>';
    $('#addU').onclick = () => formModal('Новый сотрудник', '<div class="field"><label class="req">ФИО</label><input name="name" required></div><div class="field"><label class="req">Должность</label><input name="pos" required></div><div class="field"><label class="req">Роль на портале</label>' + roleSel(roles[1]) + '</div><div class="field"><label class="req">Электронная почта для приглашения</label><input type="email" name="email" required></div>', 'Отправить приглашение', (d) => {
      S.staff.push({ id: uid('u'), org: oid, name: d.name, pos: d.pos, role: d.role, status: 'Активен', added: today() });
      log('Добавлен сотрудник: ' + d.name, d.role); toast('Приглашение отправлено на ' + d.email); render();
    });
    $$('[data-role]').forEach((b) => { b.onclick = () => { const u = S.staff.find((x) => x.id === b.dataset.role);
      formModal('Роль сотрудника', '<p style="margin-top:0">' + esc(u.name) + '</p><div class="field"><label>Роль на портале</label>' + roleSel(u.role) + '</div>', 'Сохранить', (d) => { u.role = d.role; log('Изменена роль сотрудника: ' + u.name, d.role); render(); }); }; });
    $$('[data-bl]').forEach((b) => { b.onclick = () => { const u = S.staff.find((x) => x.id === b.dataset.bl);
      u.status = u.status === 'Активен' ? 'Заблокирован' : 'Активен'; log((u.status === 'Активен' ? 'Разблокирован' : 'Заблокирован') + ' сотрудник: ' + u.name); render(); }; });
  }

  function vAudit() {
    const s = (P.get('q') || '').toLowerCase();
    const role = P.get('role') || '';
    const list = S.audit.filter((x) => (!s || (x.user + ' ' + x.action + ' ' + x.obj).toLowerCase().includes(s)) && (!role || x.role === role));
    set(crumbs([[null, 'Журнал действий']]) + head('Журнал действий пользователей', 'Аудит всех значимых действий на портале: входы, публикации, подписания, решения') +
      '<div class="panel"><div class="panel-b"><form id="auf" class="filters" style="grid-template-columns:2fr 1fr auto">' +
      '<div class="field"><label>Пользователь, действие или объект</label><input name="q" value="' + esc(P.get('q') || '') + '"></div>' +
      '<div class="field"><label>Роль</label><select name="role"><option value="">Все роли</option>' + ['Заказчик', 'Поставщик', 'Администратор'].map((r) => '<option' + (role === r ? ' selected' : '') + '>' + r + '</option>').join('') + '</select></div>' +
      '<div class="fa"><button class="btn primary">Найти</button></div></form></div></div>' +
      '<div class="panel"><div class="panel-h">Записей: ' + list.length + '</div><div class="tw"><table class="t"><thead><tr><th>Дата и время</th><th>Пользователь</th><th>Роль</th><th>Действие</th><th>Объект</th></tr></thead><tbody>' +
      list.slice(0, 200).map((x) => '<tr><td class="nw mono">' + fmtDate(x.t) + '</td><td>' + esc(x.user) + '</td><td>' + esc(x.role) + '</td><td>' + esc(x.action) + '</td><td class="nw">' + esc(x.obj) + '</td></tr>').join('') +
      '</tbody></table></div></div>');
    $('#auf').onsubmit = (e) => { e.preventDefault(); const q = new URLSearchParams(); ['q', 'role'].forEach((k) => { const v = e.target[k].value.trim(); if (v) q.set(k, v); }); go('#/audit?' + q.toString()); };
  }

  function vOrgs() {
    const st = P.get('status') || '';
    const list = S.orgs.filter((o) => o.type === 'supplier' && (!st || o.status === st)).sort((a, b) => (a.status === 'На проверке' ? -1 : 1) - (b.status === 'На проверке' ? -1 : 1));
    const all = S.orgs.filter((o) => o.type === 'supplier');
    set(crumbs([[null, 'Организации']]) + head('Зарегистрированные организации', 'Проверка заявлений на регистрацию поставщиков') +
      '<div class="tabs">' + ['', 'На проверке', 'Активна', 'Отклонена'].map((x) => '<a href="#/orgs' + (x ? '?status=' + encodeURIComponent(x) : '') + '"' + (st === x ? ' class="on"' : '') + '>' + (x || 'Все') + ' <span class="cnt">' + all.filter((o) => !x || o.status === x).length + '</span></a>').join('') + '</div>' +
      '<div class="panel">' + (list.length ? '<div class="tw"><table class="t"><thead><tr><th>Организация</th><th>БИН / рег. номер</th><th>Резидентство</th><th>Город</th><th>Отеч. производитель</th><th>Зарегистрирована</th><th>Статус</th><th></th></tr></thead><tbody>' +
        list.map((o) => '<tr><td>' + esc(o.name) + '</td><td class="nw">' + esc(o.bin || o.regNum || '—') + '</td><td>' + (o.resident === false ? 'Нерезидент (' + esc(o.country || '') + ')' : 'Резидент РК') + '</td><td>' + esc(o.city || '') + '</td><td>' + (o.domestic ? 'Да' : 'Нет') + '</td><td class="nw">' + fmtDate(o.reg) + '</td><td>' + badge(o.status) + '</td><td class="nw">' +
          (o.status === 'На проверке' ? '<div class="actions"><button class="btn sm primary" data-ap="' + o.id + '">Активировать</button><button class="btn sm danger" data-rj="' + o.id + '">Отклонить</button></div>' : '') + '</td></tr>').join('') +
        '</tbody></table></div>' : emptyBox('Организаций нет', 'Заявления на регистрацию появятся здесь.')) + '</div>');
    $$('[data-ap]').forEach((b) => { b.onclick = () => { const o = S.orgs.find((x) => x.id === b.dataset.ap); o.status = 'Активна'; log('Активирована учётная запись организации', o.name); toast('Организация активирована'); render(); }; });
    $$('[data-rj]').forEach((b) => { b.onclick = () => { const o = S.orgs.find((x) => x.id === b.dataset.rj);
      formModal('Отклонение заявления', '<p style="margin-top:0">' + esc(o.name) + '</p><div class="field"><label class="req">Причина</label><textarea name="r" required></textarea></div>', 'Отклонить', () => { o.status = 'Отклонена'; log('Отклонено заявление на регистрацию', o.name); render(); }); }; });
  }

  function vNeedLogin() {
    set('<div style="max-width:560px;margin:30px auto"><div class="panel"><div class="panel-h">Требуется вход</div><div class="panel-b"><p style="margin-top:0">Этот раздел доступен только зарегистрированным пользователям.</p><a class="btn primary" href="#/login">Войти через ЭЦП</a> <a class="btn" href="#/register">Регистрация</a></div></div></div>');
  }
  function vDenied() {
    set('<div style="max-width:560px;margin:30px auto"><div class="note lock">🔒 Раздел недоступен для вашей роли. <a href="#/">На главную</a></div></div>');
  }
  function vNotFound() {
    set('<div style="max-width:560px;margin:30px auto"><div class="panel"><div class="panel-b"><h1>Страница не найдена</h1><p>Запрошенная страница не существует или была удалена.</p><a class="btn" href="#/">На главную</a></div></div></div>');
  }

  
  /* ---------- Казахский язык: перевод интерфейса по словарю ---------- */
  const KZ = new Map([["Главная", "Басты бет"], ["Закупки", "Сатып алулар"], ["Планы закупок", "Сатып алу жоспарлары"], ["Отчётность", "Есептілік"], ["Реестр жалоб", "Шағымдар тізілімі"], ["Регламенты", "Регламенттер"], ["Проверка подписи", "Қолтаңбаны тексеру"], ["Войти через ЭЦП", "ЭЦҚ арқылы кіру"], ["Регистрация", "Тіркелу"], ["Выйти", "Шығу"], ["Войти как:", "Кіру режимі:"], ["Режим", "Режим"], ["Режим просмотра", "Көру режимі"], ["Организация", "Ұйым"], ["Язык", "Тіл"], ["Сбросить данные", "Деректерді қалпына келтіру"], ["Организация:", "Ұйым:"], ["Сбросить данные", "Деректерді қалпына келтіру"], ["Размер шрифта:", "Қаріп өлшемі:"], ["Служба поддержки", "Қолдау қызметі"], ["пн–пт, 9:00–18:00", "дс–жм, 9:00–18:00"], ["Портал закупок УОГ", "УОГ сатып алу порталы"], ["Электронные закупки товаров, работ и услуг", "Тауарларды, жұмыстарды және қызметтерді электрондық сатып алу"], ["Кабинет заказчика", "Тапсырыс берушінің кабинеті"], ["Кабинет поставщика", "Өнім берушінің кабинеті"], ["Администрирование", "Әкімшілендіру"], ["Мои объявления", "Менің хабарландыруларым"], ["Договоры", "Шарттар"], ["Сотрудники", "Қызметкерлер"], ["Журнал действий", "Әрекеттер журналы"], ["Мои заявки", "Менің өтінімдерім"], ["Подписки", "Жазылымдар"], ["Мои договоры", "Менің шарттарым"], ["Организации", "Ұйымдар"], ["Рассмотрение жалоб", "Шағымдарды қарау"], ["Объявления", "Хабарландырулар"], ["Гость (без входа)", "Қонақ (кірусіз)"], ["Заказчик", "Тапсырыс беруші"], ["Поставщик", "Өнім беруші"], ["Администратор", "Әкімші"], ["Черновик", "Жоба"], ["Опубликовано", "Жарияланды"], ["Опубликовано (прием заявок)", "Жарияланды (өтінімдерді қабылдау)"], ["Рассмотрение заявок", "Өтінімдерді қарау"], ["Электронные закупки", "Электрондық сатып алу"], ["Ближайшие сроки приёма заявок", "Өтінімдерді қабылдаудың жақын мерзімдері"], ["Сейчас нет закупок с открытым приёмом заявок", "Қазір өтінім қабылдауы ашық сатып алулар жоқ"], ["Решение комиссии", "Комиссия шешімі"], ["Проверить по реестрам", "Тізілімдер бойынша тексеру"], ["нерезидент", "бейрезидент"], ["Объявления не найдены", "Хабарландырулар табылмады"], ["Измените условия поиска или сбросьте фильтры.", "Іздеу шарттарын өзгертіңіз немесе сүзгілерді тазалаңыз."], ["Договоров нет", "Шарттар жоқ"], ["Жалоб нет", "Шағымдар жоқ"], ["Приём заявок", "Өтінімдерді қабылдау"], ["Рассмотрение", "Қарау"], ["Завершено", "Аяқталды"], ["Отменено", "Болдырылмады"], ["На обжаловании", "Шағымдануда"], ["Подана", "Берілді"], ["Допущена", "Жіберілді"], ["Отклонена", "Қабылданбады"], ["Отозвана", "Кері қайтарылды"], ["Победитель", "Жеңімпаз"], ["На подписании", "Қол қоюда"], ["Действует", "Қолданыста"], ["Исполнен", "Орындалды"], ["Расторгнут", "Бұзылды"], ["Зарегистрирована", "Тіркелді"], ["На рассмотрении", "Қаралуда"], ["Удовлетворена", "Қанағаттандырылды"], ["Утверждён", "Бекітілді"], ["Корректировка", "Түзету"], ["Исполняется", "Орындалуда"], ["Активна", "Белсенді"], ["Активен", "Белсенді"], ["На проверке", "Тексерілуде"], ["Заблокирован", "Бұғатталған"], ["Открытый тендер", "Ашық тендер"], ["Запрос ценовых предложений", "Баға ұсыныстарын сұрату"], ["Из одного источника", "Бір көзден"], ["Товар", "Тауар"], ["Работа", "Жұмыс"], ["Услуга", "Қызмет"], ["Январь", "Қаңтар"], ["Февраль", "Ақпан"], ["Март", "Наурыз"], ["Апрель", "Сәуір"], ["Май", "Мамыр"], ["Июнь", "Маусым"], ["Июль", "Шілде"], ["Август", "Тамыз"], ["Сентябрь", "Қыркүйек"], ["Октябрь", "Қазан"], ["Ноябрь", "Қараша"], ["Декабрь", "Желтоқсан"], ["Закупки товаров, работ и услуг УОГ", "УОГ тауарларды, жұмыстарды және қызметтерді сатып алу"], ["Планы закупок, объявления, приём заявок, итоги и договоры в одном месте. Участие — по ЭЦП.", "Сатып алу жоспарлары, хабарландырулар, өтінімдерді қабылдау, қорытындылар мен шарттар бір жерде. Қатысу — ЭЦҚ арқылы."], ["Номер объявления, наименование закупки или лота", "Хабарландыру нөмірі, сатып алу немесе лот атауы"], ["Найти", "Іздеу"], ["Быстрый переход:", "Жылдам өту:"], ["идёт приём заявок", "өтінімдер қабылдануда"], ["поиск по лотам", "лоттар бойынша іздеу"], ["планы закупок на 2026 год", "2026 жылғы сатып алу жоспарлары"], ["Активных закупок", "Белсенді сатып алулар"], ["Сумма активных закупок", "Белсенді сатып алулар сомасы"], ["Зарегистрированных поставщиков", "Тіркелген өнім берушілер"], ["Заключено договоров в 2026 году", "2026 жылы жасалған шарттар"], ["Последние объявления", "Соңғы хабарландырулар"], ["Все объявления →", "Барлық хабарландырулар →"], ["Способы закупок", "Сатып алу тәсілдері"], ["Как принять участие", "Қалай қатысуға болады"], ["Зарегистрируйте организацию", "Ұйымды тіркеңіз"], ["Войдите с помощью ЭЦП через NCALayer", "NCALayer арқылы ЭЦҚ-мен кіріңіз"], ["Настройте подписки на закупки", "Сатып алуларға жазылымды баптаңыз"], ["Подайте заявку и обеспечение", "Өтінім мен қамтамасыз етуді беріңіз"], ["Подпишите договор ЭЦП", "Шартқа ЭЦҚ-мен қол қойыңыз"], ["Документы", "Құжаттар"], ["Все →", "Барлығы →"], ["№", "№"], ["Наименование объявления", "Хабарландыру атауы"], ["Способ", "Тәсіл"], ["Начало приема заявок", "Өтінімдерді қабылдаудың басталуы"], ["Окончание приема заявок", "Өтінімдерді қабылдаудың аяқталуы"], ["Сумма, ₸", "Сомасы, ₸"], ["Статус", "Мәртебесі"], ["Заявок", "Өтінімдер"], ["Объявления о закупках", "Сатып алу туралы хабарландырулар"], ["Объявления о проведении закупок", "Сатып алуды өткізу туралы хабарландырулар"], ["Поиск объявлений (общий)", "Хабарландыруларды іздеу (жалпы)"], ["Наименование закупки или лота", "Сатып алу немесе лот атауы"], ["Номер", "Нөмірі"], ["Финансовый год", "Қаржы жылы"], ["Предмет закупки", "Сатып алу нысанасы"], ["Способ закупки", "Сатып алу тәсілі"], ["Сумма закупки с, ₸", "Сатып алу сомасы, бастап ₸"], ["Сумма закупки по, ₸", "Сатып алу сомасы, дейін ₸"], ["Все", "Барлығы"], ["Все статусы", "Барлық мәртебелер"], ["Все способы", "Барлық тәсілдер"], ["Отменить", "Болдырмау"], ["Статистика", "Статистика"], ["Лоты", "Лоттар"], ["Сортировка:", "Сұрыптау:"], ["По дате публикации", "Жарияланған күні бойынша"], ["По сроку окончания приёма", "Қабылдау мерзімі бойынша"], ["По сумме (по убыванию)", "Сомасы бойынша (кему)"], ["По сумме (по возрастанию)", "Сомасы бойынша (өсу)"], ["Статистика по опубликованным объявлениям за 2026 год", "2026 жылы жарияланған хабарландырулар бойынша статистика"], ["Количество", "Саны"], ["Сумма, тыс. ₸", "Сомасы, мың ₸"], ["Всего:", "Барлығы:"], ["№ лота", "Лот №"], ["Наименование лота", "Лот атауы"], ["Объявление", "Хабарландыру"], ["Кол-во", "Саны"], ["Ед.", "Өлш. бір."], ["Цена за ед., ₸", "Бірлік бағасы, ₸"], ["Окончание приёма", "Қабылдаудың аяқталуы"], ["Лоты не найдены.", "Лоттар табылмады."], ["Объявления не найдены. Измените условия поиска.", "Хабарландырулар табылмады. Іздеу шарттарын өзгертіңіз."], ["Общие сведения", "Жалпы мәліметтер"], ["Номер объявления", "Хабарландыру нөмірі"], ["Заказчик / организатор", "Тапсырыс беруші / ұйымдастырушы"], ["Дата публикации", "Жарияланған күні"], ["Начало приёма заявок", "Өтінімдерді қабылдаудың басталуы"], ["Окончание приёма заявок", "Өтінімдерді қабылдаудың аяқталуы"], ["Общая сумма закупки", "Сатып алудың жалпы сомасы"], ["без НДС", "ҚҚС-сыз"], ["Обеспечение заявки", "Өтінімді қамтамасыз ету"], ["Не требуется", "Талап етілмейді"], ["Место поставки", "Жеткізу орны"], ["Срок поставки / оказания услуг", "Жеткізу / қызмет көрсету мерзімі"], ["Приоритет отечественным производителям", "Отандық өндірушілерге басымдық"], ["Наименование", "Атауы"], ["Итого", "Жиыны"], ["Документация", "Құжаттама"], ["Изменения и поправки", "Өзгерістер мен түзетулер"], ["Изменений не вносилось", "Өзгерістер енгізілген жоқ"], ["Заявки", "Өтінімдер"], ["Сведения о количестве и содержании заявок не отображаются до окончания приёма заявок.", "Өтінімдердің саны мен мазмұны туралы мәліметтер қабылдау аяқталғанға дейін көрсетілмейді."], ["Итоги закупки", "Сатып алу қорытындылары"], ["Лот", "Лот"], ["Сумма договора, ₸", "Шарт сомасы, ₸"], ["Протокол итогов", "Қорытынды хаттама"], ["Протокол итогов →", "Қорытынды хаттама →"], ["Подать заявку", "Өтінім беру"], ["Изменить мою заявку", "Өтінімімді өзгерту"], ["Подать жалобу", "Шағым беру"], ["Управление закупкой", "Сатып алуды басқару"], ["Карточка объявления", "Хабарландыру карточкасы"], ["Цена за единицу", "Бірлік бағасы"], ["Сумма лота", "Лот сомасы"], ["Срок поставки", "Жеткізу мерзімі"], ["Техническая спецификация", "Техникалық ерекшелік"], ["Участники", "Қатысушылар"], ["Все зарегистрированные поставщики", "Барлық тіркелген өнім берушілер"], ["Только отечественные производители (квота)", "Тек отандық өндірушілер (квота)"], ["только отеч. производители", "тек отандық өндірушілер"], ["Годовой план закупок товаров, работ и услуг УОГ", "УОГ тауарларды, жұмыстарды және қызметтерді сатып алудың жылдық жоспары"], ["Номер или наименование", "Нөмірі немесе атауы"], ["Год", "Жыл"], ["№ пункта", "Тармақ №"], ["Срок", "Мерзімі"], ["Версия", "Нұсқа"], ["Корректировать", "Түзету"], ["Создать объявление", "Хабарландыру құру"], ["Пункты плана не найдены.", "Жоспар тармақтары табылмады."], ["Регламенты и нормативные документы", "Регламенттер және нормативтік құжаттар"], ["Документы, регулирующие закупки УОГ и работу портала", "УОГ сатып алуларын және портал жұмысын реттейтін құжаттар"], ["Документ", "Құжат"], ["Дата редакции", "Редакция күні"], ["Формат", "Пішімі"], ["Размер", "Көлемі"], ["Проверка подписания документов", "Құжаттарға қол қоюды тексеру"], ["Проверка ЭЦП документов, сформированных на портале: протоколов, договоров, заявок", "Порталда қалыптастырылған құжаттардың ЭЦҚ-сын тексеру: хаттамалар, шарттар, өтінімдер"], ["Документ для проверки", "Тексерілетін құжат"], ["Файл документа или подписи (.pdf, .xml, .cms)", "Құжат немесе қолтаңба файлы (.pdf, .xml, .cms)"], ["или номер документа на портале", "немесе порталдағы құжат нөмірі"], ["Проверить", "Тексеру"], ["Результат проверки", "Тексеру нәтижесі"], ["Сертификат", "Сертификат"], ["Действителен, отзыв не зарегистрирован", "Жарамды, кері қайтарып алу тіркелмеген"], ["Алгоритм", "Алгоритм"], ["Статистика, аналитика и отчёты", "Статистика, талдау және есептер"], ["Данные по закупкам УОГ за 2026 год", "2026 жылғы УОГ сатып алулары бойынша деректер"], ["Выгрузить в Excel", "Excel-ге жүктеу"], ["Печать", "Басып шығару"], ["Объявлено закупок", "Жарияланған сатып алулар"], ["Заявок на одну закупку в среднем", "Бір сатып алуға орташа өтінім саны"], ["Доля отечественных поставщиков в договорах", "Шарттардағы отандық өнім берушілер үлесі"], ["Сумма закупок по способам", "Тәсілдер бойынша сатып алу сомасы"], ["Закупки по статусам", "Мәртебелер бойынша сатып алулар"], ["Публикации по месяцам", "Айлар бойынша жарияланымдар"], ["Крупнейшие поставщики по сумме договоров", "Шарт сомасы бойынша ірі өнім берушілер"], ["Отеч. производитель", "Отандық өндіруші"], ["Договоров", "Шарттар"], ["Да", "Иә"], ["Нет", "Жоқ"], ["Вход на портал", "Порталға кіру"], ["Нет учётной записи?", "Есептік жазба жоқ па?"], ["Регистрация участника", "Қатысушыны тіркеу"], ["Регистрация потенциального поставщика на портале закупок УОГ", "УОГ сатып алу порталында әлеуетті өнім берушіні тіркеу"], ["Резидент РК", "ҚР резиденті"], ["Нерезидент РК", "ҚР бейрезиденті"], ["БИН", "БСН"], ["Организационно-правовая форма", "Ұйымдық-құқықтық нысаны"], ["Наименование организации", "Ұйымның атауы"], ["Город", "Қала"], ["Отечественный производитель", "Отандық өндіруші"], ["Юридический адрес", "Заңды мекенжайы"], ["Руководитель (ФИО)", "Басшы (ТАӘ)"], ["Контактный телефон", "Байланыс телефоны"], ["Электронная почта", "Электрондық пошта"], ["Устав и справка о регистрации", "Жарғы және тіркеу туралы анықтама"], ["Подписать ЭЦП и отправить", "ЭЦҚ-мен қол қойып жіберу"], ["Страна регистрации", "Тіркелген елі"], ["Полное наименование организации", "Ұйымның толық атауы"], ["Мои жалобы", "Менің шағымдарым"], ["Жалобы участников на действия заказчика и закупочной комиссии", "Қатысушылардың тапсырыс беруші мен сатып алу комиссиясының әрекеттеріне шағымдары"], ["№ жалобы", "Шағым №"], ["Дата", "Күні"], ["Заявитель", "Өтініш беруші"], ["Закупка", "Сатып алу"], ["Предмет", "Нысанасы"], ["Жалоб нет.", "Шағымдар жоқ."], ["Предмет обжалования", "Шағымдану нысанасы"], ["Текст жалобы", "Шағым мәтіні"], ["Решение", "Шешім"], ["Принять к рассмотрению", "Қарауға қабылдау"], ["Вынести решение", "Шешім шығару"], ["Положения документации", "Құжаттама ережелері"], ["Действия закупочной комиссии", "Сатып алу комиссиясының әрекеттері"], ["Отмена закупки", "Сатып алуды болдырмау"], ["Иное", "Басқа"], ["Подача жалобы", "Шағым беру"], ["Суть жалобы и требования", "Шағымның мәні мен талаптары"], ["Подтверждающие документы", "Растайтын құжаттар"], ["Подписать ЭЦП и подать", "ЭЦҚ-мен қол қойып беру"], ["Объявления о закупках УОГ", "УОГ сатып алу хабарландырулары"], ["Все закупки УОГ, включая черновики", "УОГ-тың барлық сатып алулары, жобаларды қоса"], ["Создание объявления о закупке", "Сатып алу туралы хабарландыру құру"], ["Наименование закупки", "Сатып алу атауы"], ["Пункт плана закупок", "Сатып алу жоспарының тармағы"], ["Сохранить черновик", "Жобаны сақтау"], ["Подписать ЭЦП и опубликовать", "ЭЦҚ-мен қол қойып жариялау"], ["Отмена", "Болдырмау"], ["Квота", "Квота"], ["Ед. изм.", "Өлш. бір."], ["Подписать и опубликовать", "Қол қойып жариялау"], ["Начать приём заявок", "Өтінімдерді қабылдауды бастау"], ["Внести изменения", "Өзгерістер енгізу"], ["Завершить приём и вскрыть заявки", "Қабылдауды аяқтап, өтінімдерді ашу"], ["Подвести итоги", "Қорытынды шығару"], ["Пересмотр итогов", "Қорытындыны қайта қарау"], ["Отменить закупку", "Сатып алуды болдырмау"], ["Публичная карточка", "Жария карточка"], ["Сроки", "Мерзімдер"], ["Публикация", "Жариялау"], ["Начало приёма", "Қабылдаудың басталуы"], ["Итоги", "Қорытынды"], ["Поправки", "Түзетулер"], ["Поправок нет", "Түзетулер жоқ"], ["Участник", "Қатысушы"], ["Отеч. произв.", "Отандық өнд."], ["Сумма заявки, ₸", "Өтінім сомасы, ₸"], ["Обеспечение", "Қамтамасыз ету"], ["Проверить по реестрам", "Тізілімдер бойынша тексеру"], ["Допустить", "Жіберу"], ["Отклонить", "Қабылдамау"], ["Сравнение ценовых предложений по лотам", "Лоттар бойынша баға ұсыныстарын салыстыру"], ["Условная цена, ₸", "Шартты баға, ₸"], ["Отклонение от плановой", "Жоспардан ауытқу"], ["Договоры по итогам", "Қорытынды бойынша шарттар"], ["Сформировать договор", "Шарт қалыптастыру"], ["Реестр договоров и контроль исполнения", "Шарттар тізілімі және орындалуын бақылау"], ["Доступно только сотрудникам УОГ", "Тек УОГ қызметкерлеріне қолжетімді"], ["№ договора", "Шарт №"], ["Исполнение", "Орындалуы"], ["Договоров нет.", "Шарттар жоқ."], ["Сведения о договоре", "Шарт туралы мәліметтер"], ["Основание", "Негіздеме"], ["Предмет договора", "Шарт нысанасы"], ["Сумма договора", "Шарт сомасы"], ["Дата договора", "Шарт күні"], ["Срок действия", "Қолданылу мерзімі"], ["Подпись заказчика", "Тапсырыс берушінің қолтаңбасы"], ["Подпись поставщика", "Өнім берушінің қолтаңбасы"], ["Контроль исполнения", "Орындалуын бақылау"], ["Актов исполнения пока нет.", "Орындау актілері әзірге жоқ."], ["Печатная форма договора", "Шарттың баспа нысаны"], ["Подписать ЭЦП (заказчик)", "ЭЦҚ-мен қол қою (тапсырыс беруші)"], ["Подписать ЭЦП (поставщик)", "ЭЦҚ-мен қол қою (өнім беруші)"], ["+ Акт исполнения", "+ Орындау актісі"], ["Назад к договору", "Шартқа оралу"], ["Печать / сохранить в PDF", "Басып шығару / PDF-ке сақтау"], ["Изменить", "Өзгерту"], ["Дополнить", "Толықтыру"], ["Отозвать", "Кері қайтару"], ["Открыт приём заявок", "Өтінімдерді қабылдау ашық"], ["Мои подписки →", "Менің жазылымдарым →"], ["Вы ещё не подавали заявок.", "Сіз әлі өтінім берген жоқсыз."], ["Статус закупки", "Сатып алу мәртебесі"], ["Статус заявки", "Өтінім мәртебесі"], ["Подача заявки", "Өтінім беру"], ["Изменение заявки", "Өтінімді өзгерту"], ["1. Лоты и ценовое предложение", "1. Лоттар және баға ұсынысы"], ["2. Документы заявки", "2. Өтінім құжаттары"], ["3. Обеспечение заявки", "3. Өтінімді қамтамасыз ету"], ["Плановая цена, ₸", "Жоспарлы баға, ₸"], ["Ваша цена за ед., ₸", "Сіздің бірлік бағаңыз, ₸"], ["Итого по заявке", "Өтінім бойынша жиыны"], ["Вид обеспечения", "Қамтамасыз ету түрі"], ["Банковская гарантия", "Банк кепілдігі"], ["Гарантийный взнос", "Кепілдік жарна"], ["Подтверждаю согласие с условиями документации и проекта договора", "Құжаттама мен шарт жобасының талаптарына келісемін"], ["Подписать ЭЦП и подать заявку", "ЭЦҚ-мен қол қойып, өтінім беру"], ["Подписать ЭЦП и сохранить изменения", "ЭЦҚ-мен қол қойып, өзгерістерді сақтау"], ["Подписки на закупки", "Сатып алуларға жазылым"], ["Уведомления о новых объявлениях по вашим параметрам", "Сіздің параметрлеріңіз бойынша жаңа хабарландырулар туралы хабарламалар"], ["Параметры подписки", "Жазылым параметрлері"], ["Ключевые слова (через запятую)", "Кілт сөздер (үтір арқылы)"], ["Способы закупки", "Сатып алу тәсілдері"], ["Уведомлять по электронной почте", "Электрондық пошта арқылы хабарлау"], ["Сохранить подписку", "Жазылымды сақтау"], ["Подходящие закупки, открытые сейчас", "Қазір ашық сәйкес сатып алулар"], ["Сотрудники организации", "Ұйым қызметкерлері"], ["+ Добавить сотрудника", "+ Қызметкер қосу"], ["ФИО", "ТАӘ"], ["Должность", "Лауазымы"], ["Роль на портале", "Порталдағы рөлі"], ["Добавлен", "Қосылған"], ["Изменить роль", "Рөлді өзгерту"], ["Заблокировать", "Бұғаттау"], ["Разблокировать", "Бұғаттан шығару"], ["Журнал действий пользователей", "Пайдаланушылар әрекеттерінің журналы"], ["Аудит всех значимых действий на портале: входы, публикации, подписания, решения", "Порталдағы барлық маңызды әрекеттердің аудиті: кірулер, жарияланымдар, қол қоюлар, шешімдер"], ["Пользователь, действие или объект", "Пайдаланушы, әрекет немесе нысан"], ["Роль", "Рөл"], ["Все роли", "Барлық рөлдер"], ["Дата и время", "Күні мен уақыты"], ["Пользователь", "Пайдаланушы"], ["Действие", "Әрекет"], ["Объект", "Нысан"], ["Зарегистрированные организации", "Тіркелген ұйымдар"], ["Проверка заявлений на регистрацию поставщиков", "Өнім берушілердің тіркелу өтініштерін тексеру"], ["Организация", "Ұйым"], ["БИН / рег. номер", "БСН / тірк. нөмірі"], ["Резидентство", "Резиденттігі"], ["Активировать", "Белсендіру"], ["Уведомления", "Хабарламалар"], ["Отметить все прочитанными", "Барлығын оқылды деп белгілеу"], ["Новых уведомлений нет", "Жаңа хабарламалар жоқ"], ["Требуется вход", "Кіру қажет"], ["Этот раздел доступен только зарегистрированным пользователям.", "Бұл бөлім тек тіркелген пайдаланушыларға қолжетімді."], ["Страница не найдена", "Бет табылмады"], ["Запрошенная страница не существует или была удалена.", "Сұралған бет жоқ немесе жойылған."], ["На главную", "Басты бетке"], ["Подписание ЭЦП — NCALayer", "ЭЦҚ-мен қол қою — NCALayer"], ["Подключение к NCALayer…", "NCALayer-ге қосылу…"], ["Тип хранилища ключа", "Кілт қоймасының түрі"], ["Выберите сертификат", "Сертификатты таңдаңыз"], ["Подписать", "Қол қою"], ["Формирование подписи…", "Қолтаңбаны қалыптастыру…"], ["✓ Документ подписан", "✓ Құжатқа қол қойылды"], ["Документ:", "Құжат:"], ["Персональный компьютер (PKCS#12)", "Дербес компьютер (PKCS#12)"], ["Удостоверение личности", "Жеке куәлік"], ["Закрыть", "Жабу"], ["Сохранить", "Сақтау"], ["Сброс данных", "Деректерді қалпына келтіру"], ["Сбросить", "Қалпына келтіру"], ["Заполните обязательные поля", "Міндетті өрістерді толтырыңыз"], ["Данные восстановлены", "Деректер қалпына келтірілді"], ["Вы вышли из системы", "Сіз жүйеден шықтыңыз"], ["Не значится", "Тізімде жоқ"], ["Проверка по внешним реестрам", "Сыртқы тізілімдер бойынша тексеру"], ["Реестр", "Тізілім"], ["Результат", "Нәтиже"], ["Квалификационные требования.pdf", "Біліктілік талаптары.pdf"], ["Техническая спецификация.pdf", "Техникалық ерекшелік.pdf"], ["Проект договора.pdf", "Шарт жобасы.pdf"], ["Тендерная документация.pdf", "Тендерлік құжаттама.pdf"], ["Файлы не приложены", "Файлдар тіркелмеген"], ["Протокол об итогах закупки", "Сатып алу қорытындылары туралы хаттама"], ["1. Состав закупочной комиссии", "1. Сатып алу комиссиясының құрамы"], ["2. Представленные заявки", "2. Ұсынылған өтінімдер"], ["3. Итоги по лотам", "3. Лоттар бойынша қорытындылар"], ["4. Решение", "4. Шешім"], ["Дата и время подачи", "Берілген күні мен уақыты"], ["Место", "Орын"], ["Председатель комиссии", "Комиссия төрағасы"], ["Член комиссии", "Комиссия мүшесі"], ["Секретарь комиссии", "Комиссия хатшысы"], ["Администратор организации", "Ұйым әкімшісі"], ["Менеджер закупок", "Сатып алу менеджері"], ["Менеджер по закупкам", "Сатып алу жөніндегі менеджер"], ["Администратор портала", "Портал әкімшісі"], ["Директор", "Директор"], ["Генеральный директор", "Бас директор"], ["Подача заявок", "Өтінімдер беру"], ["Подписание договоров", "Шарттарға қол қою"], ["Наблюдатель", "Бақылаушы"], ["Новая жалоба", "Жаңа шағым"], ["Новое объявление", "Жаңа хабарландыру"], ["Сумма", "Сомасы"], ["Пункт", "Тармақ"], ["Выберите объявление", "Хабарландыруды таңдаңыз"], ["— не выбран —", "— таңдалмаған —"], ["Обоснование", "Негіздеме"], ["Причина отмены", "Болдырмау себебі"], ["Основание отклонения", "Қабылдамау негізі"], ["Основание пересмотра", "Қайта қарау негізі"], ["Содержание изменений", "Өзгерістердің мазмұны"], ["Новая дата окончания приёма заявок", "Өтінімдерді қабылдаудың жаңа аяқталу күні"], ["Изменённые документы", "Өзгертілген құжаттар"], ["Внесение изменений в документацию", "Құжаттамаға өзгерістер енгізу"], ["Подписать ЭЦП", "ЭЦҚ-мен қол қою"], ["Подписать ЭЦП и отменить", "ЭЦҚ-мен қол қойып, болдырмау"], ["Подписать ЭЦП и сохранить", "ЭЦҚ-мен қол қойып, сақтау"], ["Подписать ЭЦП и добавить", "ЭЦҚ-мен қол қойып, қосу"], ["Подписать ЭЦП и отозвать", "ЭЦҚ-мен қол қойып, кері қайтару"], ["Новый пункт плана закупок", "Сатып алу жоспарының жаңа тармағы"], ["+ Добавить пункт плана", "+ Жоспар тармағын қосу"], ["+ Создать объявление", "+ Хабарландыру құру"], ["+ Добавить лот", "+ Лот қосу"], ["Наименование товара, работы, услуги", "Тауардың, жұмыстың, қызметтің атауы"], ["Единица измерения", "Өлшем бірлігі"], ["Цена за единицу, ₸", "Бірлік бағасы, ₸"], ["Срок закупки (месяц)", "Сатып алу мерзімі (ай)"], ["Основание корректировки", "Түзету негізі"], ["Отправить приглашение", "Шақыру жіберу"], ["Новый сотрудник", "Жаңа қызметкер"], ["Электронная почта для приглашения", "Шақыруға арналған электрондық пошта"], ["Причина", "Себебі"], ["Решение по жалобе", "Шағым бойынша шешім"], ["Удовлетворить жалобу", "Шағымды қанағаттандыру"], ["Отклонить жалобу", "Шағымды қабылдамау"], ["Решение ещё не принято. Срок рассмотрения — 10 рабочих дней.", "Шешім әлі қабылданған жоқ. Қарау мерзімі — 10 жұмыс күні."], ["Комментарий", "Түсініктеме"], ["Дополнение заявки", "Өтінімді толықтыру"], ["Отзыв заявки", "Өтінімді кері қайтару"], ["Не победила", "Жеңбеді"], ["Уже приложено:", "Тіркелген:"], ["Цена договора и порядок оплаты", "Шарт бағасы және төлем тәртібі"], ["Да, есть сертификат СТ-KZ", "Иә, СТ-KZ сертификаты бар"], ["Другая", "Басқа"], ["Российская Федерация", "Ресей Федерациясы"], ["Республика Беларусь", "Беларусь Республикасы"], ["Республика Узбекистан", "Өзбекстан Республикасы"], ["Кыргызская Республика", "Қырғыз Республикасы"], ["Китайская Народная Республика", "Қытай Халық Республикасы"], ["Турецкая Республика", "Түрік Республикасы"], ["Регистрационный номер в стране резидентства", "Резиденттік елдегі тіркеу нөмірі"], ["Налоговый номер (ИНН / TIN)", "Салық нөмірі (ИНН / TIN)"], ["Учредительные документы (с переводом)", "Құрылтай құжаттары (аудармасымен)"], ["Перейти ко входу", "Кіруге өту"], ["Заявление принято", "Өтініш қабылданды"], ["Процедура приостановлена: по закупке есть нерассмотренная жалоба", "Рәсім тоқтатылды: сатып алу бойынша қаралмаған шағым бар"], ["Сначала рассмотрите все заявки: осталось", "Алдымен барлық өтінімдерді қараңыз: қалды"], ["Изменения опубликованы", "Өзгерістер жарияланды"], ["Закупка отменена", "Сатып алу болдырылмады"], ["Итоги подведены, протокол сформирован", "Қорытынды шығарылды, хаттама қалыптастырылды"], ["Подписка сохранена", "Жазылым сақталды"], ["Заявка подана и подписана ЭЦП", "Өтінім берілді және ЭЦҚ-мен қол қойылды"], ["Заявка отозвана", "Өтінім кері қайтарылды"], ["Документы добавлены в заявку", "Құжаттар өтінімге қосылды"], ["Изменения в заявку сохранены", "Өтінімдегі өзгерістер сақталды"], ["Выберите хотя бы один лот", "Кемінде бір лотты таңдаңыз"], ["Приложите документы заявки", "Өтінім құжаттарын тіркеңіз"], ["Приложите документ обеспечения заявки", "Өтінімді қамтамасыз ету құжатын тіркеңіз"], ["Подтвердите согласие с условиями документации", "Құжаттама талаптарына келісіміңізді растаңыз"], ["Жалоба принята к рассмотрению", "Шағым қарауға қабылданды"], ["Решение по жалобе сохранено", "Шағым бойынша шешім сақталды"], ["Организация активирована", "Ұйым белсендірілді"], ["Договор исполнен в полном объёме", "Шарт толық көлемде орындалды"], ["Акт исполнения добавлен", "Орындау актісі қосылды"], ["Договор подписан обеими сторонами и вступил в силу", "Шартқа екі тарап қол қойды және ол күшіне енді"], ["Договор подписан. Ожидается подпись поставщика", "Шартқа қол қойылды. Өнім берушінің қолтаңбасы күтілуде"], ["Объявление опубликовано", "Хабарландыру жарияланды"], ["Приём заявок открыт", "Өтінімдерді қабылдау ашылды"], ["Итоги аннулированы, закупка возвращена на рассмотрение", "Қорытынды жойылды, сатып алу қарауға қайтарылды"], ["Нельзя пересмотреть итоги: по закупке есть подписанные договоры", "Қорытындыны қайта қарауға болмайды: сатып алу бойынша қол қойылған шарттар бар"], ["Дата окончания приёма должна быть позже даты начала", "Қабылдаудың аяқталу күні басталу күнінен кейін болуы керек"], ["Для открытого тендера срок приёма заявок — не менее 15 календарных дней", "Ашық тендер үшін өтінімдерді қабылдау мерзімі — кемінде 15 күнтізбелік күн"], ["Укажите наименование закупки", "Сатып алу атауын көрсетіңіз"], ["Заполните наименование, количество и цену для каждого лота", "Әр лот үшін атауын, санын және бағасын толтырыңыз"], ["Должен остаться хотя бы один лот", "Кемінде бір лот қалуы керек"], ["Выберите файл или укажите номер документа", "Файлды таңдаңыз немесе құжат нөмірін көрсетіңіз"], ["Количество и цена должны быть больше нуля", "Саны мен бағасы нөлден үлкен болуы керек"], ["БИН должен состоять из 12 цифр", "БСН 12 цифрдан тұруы керек"], ["Проверка подписи…", "Қолтаңба тексерілуде…"], ["Запрос к внешним источникам…", "Сыртқы көздерге сұрау…"], ["Лот не состоялся", "Лот өткізілмеді"], ["Заявок по лоту нет", "Лот бойынша өтінімдер жоқ"], ["Заявок не поступило. Закупка будет признана несостоявшейся.", "Өтінімдер түскен жоқ. Сатып алу өтпеді деп танылады."], ["Не представлено", "Ұсынылмаған"], ["Идёт рассмотрение.", "Қаралуда."], ["Закупка отменена.", "Сатып алу болдырылмады."], ["Не состоялся (нет допущенных заявок)", "Өтпеді (жіберілген өтінімдер жоқ)"], ["Подписант", "Қол қоюшы"], ["Дата подписания", "Қол қойылған күні"], ["Нерезидент", "Бейрезидент"], ["шт.", "дана"], ["Рус", "Рус"], ["Қаз", "Қаз"]]);
  const kzw = (x) => KZ.get(x) || x;
  const KZ_RULES = [
    [/^Лотов: (\d+)$/, (m) => 'Лоттар: ' + m[1]],
    [/^Организатор: (.+) · (Товар|Работа|Услуга)$/, (m) => 'Ұйымдастырушы: ' + m[1] + ' · ' + kzw(m[2])],
    [/^Показано с (\d+) по (\d+) из (\d+) записей$/, (m) => m[3] + ' жазбаның ' + m[1] + '–' + m[2] + ' көрсетілген'],
    [/^(Январь|Февраль|Март|Апрель|Май|Июнь|Июль|Август|Сентябрь|Октябрь|Ноябрь|Декабрь) (\d{4})$/, (m) => kzw(m[1]) + ' ' + m[2]],
    [/^Пунктов плана: (\d+)$/, (m) => 'Жоспар тармақтары: ' + m[1]],
    [/^Записей: (\d+)$/, (m) => 'Жазбалар: ' + m[1]],
    [/^План закупок УОГ на (\d+) год$/, (m) => 'УОГ-тың ' + m[1] + ' жылға арналған сатып алу жоспары'],
    [/^Пунктов: (\d+) · сумма: (.+)$/, (m) => 'Тармақтар: ' + m[1] + ' · сомасы: ' + m[2]],
    [/^Общая сумма:$/, () => 'Жалпы сомасы:'],
    [/^Подано заявок:$/, () => 'Берілген өтінімдер:'],
    [/^Исполнено (.+) из (.+)$/, (m) => 'Орындалды: ' + m[1] + ' / ' + m[2]],
    [/^(\d+)% исполнения$/, (m) => m[1] + '% орындалды'],
    [/^Подведены (.+)$/, (m) => 'Шығарылды: ' + m[1]],
    [/^Вход выполнен: (.+)$/, (m) => 'Кіру орындалды: ' + kzw(m[1])],
    [/^Добро пожаловать, (.+)$/, (m) => 'Қош келдіңіз, ' + m[1]],
    [/^Приём заявок завершится автоматически (\S+) в 18:00, после чего заявки будут вскрыты и станут доступны комиссии\.$/, (m) => 'Өтінімдерді қабылдау ' + m[1] + ' сағат 18:00-де автоматты түрде аяқталады, содан кейін өтінімдер ашылып, комиссияға қолжетімді болады.'],
    [/^Приём заявок откроется автоматически (\S+) в 09:00\.$/, (m) => 'Өтінімдерді қабылдау ' + m[1] + ' сағат 09:00-де автоматты түрде ашылады.'],
    [/^Договор (\S+) ожидает вашей подписи$/, (m) => m[1] + ' шарты сіздің қолтаңбаңызды күтуде'],
    [/^Новая закупка по подписке: (.+)$/, (m) => 'Жазылым бойынша жаңа сатып алу: ' + m[1]],
    [/^Закупка (\S+): заявки вскрыты, требуется рассмотрение$/, (m) => m[1] + ' сатып алу: өтінімдер ашылды, қарау қажет'],
    [/^Вы признаны победителем по закупке (\S+)$/, (m) => 'Сіз ' + m[1] + ' сатып алу бойынша жеңімпаз деп танылдыңыз'],
    [/^Ваша заявка по закупке (\S+) (допущена|отклонена)$/, (m) => m[1] + ' сатып алу бойынша өтініміңіз ' + (m[2] === 'допущена' ? 'жіберілді' : 'қабылданбады')],
    [/^Жалоба (\S+) ожидает рассмотрения$/, (m) => m[1] + ' шағымы қарауды күтуде'],
    [/^По закупке (\S+) подана жалоба (\S+)$/, (m) => m[1] + ' сатып алу бойынша ' + m[2] + ' шағымы берілді'],
    [/^По жалобе (\S+) вынесено решение$/, (m) => m[1] + ' шағымы бойынша шешім шығарылды'],
    [/^Новое заявление на регистрацию: (.+)$/, (m) => 'Тіркелуге жаңа өтініш: ' + m[1]],
    [/^Договор (\S+-\d+)$/, (m) => 'Шарт ' + m[1]],
    [/^Жалоба (Ж-\S+)$/, (m) => 'Шағым ' + m[1]],
    [/^Договор № (\S+)$/, (m) => 'Шарт № ' + m[1]],
    [/^· подана (.+)$/, (m) => '· берілді ' + m[1]],
    [/^Условное снижение цены на (\d+)% при наличии сертификата СТ-KZ(\. Квота: лоты с отметкой доступны только отечественным производителям)?$/, (m) => 'СТ-KZ сертификаты болған кезде бағаны ' + m[1] + '%-ға шартты түрде төмендету' + (m[2] ? '. Квота: белгісі бар лоттар тек отандық өндірушілерге қолжетімді' : '')],
    [/^(\d+)% от суммы лота \((.+) по всем лотам\)$/, (m) => 'Лот сомасының ' + m[1] + '%-ы (барлық лоттар бойынша ' + m[2] + ')'],
    [/^При сравнении цен к заявкам отечественных производителей применено условное снижение цены на (\d+)%\.$/, (m) => 'Бағаларды салыстыру кезінде отандық өндірушілердің өтінімдеріне бағаны ' + m[1] + '%-ға шартты төмендету қолданылды.'],
    [/^Условное снижение для отечественных производителей: (\d+)%$/, (m) => 'Отандық өндірушілер үшін шартты төмендету: ' + m[1] + '%'],
    [/^Подходящие закупки, открытые сейчас$/, () => 'Қазір ашық сәйкес сатып алулар'],
    [/^Подписано ЭЦП (.+)$/, (m) => 'ЭЦҚ-мен қол қойылды ' + m[1]],
    [/^Не подписано$/, () => 'Қол қойылмаған'],
    [/^(\d+)\. (.+)$/, (m) => (KZ.has(m[2]) ? m[1] + '. ' + KZ.get(m[2]) : undefined)],
    [/^(\d+) файл\(ов\)$/, (m) => m[1] + ' файл'],
    [/^([^,]+), (.+)$/, (m) => (KZ.has(m[1]) ? KZ.get(m[1]) + ', ' + m[2] : undefined)],
    [/^Закупка отменена: (.+)$/, (m) => 'Сатып алу болдырылмады: ' + m[1]],
    [/^(.+) · осталось (\d+) дн\.$/, (m) => m[1] + ' · ' + m[2] + ' күн қалды'],
    [/^(.+) · сегодня до 18:00$/, (m) => m[1] + ' · бүгін 18:00-ге дейін'],
    [/^(.+) · приём с (.+)$/, (m) => m[1] + ' · қабылдау ' + m[2] + ' бастап'],
    [/^Подана (.+) · (\d+) файл\(ов\)$/, (m) => 'Берілді ' + m[1] + ' · ' + m[2] + ' файл'],
    [/^(Открытый тендер|Запрос ценовых предложений|Из одного источника) · (Товар|Работа|Услуга)$/, (m) => kzw(m[1]) + ' · ' + kzw(m[2])]
  ];
  function trS(t) {
    if (S.lang !== 'kz' || t == null) return t;
    const k = String(t).trim();
    if (!k) return t;
    let r = KZ.get(k);
    if (r === undefined) for (const [re, f] of KZ_RULES) { const m = k.match(re); if (m) { r = f(m); if (r !== undefined) break; } }
    return r === undefined ? t : String(t).replace(k, r);
  }
  function trNode(root) {
    if (S.lang !== 'kz' || !root) return;
    if (root.nodeType === 3) { const v = trS(root.nodeValue); if (v !== root.nodeValue) root.nodeValue = v; return; }
    if (root.nodeType !== 1 || /^(SCRIPT|STYLE)$/.test(root.tagName)) return;
    const attrs = (el) => ['placeholder', 'title', 'aria-label'].forEach((a) => { if (el.hasAttribute && el.hasAttribute(a)) { const v = trS(el.getAttribute(a)); if (v !== el.getAttribute(a)) el.setAttribute(a, v); } });
    attrs(root);
    const w = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let n;
    while ((n = w.nextNode())) {
      if (n.nodeType === 3) { if (n.parentNode && /^(SCRIPT|STYLE)$/.test(n.parentNode.tagName)) continue; const v = trS(n.nodeValue); if (v !== n.nodeValue) n.nodeValue = v; }
      else attrs(n);
    }
  }
  function translateAll() { trNode(document.body); }
  new MutationObserver((ms) => { if (S.lang !== 'kz') return; ms.forEach((m) => m.addedNodes.forEach(trNode)); })
    .observe(document.body, { childList: true, subtree: true });

  render();
  translateAll();
})();
