(() => {
  'use strict';

  const CHAVE = 'lista-de-tarefas:v1';
  const MAX_TAREFAS = 200;
  const MAX_CARACTERES = 120;
  const TEMPO_DESFAZER = 10000; // ms

  const form = document.getElementById('form');
  const campo = document.getElementById('nova-tarefa');
  const erro = document.getElementById('erro');
  const listaEl = document.getElementById('lista');
  const vazioEl = document.getElementById('vazio');
  const resumoEl = document.getElementById('resumo');
  const statusEl = document.getElementById('status');
  const limparBtn = document.getElementById('limpar');
  const filtroBtns = document.querySelectorAll('.filtro');
  const desfazerEl = document.getElementById('desfazer');
  const desfazerMsg = document.getElementById('desfazer-msg');
  const desfazerBtn = document.getElementById('desfazer-btn');

  const FILTROS = {
    todas: () => true,
    pendentes: t => !t.concluida,
    concluidas: t => t.concluida
  };
  const MENSAGENS_VAZIO = {
    todas: 'Sua lista está vazia. Escreva uma tarefa acima e pressione Adicionar.',
    pendentes: 'Nenhuma tarefa pendente.',
    concluidas: 'Nenhuma tarefa concluída ainda.'
  };

  /** @type {{id:string, texto:string, concluida:boolean}[]} */
  let tarefas = carregar();
  let filtroAtual = 'todas';
  /** @type {{itens:{tarefa:object, indice:number}[]}|null} */
  let ultimaRemocao = null;
  let temporizador = null;

  /* ---------- Armazenamento (nunca confia no que está salvo) ---------- */
  function carregar() {
    try {
      const dados = JSON.parse(localStorage.getItem(CHAVE));
      if (!Array.isArray(dados)) return [];
      return dados
        .filter(t => t && typeof t.id === 'string' && typeof t.texto === 'string')
        .slice(0, MAX_TAREFAS)
        .map(t => ({
          id: t.id.slice(0, 64),
          texto: t.texto.slice(0, MAX_CARACTERES),
          concluida: t.concluida === true
        }));
    } catch {
      return [];
    }
  }

  function salvar() {
    try {
      localStorage.setItem(CHAVE, JSON.stringify(tarefas));
    } catch {
      avisar('Não foi possível salvar no navegador. Verifique o espaço ou o modo privado.');
    }
  }

  /* ---------- Utilidades ---------- */
  function novoId() {
    return (crypto.randomUUID && crypto.randomUUID()) ||
      Date.now().toString(36) + Math.random().toString(36).slice(2);
  }

  function limparTexto(valor) {
    return valor.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim();
  }

  function avisar(mensagem) {
    statusEl.textContent = '';
    setTimeout(() => { statusEl.textContent = mensagem; }, 50);
  }

  function mostrarErro(mensagem) {
    erro.textContent = mensagem;
    campo.setAttribute('aria-invalid', 'true');
  }

  function limparErro() {
    erro.textContent = '';
    campo.removeAttribute('aria-invalid');
  }

  function plural(n, singular, pluralTxt) {
    return `${n} ${n === 1 ? singular : pluralTxt}`;
  }

  /* ---------- Renderização (somente textContent, nunca innerHTML) ---------- */
  function criarItem(tarefa) {
    const li = document.createElement('li');
    li.className = 'item' + (tarefa.concluida ? ' concluida' : '');
    li.dataset.id = tarefa.id;

    const label = document.createElement('label');
    const check = document.createElement('input');
    check.type = 'checkbox';
    check.checked = tarefa.concluida;
    check.className = 'check';

    const texto = document.createElement('span');
    texto.className = 'texto';
    texto.textContent = tarefa.texto;

    label.append(check, texto);

    const remover = document.createElement('button');
    remover.type = 'button';
    remover.className = 'remover';
    remover.textContent = 'Remover';
    remover.setAttribute('aria-label', 'Remover tarefa: ' + tarefa.texto);

    li.append(label, remover);
    return li;
  }

  function renderizar() {
    const visiveis = tarefas.filter(FILTROS[filtroAtual]);
    listaEl.replaceChildren(...visiveis.map(criarItem));

    const total = tarefas.length;
    const feitas = tarefas.filter(FILTROS.concluidas).length;
    const pendentes = total - feitas;

    // contadores e estado dos filtros
    const contagens = { todas: total, pendentes, concluidas: feitas };
    filtroBtns.forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.filtro === filtroAtual));
      btn.querySelector('.n').textContent = contagens[btn.dataset.filtro];
    });

    vazioEl.hidden = visiveis.length > 0;
    vazioEl.textContent = MENSAGENS_VAZIO[filtroAtual];
    limparBtn.hidden = feitas === 0;
    resumoEl.textContent = total === 0
      ? 'Nenhuma tarefa ainda.'
      : `${plural(pendentes, 'pendente', 'pendentes')} e ${plural(feitas, 'concluída', 'concluídas')}.`;
  }

  /* ---------- Desfazer ---------- */
  function ocultarDesfazer() {
    clearTimeout(temporizador);
    temporizador = null;
    ultimaRemocao = null;
    desfazerEl.hidden = true;
  }

  function iniciarTemporizador() {
    clearTimeout(temporizador);
    temporizador = setTimeout(ocultarDesfazer, TEMPO_DESFAZER);
  }

  function oferecerDesfazer(itens, mensagem) {
    ultimaRemocao = { itens };
    desfazerMsg.textContent = mensagem;
    desfazerEl.hidden = false;
    iniciarTemporizador();
  }

  function desfazer() {
    if (!ultimaRemocao) return;
    // reinsere em ordem crescente de posição original
    ultimaRemocao.itens
      .sort((a, b) => a.indice - b.indice)
      .forEach(({ tarefa, indice }) => {
        if (tarefas.length < MAX_TAREFAS && !tarefas.some(t => t.id === tarefa.id)) {
          tarefas.splice(Math.min(indice, tarefas.length), 0, tarefa);
        }
      });
    const qtd = ultimaRemocao.itens.length;
    ocultarDesfazer();
    salvar();
    renderizar();
    campo.focus();
    avisar(qtd === 1 ? 'Remoção desfeita. Tarefa restaurada.' : `Remoção desfeita. ${qtd} tarefas restauradas.`);
  }

  desfazerBtn.addEventListener('click', desfazer);

  // O tempo não corre enquanto o usuário está com o mouse ou o foco no aviso
  desfazerEl.addEventListener('mouseenter', () => clearTimeout(temporizador));
  desfazerEl.addEventListener('mouseleave', () => ultimaRemocao && iniciarTemporizador());
  desfazerEl.addEventListener('focusin', () => clearTimeout(temporizador));
  desfazerEl.addEventListener('focusout', () => ultimaRemocao && iniciarTemporizador());

  // Atalho: Ctrl/Cmd + Z, exceto quando se digita no campo de texto
  document.addEventListener('keydown', evento => {
    const ehZ = evento.key.toLowerCase() === 'z';
    if (ehZ && (evento.ctrlKey || evento.metaKey) && ultimaRemocao && document.activeElement !== campo) {
      evento.preventDefault();
      desfazer();
    }
  });

  /* ---------- Ações ---------- */
  form.addEventListener('submit', evento => {
    evento.preventDefault();
    const texto = limparTexto(campo.value);

    if (!texto) {
      mostrarErro('Escreva uma tarefa antes de adicionar.');
      campo.focus();
      return;
    }
    if (tarefas.length >= MAX_TAREFAS) {
      mostrarErro(`Limite de ${MAX_TAREFAS} tarefas atingido. Remova alguma para continuar.`);
      return;
    }

    limparErro();
    tarefas.push({ id: novoId(), texto: texto.slice(0, MAX_CARACTERES), concluida: false });
    // se o filtro "Concluídas" está ativo, a nova tarefa não apareceria
    if (filtroAtual === 'concluidas') filtroAtual = 'todas';
    salvar();
    renderizar();
    campo.value = '';
    campo.focus();
    avisar('Tarefa adicionada: ' + texto);
  });

  campo.addEventListener('input', limparErro);

  filtroBtns.forEach(btn => btn.addEventListener('click', () => {
    filtroAtual = btn.dataset.filtro;
    renderizar();
    const n = tarefas.filter(FILTROS[filtroAtual]).length;
    avisar(`Mostrando ${btn.firstChild.textContent.trim().toLowerCase()}: ${plural(n, 'tarefa', 'tarefas')}.`);
  }));

  listaEl.addEventListener('change', evento => {
    if (!evento.target.classList.contains('check')) return;
    const id = evento.target.closest('li').dataset.id;
    const tarefa = tarefas.find(t => t.id === id);
    if (!tarefa) return;

    tarefa.concluida = evento.target.checked;
    salvar();
    renderizar();

    const mantida = listaEl.querySelector(`li[data-id="${CSS.escape(id)}"] .check`);
    // se o filtro esconde a tarefa que mudou de estado, devolve o foco ao primeiro item ou ao campo
    (mantida || listaEl.querySelector('.check') || campo).focus();
    avisar(tarefa.concluida ? 'Tarefa concluída.' : 'Tarefa marcada como pendente.');
  });

  listaEl.addEventListener('click', evento => {
    const botao = evento.target.closest('.remover');
    if (!botao) return;

    const posVisivel = [...listaEl.children].indexOf(botao.closest('li'));
    const indice = tarefas.findIndex(t => t.id === botao.closest('li').dataset.id);
    if (indice === -1) return;

    const [removida] = tarefas.splice(indice, 1);
    salvar();
    renderizar();

    const restantes = listaEl.querySelectorAll('.remover');
    (restantes[Math.min(posVisivel, restantes.length - 1)] || campo).focus();

    oferecerDesfazer([{ tarefa: removida, indice }], 'Tarefa removida.');
    avisar('Tarefa removida. Use o botão Desfazer ou Ctrl+Z para restaurar.');
  });

  limparBtn.addEventListener('click', () => {
    const itens = [];
    tarefas.forEach((tarefa, indice) => { if (tarefa.concluida) itens.push({ tarefa, indice }); });
    tarefas = tarefas.filter(t => !t.concluida);
    salvar();
    renderizar();
    campo.focus();

    oferecerDesfazer(itens, `${plural(itens.length, 'tarefa removida', 'tarefas removidas')}.`);
    avisar(`${plural(itens.length, 'tarefa concluída removida', 'tarefas concluídas removidas')}. Use Desfazer para restaurar.`);
  });

  // Mantém várias abas sincronizadas
  window.addEventListener('storage', evento => {
    if (evento.key === CHAVE) {
      tarefas = carregar();
      ocultarDesfazer();
      renderizar();
    }
  });

  renderizar();
})();
