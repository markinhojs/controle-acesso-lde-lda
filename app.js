/* Controle de Acesso LDE/LDA — versão externa (frontend)
 *
 * COMO FUNCIONA
 * - Sem backend configurado, o aplicativo roda em MODO DEMONSTRAÇÃO e
 *   guarda os registros no navegador (localStorage). Nada vai para a
 *   planilha do Google nesse modo.
 * - Com o backend configurado (Google Apps Script, ver Code.gs e
 *   README.md), cada solicitação, aprovação, entrada, saída, baixa e
 *   observação é gravada na planilha do Google em tempo real.
 *
 * CONFIGURAÇÃO: cole aqui a URL do Apps Script implantado como app da
 * Web (termina em /exec). Ex.:
 *   const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfy.../exec";
 */
const APPS_SCRIPT_URL = "https://script.google.com/macros/s/AKfycbz9_LcPejgAm_HlpvW9Ur0s7E7mNZCGgNFFrvaL0G_gAEa8A_9JDiGssDgAbdtbU5J5/exec"; // <-- COLE AQUI A URL DO APPS SCRIPT (/exec)

const LOCAIS = [
  { codigo: "ARM-01", nome: "Armazém 1", tipo: "Armazém" },
  { codigo: "ARM-02", nome: "Armazém 2", tipo: "Armazém" },
  { codigo: "ARM-03", nome: "Armazém 3", tipo: "Armazém" },
  { codigo: "ARM-04", nome: "Armazém 4", tipo: "Armazém" },
  { codigo: "ARM-05", nome: "Armazém 5", tipo: "Armazém" },
  { codigo: "ARM-06", nome: "Armazém 6", tipo: "Armazém" },
  { codigo: "ARM-07", nome: "Armazém 7", tipo: "Armazém" },
  { codigo: "PAT-01", nome: "Pátio 1", tipo: "Pátio" },
  { codigo: "PAT-02", nome: "Pátio 2", tipo: "Pátio" },
  { codigo: "COR-05", nome: "TR 05", tipo: "Esteira" },
  { codigo: "COR-07", nome: "TR 07", tipo: "Esteira" },
  { codigo: "COR-11", nome: "TR 11", tipo: "Esteira" },
  { codigo: "COR-13", nome: "TR 13", tipo: "Esteira" },
  { codigo: "COR-19", nome: "TR 19", tipo: "Esteira" },
  { codigo: "SHI-01", nome: "Ship Loading", tipo: "Ship Loading" }
];

const TURNOS = ["00h às 08h", "08h às 16h", "16h à 00h"];
const TECNICOS_BASE = ["Silas", "Ketlyn", "Fred", "Christian", "Hélio"];
const STATUSES = ["Aguardando aprovação", "Aprovado", "Negado", "Aguardando avaliação técnica", "Encerrado"];

/* Filtro do Quadro do Operador: por padrão ("ativos") mostra tudo exceto
   Encerrado; "Todos" ("") mostra todos os status, incluindo Encerrado;
   um status específico mostra só aquele status. */
function filtrarQuadro(rows, filtro) {
  if (filtro === "ativos") return rows.filter(x => x.status !== "Encerrado");
  if (!filtro) return rows.slice();
  return rows.filter(x => x.status === filtro);
}

const app = document.getElementById("app");
const DEMO_KEY = "lde_lda_demo_v1";

function isDemo() { return !APPS_SCRIPT_URL; }
function nowBR() {
  return new Date().toLocaleString("pt-BR", { timeZone: "America/Fortaleza" });
}
function hojeBR() {
  return new Date().toLocaleDateString("pt-BR", { timeZone: "America/Fortaleza" });
}
function esc(s) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}
function statusClass(s) {
  if (s === "Aprovado") return "aprovado";
  if (s === "Negado") return "negado";
  if (s === "Aguardando avaliação técnica") return "avaliacao";
  if (s === "Encerrado") return "encerrado";
  return "aguardando";
}
function localNome(codigo) {
  const l = LOCAIS.find(x => x.codigo === codigo || x.nome === codigo);
  return l ? l.nome : codigo;
}

/* ---------- armazenamento ---------- */
function demoLoad() {
  try { return JSON.parse(localStorage.getItem(DEMO_KEY) || "[]"); } catch (e) { return []; }
}
function demoSave(rows) { localStorage.setItem(DEMO_KEY, JSON.stringify(rows)); }

async function api(action, payload) {
  if (isDemo()) return demoApi(action, payload);
  const res = await fetch(APPS_SCRIPT_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(Object.assign({ action }, payload || {}))
  });
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || "Erro no servidor");
  return data;
}

/* Modo demonstração: mesmas regras do servidor, só que no navegador.
   Códigos sequenciais por mês, prefixo por local, 1 a 10000. */
function demoApi(action, p) {
  const rows = demoLoad();
  const mes = new Date().toISOString().slice(0, 7); // YYYY-MM
  if (action === "list") return { ok: true, rows, demo: true };
  if (action === "submit") {
    const criados = [];
    // Mesmo lote e mesmo nº de solicitação para todas as pessoas deste envio.
    const lote = gerarLoteDemo();
    const numeroSolicitacao = proximoNumeroSolicitacaoDemo(rows);
    for (const nome of p.pessoas) {
      const row = {
        id: "REQ-" + Date.now() + "-" + Math.floor(Math.random() * 10000),
        dataSolicitacao: nowBR(), nome, empresa: p.empresa, local: p.local,
        atividade: p.atividade, status: "Aguardando aprovação", codigo: "",
        horarioAcesso: p.horarioAcesso, horarioEntrada: "", horarioSaida: "",
        turno: p.turno, tecnico: "", observacao: "", lote: lote,
        numSolicitacao: String(numeroSolicitacao)
      };
      rows.push(row); criados.push(row);
    }
    demoSave(rows);
    return { ok: true, criados, demo: true, numeroSolicitacao: numeroSolicitacao, lote: lote };
  }
  const row = rows.find(r => String(r.id) === String(p.id));
  if (!row) throw new Error("Registro não encontrado");
  if (action === "approve") {
    if (!p.tecnico) throw new Error("Informe o técnico responsável do turno");
    row.status = "Aprovado"; row.tecnico = p.tecnico;
    row.codigo = proximoCodigoDemo(rows, mes, row.local);
  }
  if (action === "deny") { row.status = "Negado"; row.observacao = p.observacao || row.observacao; }
  if (action === "avaliacao") row.status = "Aguardando avaliação técnica";
  if (action === "entry") {
    if (row.status !== "Aprovado") throw new Error("Só é possível entrar depois da aprovação");
    row.horarioEntrada = nowBR();
  }
  if (action === "exit") {
    if (row.status !== "Aprovado") throw new Error("Só é possível sair depois da aprovação e da entrada");
    if (!row.horarioEntrada) throw new Error("Confirme a entrada antes da saída");
    row.horarioSaida = nowBR();
    row.status = "Encerrado"; // saída confirmada: encerra o acesso
  }
  if (action === "baixa") {
    row.horarioSaida = row.horarioSaida || nowBR();
    if (row.status === "Aprovado") row.status = "Encerrado"; // baixa do operador: encerra o acesso
    row.observacao = p.observacao || row.observacao;
  }
  if (action === "observe") row.observacao = p.observacao || "";
  demoSave(rows);
  return { ok: true, row, demo: true };
}
/* Lote de um envio: o mesmo para todas as pessoas da mesma solicitação,
   diferente entre envios. Formato: LOTE-AAAAMMDD-HHMMSS-XXXX. */
function gerarLoteDemo() {
  const d = new Date();
  const p2 = n => String(n).padStart(2, "0");
  const base = d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + "-" +
    p2(d.getHours()) + p2(d.getMinutes()) + p2(d.getSeconds());
  return "LOTE-" + base + "-" + String(Math.floor(Math.random() * 10000)).padStart(4, "0");
}
/* Número de solicitação sequencial por envio (não por pessoa): começa
   em 1 e soma 1 a cada envio, sem zerar por mês. O mesmo número vai
   para todas as pessoas daquele envio. */
function proximoNumeroSolicitacaoDemo(rows) {
  const key = DEMO_KEY + "_seq_solicitacao";
  const guardado = localStorage.getItem(key);
  let n;
  if (guardado != null && guardado !== "") {
    n = parseInt(guardado, 10) || 0;
  } else {
    n = 0;
    for (const r of rows || []) {
      const v = parseInt(r.numSolicitacao, 10);
      if (v && v > n) n = v;
    }
  }
  n = n + 1;
  localStorage.setItem(key, String(n));
  return n;
}
/* Chave de agrupamento de uma solicitação: o lote, quando existe; para
   linhas antigas (sem lote) ou no modo demonstração, empresa+local+
   atividade+turno+horário de acesso+data da solicitação. */
function chaveGrupo(r) {
  if (r.lote) return "lote:" + r.lote;
  return "fb:" + [r.empresa, r.local, r.atividade, r.turno, r.horarioAcesso, r.dataSolicitacao].join("|");
}
function agruparPorLote(rows) {
  const grupos = [];
  const porChave = {};
  for (const r of rows) {
    const chave = chaveGrupo(r);
    if (!porChave[chave]) {
      porChave[chave] = { chave, linhas: [], pendentes: [] };
      grupos.push(porChave[chave]);
    }
    porChave[chave].linhas.push(r);
    if (r.status === "Aguardando aprovação") porChave[chave].pendentes.push(r);
  }
  return grupos;
}
function prefixo(local) {
  if (/Armazém/.test(local)) return "LDA-";
  if (/^(TR|Correia)/.test(local)) return "LDE-";
  if (/Pátio/.test(local)) return "PAT-";
  if (/Ship/.test(local)) return "SHI-";
  return "LDE-";
}
function proximoCodigoDemo(rows, mes, local) {
  const usados = new Set(rows.filter(r => r.codigo).map(r => r.codigo));
  let n = (demoLoad().length ? 0 : 0);
  // contador do mês guardado à parte
  const key = DEMO_KEY + "_seq_" + mes;
  n = parseInt(localStorage.getItem(key) || "0", 10) || 0;
  let codigo = "";
  for (let tentativas = 0; tentativas < 10000; tentativas++) {
    n = n >= 10000 ? 1 : n + 1;
    codigo = prefixo(local) + String(n).padStart(4, "0");
    if (!usados.has(codigo)) break;
  }
  localStorage.setItem(key, String(n));
  return codigo;
}
function tecnicosUsados(rows) {
  const vistos = [];
  for (const r of rows) if (r.tecnico && !vistos.includes(r.tecnico)) vistos.push(r.tecnico);
  const todos = TECNICOS_BASE.slice();
  for (const t of vistos) if (!todos.includes(t)) todos.push(t);
  return todos;
}

/* ---------- telas ---------- */
function bannerDemo() {
  if (!isDemo()) return "";
  return '<div class="banner"><strong>Modo demonstração.</strong> ' +
    'Nenhum backend configurado: os registros ficam só neste navegador e ' +
    '<strong>não</strong> vão para a planilha do Google. Para ligar à planilha, ' +
    'implante o <code>Code.gs</code> como app da Web e cole a URL em <code>app.js</code> ' +
    '(ver README.md).</div>';
}
function navAtivo() {
  const h = location.hash || "#/";
  document.querySelectorAll("[data-nav]").forEach(a => {
    a.classList.toggle("active", a.getAttribute("href") === h || (h === "#/" && a.getAttribute("href") === "#/"));
  });
}

async function render() {
  const hash = location.hash || "#/";
  // Tela do cliente (#/solicitar) e de monitoramento (#/monitor/...) não
  // mostram o menu de navegação: quem abre por esses links só vê aquela
  // tela e não consegue pular para Quadro, Locais ou Planilha pelo menu.
  const nav = document.querySelector("nav");
  if (nav) nav.style.display = (hash.startsWith("#/solicitar") || hash.startsWith("#/monitor")) ? "none" : "";
  navAtivo();
  try {
    if (hash.startsWith("#/solicitar")) return renderSolicitar();
    if (hash.startsWith("#/quadro")) return renderQuadro();
    if (hash.startsWith("#/monitor")) return renderMonitorGeral(); // com ou sem código de local, sempre o painel geral
    if (hash.startsWith("#/locais")) return renderLocais();
    if (hash.startsWith("#/planilha")) return renderPlanilha();
    return renderInicio();
  } catch (e) {
    app.innerHTML = '<div class="card"><h2>Não foi possível carregar</h2><p>' + esc(e.message) + '</p></div>';
  }
}

function renderInicio() {
  app.innerHTML = bannerDemo() + `
  <div class="card">
    <h2>Controle de Acesso LDE/LDA</h2>
    <p>Liberação de acesso de esteiras e de armazém. Cada pessoa solicitada tem o seu próprio código de liberação.</p>
    <p><a href="#/solicitar"><button>Solicitar Acesso</button></a>
    <a href="#/quadro"><button class="secondary">Quadro do Operador</button></a>
    <a href="#/locais"><button class="ghost">Locais</button></a>
    <a href="#/monitor"><button class="secondary">Painel de Monitoramento</button></a></p>
    <h3>Como funciona</h3>
    <ol>
      <li>A pessoa solicita o acesso pelo link do WhatsApp (#/solicitar).</li>
      <li>O pedido cai na planilha do Google em tempo real e no Quadro do operador.</li>
      <li>O operador aprova e indica o técnico responsável do turno. O código de liberação aparece para a pessoa e fica registrado na planilha.</li>
      <li>A pessoa confirma a entrada e, ao sair do local, confirma a saída — com hora de entrada e hora de saída registradas.</li>
      <li>A cada passagem de turno (00h, 08h e 16h), o Quadro lembra quem ainda não deu baixa.</li>
    </ol>
  </div>`;
}

function renderSolicitar() {
  const locaisOpts = LOCAIS.map(l => `<option value="${esc(l.nome)}">${esc(l.nome)}</option>`).join("");
  const turnosHtml = TURNOS.map((t, i) =>
    `<label><input type="radio" name="turno" value="${esc(t)}" ${i === 1 ? "checked" : ""}> ${esc(t)}</label>`).join("");
  app.innerHTML = bannerDemo() + `
  <div class="card">
    <h2>Solicitar Acesso</h2>
    <p class="hint">Preencha uma pessoa por linha. Cada nome gera uma solicitação e um código de liberação próprio.</p>
    <form id="form-solicitar">
      <label for="empresa">Empresa</label>
      <input id="empresa" required>
      <label for="local">Local que quer acessar</label>
      <select id="local">${locaisOpts}</select>
      <label for="atividade">Tipo de atividade</label>
      <input id="atividade" required>
      <label>Turno do acesso</label>
      <div class="radio-row">${turnosHtml}</div>
      <label for="horarioAcesso">Horário de acesso (previsto)</label>
      <input id="horarioAcesso" type="time" required>
      <label for="pessoas">Pessoas (um nome por linha)</label>
      <textarea id="pessoas" required placeholder="Ex.: Maria Silva&#10;João Santos"></textarea>
      <p><button type="submit">Enviar solicitação</button></p>
    </form>
    <div id="resultado"></div>
  </div>
  <div class="card">
    <h2>Acompanhar minha solicitação</h2>
    <p class="hint">Digite o <strong>nº da solicitação</strong> (ex.: 47) para ver todas as pessoas daquele pedido, ou o nome de uma pessoa exatamente como foi enviado.</p>
    <input id="buscar-nome" placeholder="Nº da solicitação ou nome">
    <p><button class="secondary" id="btn-buscar">Buscar</button></p>
    <div id="meus-pedidos"></div>
  </div>`;
  document.getElementById("form-solicitar").addEventListener("submit", async ev => {
    ev.preventDefault();
    const pessoas = document.getElementById("pessoas").value.split("\n").map(s => s.trim()).filter(Boolean);
    const payload = {
      empresa: document.getElementById("empresa").value.trim(),
      local: document.getElementById("local").value,
      atividade: document.getElementById("atividade").value.trim(),
      turno: (document.querySelector('input[name="turno"]:checked') || {}).value,
      horarioAcesso: document.getElementById("horarioAcesso").value,
      pessoas
    };
    const out = document.getElementById("resultado");
    out.innerHTML = "<p>Enviando…</p>";
    try {
      const r = await api("submit", payload);
      const numero = r.numeroSolicitacao || (r.criados && r.criados[0] && r.criados[0].numSolicitacao) || "";
      out.innerHTML = (numero
        ? "<p style=\"font-size:1.2em\"><strong>Sua solicitação é o nº " + esc(String(numero)) + " — guarde este número para acompanhar.</strong></p>"
        : "") +
        "<p><strong>Solicitação enviada.</strong> Status: Aguardando aprovação. " +
        "Acompanhe abaixo com o nº da solicitação — o código de liberação aparece aqui quando o operador aprovar.</p>" +
        (isDemo() ? "" : "<p class=\"hint\">O pedido já caiu na planilha do Google.</p>");
      document.getElementById("buscar-nome").value = numero ? String(numero) : (pessoas[0] || "");
      buscarMeusPedidos();
    } catch (e) { out.innerHTML = "<p>Erro: " + esc(e.message) + "</p>"; }
  });
  document.getElementById("btn-buscar").addEventListener("click", buscarMeusPedidos);
}
async function buscarMeusPedidos() {
  const termo = document.getElementById("buscar-nome").value.trim();
  const box = document.getElementById("meus-pedidos");
  if (!termo) { box.innerHTML = "<p class=\"hint\">Digite o nº da solicitação ou o nome para buscar.</p>"; return; }
  const r = await api("list", {});
  // Só dígitos: busca pelo nº da solicitação; qualquer outra coisa: por nome.
  const soNumero = /^\d+$/.test(termo);
  const meus = (r.rows || []).filter(x => soNumero
    ? String(x.numSolicitacao || "") === termo
    : (x.nome || "").toLowerCase().includes(termo.toLowerCase()));
  if (!meus.length) { box.innerHTML = "<p>Nenhuma solicitação encontrada" + (soNumero ? " com o nº " + esc(termo) : " com esse nome") + ".</p>"; return; }
  // Quando o resultado é um lote (várias pessoas do mesmo nº de
  // solicitação), mostra o grupo com os botões de entrada/saída de todos.
  const numeros = [...new Set(meus.map(x => String(x.numSolicitacao || "")))];
  let grupoHtml = "";
  if (meus.length > 1 && numeros.length === 1 && numeros[0]) {
    const paraEntrar = meus.filter(x => x.status === "Aprovado" && !x.horarioEntrada);
    const paraSair = meus.filter(x => x.horarioEntrada && !x.horarioSaida);
    grupoHtml = `<div class="card">
      <strong>Solicitação nº ${esc(numeros[0])} — ${meus.length} pessoas</strong><br>
      <span class="hint">${esc(meus[0].empresa || "")} · ${esc(meus[0].local || "")} · ${esc(meus[0].atividade || "")}</span>
      <p>
        ${paraEntrar.length ? `<button data-acao-lote="entry" data-ids="${paraEntrar.map(x => esc(x.id)).join(",")}">Confirmar entrada de todos (${paraEntrar.length})</button>` : ""}
        ${paraSair.length ? `<button data-acao-lote="exit" data-ids="${paraSair.map(x => esc(x.id)).join(",")}">Confirmar saída de todos (${paraSair.length})</button>` : ""}
      </p>
      <p class="hint" data-lote-msg></p>
    </div>`;
  }
  box.innerHTML = grupoHtml + meus.map(rowHtmlSolicitante).join("");
  ligarBotoesSolicitante(box);
}
function rowHtmlSolicitante(r) {
  return `<div class="card">
    <strong>${esc(r.nome)}</strong> — ${esc(r.empresa)} · ${esc(r.local)}<br>
    ${r.numSolicitacao ? `<span class="hint">Solicitação nº <strong>${esc(String(r.numSolicitacao))}</strong></span><br>` : ""}
    <span class="pill ${statusClass(r.status)}">${esc(r.status)}</span>
    ${r.codigo ? ` <strong>Código de liberação: ${esc(r.codigo)}</strong>` : ""}<br>
    <span class="hint">Turno: ${esc(r.turno || "")} · Acesso previsto: ${esc(r.horarioAcesso || "")} ·
    Solicitado em: ${esc(r.dataSolicitacao || "")}<br>
    Entrada: ${esc(r.horarioEntrada || "—")} · Saída: ${esc(r.horarioSaida || "—")}</span>
    ${r.status === "Encerrado" ? `<br><span><strong>Encerrado</strong> — baixa registrada em ${esc(r.horarioSaida || "—")}</span>` : ""}
    <p>
      ${r.status === "Aprovado" && !r.horarioEntrada ? `<button data-acao="entry" data-id="${esc(r.id)}">Confirmar entrada</button>` : ""}
      ${r.horarioEntrada && !r.horarioSaida ? `<button data-acao="exit" data-id="${esc(r.id)}">Confirmar saída</button>` : ""}
      ${r.status !== "Aprovado" && r.status !== "Encerrado" ? `<span class="hint">Confirmar entrada só fica disponível depois da aprovação e da liberação do código.</span>` : ""}
    </p>
  </div>`;
}
function ligarBotoesSolicitante(box) {
  box.querySelectorAll("[data-acao]").forEach(b => b.addEventListener("click", async () => {
    try { await api(b.dataset.acao, { id: b.dataset.id }); buscarMeusPedidos(); }
    catch (e) { alert("Erro: " + e.message); }
  }));
  // Entrada/saída em lote pelo solicitante: confirma uma a uma as
  // pessoas elegíveis do lote (entrada só para Aprovadas sem entrada;
  // saída só para quem já entrou e não saiu).
  box.querySelectorAll("[data-acao-lote]").forEach(b => b.addEventListener("click", async () => {
    const ids = (b.dataset.ids || "").split(",").filter(Boolean);
    const msg = box.querySelector("[data-lote-msg]");
    b.disabled = true;
    try {
      let n = 0;
      for (const id of ids) {
        await api(b.dataset.acaoLote, { id });
        n++;
        if (msg) msg.textContent = "Confirmando " + n + " de " + ids.length + "…";
      }
      buscarMeusPedidos();
    } catch (e) {
      alert("Erro: " + e.message);
      buscarMeusPedidos();
    }
  }));
}

async function renderQuadro() {
  const r = await api("list", {});
  const rows = r.rows || [];
  const dentro = rows.filter(x => x.horarioEntrada && !x.horarioSaida);
  const aguardando = rows.filter(x => x.status === "Aguardando aprovação");
  const tecnicos = tecnicosUsados(rows);
  const tecOpts = tecnicos.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join("") +
    '<option value="__outro__">Outro técnico — digitar o nome</option>';
  app.innerHTML = bannerDemo() + `
  <div class="card reminder">
    <h2>Lembrete de passagem de turno — 00h, 08h e 16h</h2>
    <p><strong>${dentro.length} pessoa(s) ainda não deram baixa.</strong> Confira se ainda estão dentro do local. Se não estiverem, dê a baixa pelo Quadro e deixe uma observação na planilha para advertência.</p>
    ${dentro.length ? "<ul>" + dentro.map(x => `<li>${esc(x.nome)} — ${esc(x.local)} · entrou ${esc(x.horarioEntrada)}</li>`).join("") + "</ul>" : "<p>Ninguém dentro no momento.</p>"}
    <p class="hint">O lembrete é atualizado sempre que o Quadro está aberto. O aviso para o WhatsApp é um texto pronto para copiar, não é envio automático.</p>
  </div>
  <div class="card">
    <h2>Quadro do Operador</h2>
    <p class="hint">Aguardando aprovação: ${aguardando.length} · Dentro agora: ${dentro.length} · Total: ${rows.filter(x => x.status !== "Encerrado").length}</p>
    <label for="filtro-status">Filtrar por status</label>
    <select id="filtro-status">
      <option value="ativos">Em andamento (sem encerrados)</option>
      <option value="">Todos (inclui encerrados)</option>
      ${STATUSES.map(s => `<option>${esc(s)}</option>`).join("")}
    </select>
    <div id="lista-quadro"></div>
  </div>`;
  const lista = document.getElementById("lista-quadro");
  function desenhar(filtro) {
    // Por padrão o Quadro mostra só quem está em andamento (sem
    // Encerrado); o filtro "Encerrado" ou "Todos" permite consultar
    // quem deu baixa (só fica na planilha, no total de baixas e no
    // acompanhamento do cliente fora do filtro).
    const filtrados = filtrarQuadro(rows, filtro);
    if (!filtrados.length) { lista.innerHTML = "<p>Nenhum registro.</p>"; return; }
    // Cartões de aprovação em lote: um por solicitação com mais de uma
    // pessoa Aguardando aprovação (agrupada pelo lote, ou pelo fallback
    // empresa+local+atividade+turno+horário+data para linhas antigas).
    const grupos = agruparPorLote(filtrados).filter(g => g.pendentes.length > 1);
    const gruposHtml = grupos.map((g, gi) => {
      const ref = g.pendentes[0];
      return `
    <div class="card">
      <strong>Solicitação com ${g.pendentes.length} pessoas aguardando aprovação</strong>${ref.numSolicitacao ? ` — nº ${esc(String(ref.numSolicitacao))}` : ""}<br>
      <span class="hint">${esc(ref.empresa || "")} · ${esc(ref.local || "")} · ${esc(ref.atividade || "")} ·
      Turno: ${esc(ref.turno || "")} · Acesso: ${esc(ref.horarioAcesso || "")} ·
      Solicitado em: ${esc(ref.dataSolicitacao || "")}</span><br>
      ${g.pendentes.map(x => esc(x.nome)).join(" · ")}
      <p>
        <label>Técnico responsável do turno (só o operador)</label>
        <select data-tecnico-grupo="${gi}">${tecOpts}</select>
        <input data-tecnico-grupo-nome="${gi}" placeholder="Nome do técnico (se for outro)" style="display:none">
        <br>
        <button data-aprovar-grupo="${gi}">Aprovar todos desta solicitação (${g.pendentes.length} pessoas)</button>
      </p>
      <p class="hint" data-grupo-msg="${gi}"></p>
    </div>`;
    }).join("");
    lista.innerHTML = gruposHtml + filtrados.map(x => `
    <div class="card">
      <strong>${esc(x.nome)}</strong> — ${esc(x.empresa)} · ${esc(x.local)}<br>
      ${x.numSolicitacao ? `<span class="hint">Solicitação nº <strong>${esc(String(x.numSolicitacao))}</strong></span><br>` : ""}
      <span class="pill ${statusClass(x.status)}">${esc(x.status)}</span>
      ${x.codigo ? ` <strong>Código: ${esc(x.codigo)}</strong>` : ""}<br>
      <span class="hint">${esc(x.atividade || "")} · Turno: ${esc(x.turno || "")} · Acesso: ${esc(x.horarioAcesso || "")} ·
      Solicitado em: ${esc(x.dataSolicitacao || "")}<br>
      Entrada: ${esc(x.horarioEntrada || "—")} · Saída: ${esc(x.horarioSaida || "—")} ·
      Técnico: ${esc(x.tecnico || "—")}<br>
      Observação: ${esc(x.observacao || "—")}</span>
      ${x.status === "Encerrado" ? "" : `
      <p>
        <label>Técnico responsável do turno (só o operador)</label>
        <select data-tecnico="${esc(x.id)}">${tecOpts}</select>
        <input data-tecnico-nome="${esc(x.id)}" placeholder="Nome do técnico (se for outro)" style="display:none">
        <br>
        <button data-acao="approve" data-id="${esc(x.id)}">Aprovar e gerar código</button>
        <button data-acao="deny" data-id="${esc(x.id)}" class="ghost">Negar</button>
        <button data-acao="avaliacao" data-id="${esc(x.id)}" class="ghost">Aguardando avaliação técnica</button>
        <button data-acao="baixa" data-id="${esc(x.id)}" class="secondary">Dar baixa</button>
      </p>`}
      <p>
        <input data-obs="${esc(x.id)}" placeholder="Observação (vai para a planilha)" value="${esc(x.observacao || "")}">
        <button data-acao="observe" data-id="${esc(x.id)}" class="secondary">Salvar observação</button>
      </p>
    </div>`).join("");
    lista.querySelectorAll("[data-tecnico]").forEach(sel => sel.addEventListener("change", () => {
      const input = lista.querySelector(`[data-tecnico-nome="${sel.dataset.tecnico}"]`);
      input.style.display = sel.value === "__outro__" ? "block" : "none";
    }));
    lista.querySelectorAll("[data-acao]").forEach(b => b.addEventListener("click", async () => {
      const id = b.dataset.id;
      const sel = lista.querySelector(`[data-tecnico="${id}"]`);
      const nomeManual = (lista.querySelector(`[data-tecnico-nome="${id}"]`) || {}).value || "";
      const tecnico = sel && sel.value === "__outro__" ? nomeManual.trim() : (sel ? sel.value : "");
      const obs = (lista.querySelector(`[data-obs="${id}"]`) || {}).value || "";
      try {
        if (b.dataset.acao === "approve" && !tecnico) { alert("Informe o técnico responsável do turno antes de aprovar."); return; }
        await api(b.dataset.acao, { id, tecnico, observacao: obs });
        renderQuadro();
      } catch (e) { alert("Erro: " + e.message); }
    }));
    // Aprovação em lote: aprova uma a uma as pessoas pendentes do grupo,
    // cada uma com o seu código sequencial, e atualiza o Quadro.
    lista.querySelectorAll("[data-tecnico-grupo]").forEach(sel => sel.addEventListener("change", () => {
      const input = lista.querySelector(`[data-tecnico-grupo-nome="${sel.dataset.tecnicoGrupo}"]`);
      if (input) input.style.display = sel.value === "__outro__" ? "block" : "none";
    }));
    lista.querySelectorAll("[data-aprovar-grupo]").forEach(b => b.addEventListener("click", async () => {
      const gi = parseInt(b.dataset.aprovarGrupo, 10);
      const grupo = grupos[gi];
      if (!grupo) return;
      const sel = lista.querySelector(`[data-tecnico-grupo="${gi}"]`);
      const nomeManual = (lista.querySelector(`[data-tecnico-grupo-nome="${gi}"]`) || {}).value || "";
      const tecnico = sel && sel.value === "__outro__" ? nomeManual.trim() : (sel ? sel.value : "");
      const msg = lista.querySelector(`[data-grupo-msg="${gi}"]`);
      if (!tecnico) { alert("Informe o técnico responsável do turno antes de aprovar."); return; }
      b.disabled = true;
      try {
        let n = 0;
        for (const pessoa of grupo.pendentes) {
          await api("approve", { id: pessoa.id, tecnico });
          n++;
          if (msg) msg.textContent = "Aprovando " + n + " de " + grupo.pendentes.length + "…";
        }
        renderQuadro();
      } catch (e) {
        alert("Erro: " + e.message);
        renderQuadro();
      }
    }));
  }
  document.getElementById("filtro-status").addEventListener("change", ev => desenhar(ev.target.value));
  desenhar("ativos");
  setInterval(() => { if ((location.hash || "#/") === "#/quadro") renderQuadro(); }, 30000);
}

async function renderLocais() {
  const r = await api("list", {});
  const rows = r.rows || [];
  app.innerHTML = bannerDemo() + `
  <div class="card"><h2>Locais — quem está dentro</h2>
  <p class="hint">15 locais: Armazéns 1 a 7, Pátios 1 e 2, TRs 05, 07, 11, 13 e 19, e Ship Loading.</p></div>
  <div class="grid">` + LOCAIS.map(l => {
    const n = rows.filter(x => x.local === l.nome && x.horarioEntrada && !x.horarioSaida).length;
    return `<div class="local-card"><strong>${esc(l.nome)}</strong><br>
      <span class="count ${n ? "" : "zero"}">${n}</span> pessoa(s) dentro<br>
      <a href="#/monitor">Ver painel de monitoramento</a></div>`;
  }).join("") + `</div>`;
}

/* "Dentro": Aprovado, com horário de entrada registrado e sem horário de saída. */
function estaDentro(r) {
  return r.status === "Aprovado" && r.horarioEntrada && !r.horarioSaida;
}

/* Painel geral de monitoramento (#/monitor): todos os locais com gente
   dentro, em tempo real. Locais vazios não aparecem; se não houver
   ninguém em nenhum local, mostra a mensagem de local vazio. No final,
   os totais: quantos solicitaram, quantos estão dentro e quantos já
   deram baixa. Atualiza sozinho a cada 30 segundos. */
async function renderMonitorGeral() {
  const r = await api("list", {});
  const rows = r.rows || [];
  const dentro = rows.filter(estaDentro);
  // Já deram baixa: quem tem horário de saída (ou status Encerrado).
  const deramBaixa = rows.filter(x => x.horarioSaida || x.status === "Encerrado");
  // Agrupa quem está dentro por local, na ordem da lista de locais
  // (nomes de local fora da lista, se houver, entram no final).
  const porLocal = {};
  for (const x of dentro) {
    if (!porLocal[x.local]) porLocal[x.local] = [];
    porLocal[x.local].push(x);
  }
  const nomesExtras = Object.keys(porLocal).filter(n => !LOCAIS.some(l => l.nome === n)).sort();
  const ordem = LOCAIS.filter(l => porLocal[l.nome]).concat(nomesExtras.map(n => ({ nome: n, codigo: "" })));
  /* Visual igual ao do slide da apresentação (Monitoramento geral):
     cada local ocupado é uma linha — nome do local + empresa e atividade
     à esquerda, selo "N dentro" à direita — com os nomes de quem está lá
     embaixo, em letra pequena. Os totais no final são três caixas, como
     no slide: solicitaram / estão dentro / deram baixa. */
  const cards = ordem.map(l => {
    const pessoas = porLocal[l.nome];
    const empresas = [...new Set(pessoas.map(x => x.empresa).filter(Boolean))];
    const atividades = [...new Set(pessoas.map(x => x.atividade).filter(Boolean))];
    const sub = [empresas.join(", "), atividades.join(", ")].filter(Boolean).join(" · ") || "—";
    return `<div class="monitor-row">
      <div class="monitor-top">
        <div class="monitor-who"><strong>${esc(l.nome)}</strong><span>${esc(sub)}</span></div>
        <div class="monitor-pill">${pessoas.length} dentro</div>
      </div>
      <ul class="monitor-names">${pessoas.map(x => `<li>${esc(x.nome)}${x.codigo ? ` — código ${esc(x.codigo)}` : ""} · entrou ${esc(x.horarioEntrada)}</li>`).join("")}</ul>
    </div>`;
  }).join("");
  app.innerHTML = bannerDemo() + `
  <div class="card">
    <h2>Painel de Monitoramento</h2>
    <p class="hint">Quem está dentro de cada local, em tempo real — atualizado a cada 30 segundos. Locais sem ninguém dentro não aparecem aqui.</p>
  </div>
  ${ordem.length ? `<div class="monitor-panel">${cards}</div>` : `<div class="card monitor-vazio"><p><strong>Não há ninguém nos armazéns nem nas esteiras no momento.</strong></p></div>`}
  <div class="monitor-totals-grid">
    <div class="monitor-total"><span class="n">${rows.length}</span><span class="l">solicitaram</span></div>
    <div class="monitor-total"><span class="n">${dentro.length}</span><span class="l">estão dentro</span></div>
    <div class="monitor-total"><span class="n">${deramBaixa.length}</span><span class="l">deram baixa</span></div>
  </div>`;
  setTimeout(() => { const h = location.hash || ""; if (h.startsWith("#/monitor")) renderMonitorGeral(); }, 30000);
}

async function renderPlanilha() {
  const r = await api("list", {});
  const rows = r.rows || [];
  const linhas = rows.map(x => `<tr>
    <td>${esc(x.dataSolicitacao || "")}</td><td>${esc(x.nome)}</td><td>${esc(x.empresa)}</td>
    <td>${esc(x.local)}</td><td>${esc(x.atividade || "")}</td><td>${esc(x.status)}</td>
    <td><strong>${esc(x.codigo || "")}</strong></td><td>${esc(x.horarioAcesso || "")}</td>
    <td>${esc(x.horarioEntrada || "")}</td><td>${esc(x.horarioSaida || "")}</td>
    <td>${esc(x.turno || "")}</td><td>${esc(x.tecnico || "")}</td><td>${esc(x.observacao || "")}</td><td>${esc(x.lote || "")}</td><td><strong>${esc(String(x.numSolicitacao || ""))}</strong></td>
  </tr>`).join("");
  app.innerHTML = bannerDemo() + `
  <div class="card">
    <h2>Planilha</h2>
    <p class="hint">${isDemo()
      ? "Modo demonstração: estes dados estão só neste navegador."
      : "Estes dados são os mesmos da planilha do Google (abas Geral, Armazém e Esteira)."} ${rows.length} registro(s).</p>
    <p><button id="btn-csv" class="secondary">Baixar CSV</button></p>
    <div style="overflow-x:auto"><table>
      <thead><tr><th>Data solicitação</th><th>Nome</th><th>Empresa</th><th>Local</th><th>Atividade</th><th>Status</th><th>Código</th><th>Horário acesso</th><th>Horário entrada</th><th>Horário saída</th><th>Turno</th><th>Técnico</th><th>Observação</th><th>Lote</th><th>Nº Solicitação</th></tr></thead>
      <tbody>${linhas || '<tr><td colspan="15">Nenhum registro.</td></tr>'}</tbody>
    </table></div>
  </div>`;
  document.getElementById("btn-csv").addEventListener("click", () => {
    const cab = ["Data solicitação","Nome","Empresa","Local","Atividade","Status","Código de liberação","Horário acesso","Horário de entrada","Horário de saída","Turno","Técnico responsável do turno","Observação","Lote","Nº Solicitação"];
    const csv = [cab].concat(rows.map(x => [x.dataSolicitacao, x.nome, x.empresa, x.local, x.atividade, x.status, x.codigo, x.horarioAcesso, x.horarioEntrada, x.horarioSaida, x.turno, x.tecnico, x.observacao, x.lote || "", x.numSolicitacao || ""]
      .map(v => '"' + String(v || "").replace(/"/g, '""') + '"').join(";"))).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
    a.download = "controle-acesso-lde-lda.csv"; a.click();
  });
}

window.addEventListener("hashchange", render);
render();
