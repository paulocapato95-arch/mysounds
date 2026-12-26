const $ = id => document.getElementById(id);
let banco, urls = [];

function abrirBanco() {
  return new Promise((ok, falha) => {
    const r = indexedDB.open("minhas-musicas", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("musicas", { keyPath: "id", autoIncrement: true });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => falha(r.error);
  });
}

// Executa uma operação e só resolve quando a transação termina
function operar(modo, acao) {
  return new Promise((ok, falha) => {
    const t = banco.transaction("musicas", modo);
    const pedido = acao(t.objectStore("musicas"));
    t.oncomplete = () => ok(pedido.result);
    t.onabort = t.onerror = () => falha(t.error);
  });
}

function mostrar(tela) {
  for (const id of ["login", "inicio", "cadastro"]) $(id).hidden = id !== tela;
  document.querySelectorAll("audio, video").forEach(m => m.pause());
}

function criar(tag, props) {
  return Object.assign(document.createElement(tag), props);
}

let tempo;
function avisar(texto) {
  $("toast").textContent = texto;
  $("toast").classList.add("visivel");
  clearTimeout(tempo);
  tempo = setTimeout(() => $("toast").classList.remove("visivel"), 3000);
}

function confirmar(titulo) {
  const d = $("confirma");
  $("textoConfirma").textContent = `"${titulo}" será removida deste dispositivo.`;
  d.returnValue = "";
  d.showModal();
  return new Promise(ok => d.addEventListener("close", () => ok(d.returnValue === "sim"), { once: true }));
}

function limparPrevia() {
  URL.revokeObjectURL($("previa").src);
  $("previa").removeAttribute("src");
  $("previa").hidden = true;
  $("nomeArquivo").textContent = "";
}

function criarUrl(arquivo) {
  const url = URL.createObjectURL(arquivo);
  urls.push(url);
  return url;
}

async function listar() {
  const musicas = await operar("readonly", s => s.getAll());
  urls.forEach(URL.revokeObjectURL);
  urls = [];
  $("vazio").hidden = musicas.length > 0;
  $("lista").replaceChildren(...musicas.reverse().map(m => {
    const card = criar("article");
    const player = criar(m.tipo === "mp4" ? "video" : "audio", { controls: true, src: criarUrl(m.midia), preload: "metadata" });
    player.onplay = () => document.querySelectorAll("audio, video").forEach(x => x !== player && x.pause());
    const apagar = criar("button", { textContent: "Excluir", className: "apagar" });
    apagar.onclick = async () => {
      if (!await confirmar(m.titulo)) return;
      try {
        await operar("readwrite", s => s.delete(m.id));
        await listar();
        avisar("Música excluída");
      } catch {
        avisar("Não foi possível excluir. Tente de novo.");
      }
    };
    card.append(
      criar("img", { src: criarUrl(m.capa), alt: "" }),
      criar("h2", { textContent: m.titulo }),
      criar("p", { className: "genero", textContent: m.genero }),
      player, apagar
    );
    return card;
  }));
}

async function entrar() {
  mostrar("inicio");
  await listar();
}

$("formLogin").onsubmit = e => {
  e.preventDefault();
  if ($("usuario").value !== CONFIG.usuario || $("senha").value !== CONFIG.senha) {
    $("erroLogin").textContent = "Usuário ou senha incorretos.";
    return;
  }
  sessionStorage.setItem("logado", "1");
  e.target.reset();
  $("erroLogin").textContent = "";
  entrar();
};

$("formMusica").onsubmit = async e => {
  e.preventDefault();
  const midia = $("midia").files[0];
  const tipo = midia.name.split(".").pop().toLowerCase();
  if (!["mp3", "mp4"].includes(tipo)) {
    $("erroMusica").textContent = "Escolha um arquivo .mp3 ou .mp4.";
    return;
  }
  $("salvar").disabled = true;
  try {
    await operar("readwrite", s => s.add({
      titulo: $("titulo").value.trim(), genero: $("genero").value.trim(),
      capa: $("capa").files[0], midia, tipo
    }));
    navigator.storage?.persist?.();
    e.target.reset();
    limparPrevia();
    $("erroMusica").textContent = "";
    await entrar();
    avisar("Música salva");
  } catch {
    $("erroMusica").textContent = "Não foi possível salvar. Verifique o espaço livre no dispositivo.";
  }
  $("salvar").disabled = false;
};

$("capa").onchange = () => {
  const arquivo = $("capa").files[0];
  URL.revokeObjectURL($("previa").src);
  $("previa").hidden = !arquivo;
  if (arquivo) $("previa").src = URL.createObjectURL(arquivo);
};
$("midia").onchange = () => $("nomeArquivo").textContent = $("midia").files[0]?.name ?? "";

$("primeira").onclick = () => mostrar("cadastro");
$("nova").onclick = () => mostrar("cadastro");
$("voltar").onclick = () => mostrar("inicio");
$("sair").onclick = () => { sessionStorage.removeItem("logado"); mostrar("login"); };
$("canal").href = CONFIG.linkCanal;
$("chat").href = CONFIG.linkChat;

abrirBanco().then(db => {
  banco = db;
  sessionStorage.getItem("logado") ? entrar() : mostrar("login");
}).catch(() => alert("Seu navegador bloqueou o armazenamento local. Tente fora do modo anônimo."));
