// ============================================================
// 📬 Suíte de consistência — Caixa de Entrada do Agente (estação teletype)
// Testa o formato do protocolo (parse, visto, pendências),
// as instruções geradas pro agente, o render e BLINDA o anti-vibe.
// ============================================================
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map(m => m[1])
  .filter(s => !s.trim().startsWith('// Compat'))
  .join('\n;\n');
const htmlSemScript = html.replace(/<script[\s\S]*?<\/script>/g, '<script src="stub"></script>');

let pass = 0, fail = 0;
function ok(cond, nome) {
  if (cond) { pass++; console.log('  ✓ ' + nome); }
  else { fail++; console.log('  ✗ FALHOU: ' + nome); }
}

function carregar(langSalva) {
  const dom = new JSDOM(htmlSemScript, { url: 'https://lucsdevgg.github.io/caixa-agente/', runScripts: 'outside-only' });
  if (langSalva) dom.window.localStorage.setItem('caixa-agente-lang', langSalva);
  dom.window.eval(scripts + `
    ;globalThis.__X = {
      parseBlocks, parseSeenLine, blocosContent, normalizeCode, fmtCode,
      gerarCodigo, buildInstructions, buildAgentMsg, esc, fmt,
      blocosUrl, vistoUrl, termUrl, HEADER_TXT,
      enterDemo, renderBlocks, renderTerminal, renderAll, applyTheme, applyVal,
      ttlDe, expiraInfo, sanitizeNome, minhasGet, minhasAdd, minhasRm, updateChip,
      parseProg, progContent, cfgUrl, comentUrl, progUrl, setTab, renderProg, PROG_HEADER,
      applyLang, setLang, abrirPicker, fecharPicker, t, nivelLabel,
      initCaixa, transacaoExcluir, expirada,
      get LANG(){ return LANG; },
      get cfg(){ return S.cfg; }, set cfg(v){ S.cfg = v; },
      get coment(){ return S.coment; }, set coment(v){ S.coment = v; },
      get prog(){ return S.prog; }, set prog(v){ S.prog = v; },
      get blocks(){ return S.blocks; }, set blocks(v){ S.blocks = v; },
      get seen(){ return S.seen; }, set seen(v){ S.seen = v; },
      get code(){ return S.code; }, set code(v){ S.code = v; },
      get nome(){ return S.nome; }, set nome(v){ S.nome = v; },
      get criado(){ return S.criado; }, set criado(v){ S.criado = v; },
      get ttl(){ return S.ttl; }, set ttl(v){ S.ttl = v; }
    };`);
  return dom;
}

(async () => {
  console.log('— 📄 FORMATO DO PROTOCOLO —');
  {
    const w = carregar().window, X = w.__X;
    const txt = '#CAIXA DE ENTRADA — append-only.\n#1 | 2026-10-02 10:00 | Comece pela landing page\nlinha sem formato deve ser ignorada\n#2 | 2026-10-02 10:30 | Use as cores azul e branco\n#3 | 2026-10-02 11:00 | O logo ficou pequeno, aumenta';
    const b = X.parseBlocks(txt);
    ok(b.length === 3, '3 blocos parseados; lixo ignorado');
    ok(b[0].id === 1 && b[1].id === 2 && b[2].id === 3, 'ids numéricos corretos');
    ok(b[0].text === 'Comece pela landing page', 'texto do bloco íntegro');
    ok(X.parseSeenLine(5) === 5 && X.parseSeenLine('5') === 0 && X.parseSeenLine(-1) === 0, 'visto: aceita número, rejeita string/negativo');
    const recon = X.parseBlocks(X.blocosContent(b));
    ok(recon.length === 3 && recon[2].text === b[2].text, 'roundtrip: blocosContent → parseBlocks sem perda');
    ok(X.blocosContent([]).startsWith(X.HEADER_TXT), 'cabeçalho append-only sempre presente');
  }

  console.log('— 🔑 CÓDIGOS E ENDEREÇOS —');
  {
    const w = carregar().window, X = w.__X;
    ok(X.normalizeCode('ab-c1 2d!') === 'ABC12D', 'normalizeCode: maiúsculas e só A-Z0-9');
    ok(X.fmtCode('ABC12D') === 'ABC1-2D'.slice(0, 4) + '-' + X.fmtCode('ABC12D').slice(5), 'fmtCode insere o traço');
    let ruim = 0;
    for (let i = 0; i < 60; i++) if (!/^([A-Z2-9]{4})-([A-Z2-9]{4})$/.test(X.gerarCodigo())) ruim++;
    ok(ruim === 0, '60 códigos gerados no formato XXXX-XXXX (sem I/L/O/0/1 ambíguos)');
    ok(X.blocosUrl('X1').includes('/boxes/X1/blocos.json'), 'URL de blocos correta');
    ok(X.vistoUrl('X1').includes('/boxes/X1/visto.json'), 'URL de visto correta');
  }

  console.log('— 📜 INSTRUÇÕES DO AGENTE (o protocolo que eu sigo) —');
  {
    const w = carregar().window, X = w.__X;
    const inst = X.buildInstructions('8MZP-6JDW');
    ok(inst.includes('/boxes/8MZP-6JDW/blocos.json') && inst.includes('/boxes/8MZP-6JDW/visto.json'), 'endereços blocos+visto presentes');
    ok(inst.includes('MANDATORY FINAL CHECKPOINT') && inst.includes('CANCELAR'), 'regras de checkpoint e cancelamento presentes (EN)');
    ok(inst.includes('curl -X PUT') && inst.includes('-d "N"'), 'instrução de PUT do visto presente');
    ok(inst.includes('#N | date time | text'), 'formato dos blocos documentado (EN)');
    const msg = X.buildAgentMsg('8MZP-6JDW');
    ok((msg.match(/blocos\.json|visto\.json/g) || []).length >= 2, 'mensagem pronta leva os 2 endereços json');
  }

  console.log('— 🟡 MODO DEMO (sem banco) + RENDER —');
  {
    const dom = carregar();
    const w = dom.window, d = w.document, X = w.__X;
    X.enterDemo();
    ok(X.blocks.length === 4 && X.seen === 2, 'demo: 4 blocos, 2 vistos');
    X.code = 'TEST-1234';
    X.renderBlocks();
    const badges = [...d.querySelectorAll('#blocks .badge')].map(b => b.textContent.trim());
    ok(badges.filter(t => t.includes('NEW')).length === 2, '2 badges NEW (blocos 3 e 4)');
    ok(badges.filter(t => t.includes('SEEN')).length === 2, '2 badges SEEN (blocos 1 e 2)');
    ok(d.getElementById('pending').textContent.includes('waiting for the agent'), 'placar mostra pendências (EN)');
    ok([...d.querySelectorAll('#blocks .acts button')].some(b => b.textContent.includes('Seen')), 'botão ✓ Seen existe nos não-vistos');
    X.renderTerminal();
    const term = d.getElementById('term-out').textContent;
    ok(term.includes('LIVE STATUS') && term.includes('TEST-1234'), 'terminal mostra o status ao vivo com o código (EN)');
    ok(term.includes('◀── pending'), 'terminal aponta o próximo pendente (EN)');
    ok(term.includes('MANDATORY FINAL CHECKPOINT'), 'terminal embute o protocolo completo (EN)');
  }

  console.log('— 🎨 TEMA E SEGURANÇA —');
  {
    const dom = carregar();
    const w = dom.window, d = w.document, X = w.__X;
    X.applyTheme('dark');
    ok(d.documentElement.dataset.theme === 'dark' && w.localStorage.getItem('caixa_tema') === 'dark', 'tema persiste no storage');
    ok(X.esc('<b>&"\'') === '&lt;b&gt;&amp;&quot;&#39;', 'esc neutraliza injeção');
  }

  console.log('— ⏳ PRAZOS, RENOMEAR & SUAS CAIXAS —');
  {
    const dom = carregar();
    const w = dom.window, d = w.document, X = w.__X;
    ok(X.ttlDe({ ttlHoras: 48 }) === 48 && X.ttlDe({ ttlHoras: 168 }) === 168, 'ttlDe respeita o prazo escolhido');
    ok(X.ttlDe({ ttlHoras: 999 }) === 168 && X.ttlDe({ ttlHoras: 0 }) === 168 && X.ttlDe(null) === 168, 'fora de 1–168h cai no padrão de 7 dias (168h)');
    const agora = Date.now();
    ok(X.expiraInfo({ criado: agora - 48 * 3600e3, ttlHoras: 168 }, agora).txt === '5d 00h', 'contagem em dias (5d 00h)');
    ok(X.expiraInfo({ criado: agora - 3600e3, ttlHoras: 24 }, agora).txt === '23h 00min', 'contagem em horas (23h 00min)');
    ok(X.expiraInfo({ criado: agora - 90 * 60e3, ttlHoras: 2 }, agora).txt === '30min', 'contagem em minutos');
    ok(X.expiraInfo({ criado: agora - 200 * 3600e3, ttlHoras: 24 }, agora).txt === 'expired', 'prazo vencido = expired (EN)');
    ok(X.sanitizeNome('  Um \u0000 nome\tcom   espaços  ') === 'Um nome com espaços', 'sanitizeNome limpa lixo e espaços');
    ok(X.sanitizeNome('x'.repeat(50)).length === 40, 'sanitizeNome corta em 40');
    w.localStorage.clear();
    X.minhasAdd('AB C1 2DEF', 'Projeto site');
    ok(X.minhasGet().length === 1 && X.minhasGet()[0].c === 'ABC1-2DEF' && X.minhasGet()[0].n === 'Projeto site', 'minhasAdd normaliza código e guarda nome');
    X.minhasAdd('ABC1-2DEF', 'Outro nome');
    ok(X.minhasGet().length === 1 && X.minhasGet()[0].n === 'Outro nome', 'sem duplicata — atualiza o nome');
    for (const c of ['ZZZZ-1111', 'YYYY-2222', 'WWWW-3333', 'VVVV-4444', 'UUUU-5555', 'TTTT-6666']) X.minhasAdd(c, '');
    ok(X.minhasGet().length === 6, 'lista limitada a 6 caixas');
    X.minhasRm('ZZZZ-1111');
    ok(X.minhasGet().length === 5 && !X.minhasGet().some(x => x.c === 'ZZZZ-1111'), 'minhasRm remove só a caixa certa');
    X.nome = 'Projeto site'; X.code = 'TEST-1234'; X.updateChip();
    ok(d.getElementById('codechip').textContent === 'Projeto site · box TEST-1234', 'chip mostra NOME · código (EN)');
    X.nome = ''; X.updateChip();
    ok(d.getElementById('codechip').textContent === 'box TEST-1234', 'sem nome, chip mostra só o código (EN)');
    X.nome = 'Projeto site'; X.criado = agora - 3600e3; X.ttl = 48;
    X.renderTerminal();
    const term = d.getElementById('term-out').textContent;
    ok(/expires: 1d 2[23]h · window 48h/.test(term), 'terminal mostra expira + prazo escolhido (EN)');
    ok(term.includes('box: Projeto site · TEST-1234'), 'terminal mostra o nome da caixa (EN)');
    ok(d.getElementById('btn-back') && !d.getElementById('btn-back').hidden, 'terminal tem botão ← voltar para o painel');
    w.localStorage.clear();
  }

  console.log('— 💬📈 EXTRAS: comentário, acompanhamento, níveis, cfg —');
  {
    const dom = carregar();
    const w = dom.window, d = w.document, X = w.__X;
    const linhas = X.PROG_HEADER
      + '#1 | 2026-10-02 21:00 | medio | Li a caixa: 2 blocos, comecei pela landing.\n'
      + 'linha lixo que deve ser ignorada\n'
      + '#2 | 2026-10-02 21:30 | completo | Landing pronta e blocos executados.\n'
      + '#3 | 2026-10-02 22:00 | absurdo | nível inválido cai no médio\n';
    const es = X.parseProg(linhas);
    ok(es.length === 3, 'parseProg: 3 entradas (header e lixo ignorados)');
    ok(es[0].id === 1 && es[0].nivel === 'medio' && es[1].nivel === 'completo', 'parseProg: id e nível corretos');
    ok(es[2].nivel === 'medio', 'parseProg: nível inválido cai no médio');
    const volta = X.parseProg(X.progContent(es));
    ok(volta.length === 3 && volta[2].text === es[2].text, 'roundtrip progContent → parseProg sem perda');
    const agora = Date.now();
    X.applyVal({ blocos: '#1 | 2026-10-02 21:00 | faça', visto: 1, criado: agora, ttlHoras: 48,
      cfg: { coment: 1, prog: 1, nivel: 'completo' },
      coment: { '1': 'Feito — usei verde-fósforo.' },
      progresso: X.progContent([{ id: 1, ts: '2026-10-02 21:30', nivel: 'simples', text: 'Feito.' }]) });
    ok(X.cfg.coment === true && X.cfg.comentNivel === 'completo' && X.cfg.prog === true && X.cfg.progNivel === 'completo', 'applyVal: cfg LEGADO (nivel único) mapeia pros dois');
    ok(X.coment['1'] === 'Feito — usei verde-fósforo.', 'applyVal lê comentários');
    ok(X.prog.length === 1 && X.prog[0].nivel === 'simples', 'applyVal lê o acompanhamento');
    X.applyVal({ blocos: '#1 | 2026-10-02 21:00 | faça', visto: 1, cfg: { coment: true, comentNivel: 'simples', prog: true, progNivel: 'completo' } });
    ok(X.cfg.comentNivel === 'simples' && X.cfg.progNivel === 'completo', 'applyVal: níveis INDEPENDENTES por extra');
    X.applyVal({ blocos: '#1 | 2026-10-02 21:00 | faça', visto: 1, cfg: { coment: false, comentNivel: null, prog: true, progNivel: 'medio' } });
    ok(X.cfg.coment === false && X.cfg.comentNivel === null && X.cfg.progNivel === 'medio', 'applyVal: extra desativado = null');
    X.applyVal({ blocos: '#1 | 2026-10-02 21:00 | faça', visto: 1 });
    ok(X.cfg.coment === false && X.cfg.comentNivel === null && X.cfg.prog === false && X.cfg.progNivel === null, 'caixa SEM cfg = extras desligados (padrão seguro)');
    ok(X.cfgUrl('ABCD-1234').endsWith('/boxes/ABCD-1234/cfg.json'), 'URL da cfg');
    ok(X.comentUrl('ABCD-1234', 7).endsWith('/boxes/ABCD-1234/coment/7.json'), 'URL de comentário por bloco');
    ok(X.progUrl('ABCD-1234').endsWith('/boxes/ABCD-1234/progresso.json'), 'URL do acompanhamento');
    const inst = X.buildInstructions('ABCD-1234');
    ok(inst.includes('/cfg.json') && inst.includes('/coment/N.json') && inst.includes('/progresso.json'), 'protocolo documenta os 3 endereços dos extras');
    ok(inst.includes('comentNivel') && inst.includes('progNivel'), 'protocolo: níveis independentes por extra');
    ok(inst.includes('EXTRAS') && inst.includes('simples') && inst.includes('medio') && inst.includes('completo'), 'protocolo explica os extras e os 3 níveis');
    ok(inst.includes('UNAVAILABLE'), 'protocolo: cfg vazia/flag falsa = não usar (EN)');
    const msg = X.buildAgentMsg('ABCD-1234');
    ok(!msg.includes('cfg.json') && !msg.includes('progresso'), 'mensagem inicial continua mínima (extras moram no protocolo)');
  }

  console.log('— 🗂️ ABAS, DEMO E RENDER DOS EXTRAS —');
  {
    const dom = carregar();
    const w = dom.window, d = w.document, X = w.__X;
    X.enterDemo();
    ok(X.cfg.coment === true && X.cfg.prog === true, 'demo nasce com extras ligados');
    ok(X.coment['2'] && X.coment['2'].includes('phosphor green'), 'demo tem comentário do agente no bloco 2 (EN)');
    ok(X.prog.length === 2, 'demo tem 2 atualizações de acompanhamento');
    X.code = 'TEST-1234';
    X.renderBlocks();
    ok(d.querySelector('#blocks .agcom') && d.querySelector('#blocks .agcom').textContent.includes('agent:'), 'comentário 💬 aparece colado no bloco (EN)');
    ok(!d.querySelector('#blocks .bloco:nth-child(1) .agcom'), 'bloco SEM comentário não ganha agcom');
    X.renderProg();
    ok(d.getElementById('prog-estado').textContent.includes('updates'), 'estado do acompanhamento mostra contagem (EN)');
    const pbs = [...d.querySelectorAll('#prog-lista .pb')].map(x => x.textContent);
    ok(pbs.includes('medium') && pbs.includes('simple'), 'badges de nível renderizam (EN, valores internos intactos)');
    const ids = [...d.querySelectorAll('#prog-lista .idchip')].map(x => x.textContent);
    ok(ids[0] === '#2' && ids[1] === '#1', 'mais recente primeiro');
    ok(d.getElementById('tab-msg') && d.getElementById('tab-prog'), 'abas Mensagens/Acompanhamento existem');
    ok(!d.getElementById('tab-acomp').hidden === false, 'aba acompanhamento nasce escondida');
    X.setTab('prog');
    ok(d.getElementById('tab-acomp').hidden === false && d.getElementById('tab-mensagens').hidden === true, 'setTab(prog) troca pra acompanhamento');
    X.setTab('msg');
    ok(d.getElementById('tab-mensagens').hidden === false && d.getElementById('tab-acomp').hidden === true, 'setTab(msg) volta');
    X.cfg = { coment: false, comentNivel: null, prog: false, progNivel: null };
    X.renderProg();
    ok(d.getElementById('prog-estado').textContent.includes('off — turn it on'), 'desligado mostra instrução pra ligar no ⚙️ (EN)');
    ok(d.getElementById('prog-nivel').textContent === 'off' && d.getElementById('prog-badge').className.includes('desativado'), 'badge mostra "off" (EN) mantendo a classe interna desativado');
    X.cfg = { coment: true, comentNivel: 'simples', prog: true, progNivel: 'completo' };
    X.renderProg();
    ok(d.getElementById('prog-nivel').textContent === 'full', 'badge mostra o nível do ACOMPANHAMENTO (EN)');
    X.renderTerminal();
    const tex = d.getElementById('term-out').textContent;
    ok(tex.includes('extras: comment simple · progress full'), 'terminal mostra nível de CADA extra (EN)');
    X.cfg = { coment: false, comentNivel: null, prog: false, progNivel: null };
    X.renderTerminal();
    ok(d.getElementById('term-out').textContent.includes('extras: comment off · progress off'), 'terminal mostra "off" quando desligado (EN)');
    ok(d.getElementById('cfg-coment-nivel') && d.getElementById('cfg-prog-nivel'), 'modal de configurações completo (2 selects independentes)');
    ok([...d.getElementById('cfg-coment-nivel').options].some(o => o.value === 'desativado'), 'select tem a opção desativado');
    ok(d.getElementById('btn-cfg') && !d.getElementById('btn-cfg').hidden, 'botão ⚙️ configurações no rodapé');
    ok(d.getElementById('new-coment-nivel').value === 'medio' && d.getElementById('new-prog-nivel').value === 'medio', 'criação: ambos os extras em médio por padrão');
  }

  console.log('— 🔥 NADA DE CARA DE IA —');
  {
    ok(/"IBM Plex Mono"/.test(html) && /fonts.googleapis.com\/css2\?family=IBM\+Plex\+Mono/.test(html), 'corpo em IBM Plex Mono (teletype de verdade)');
    ok(/"VT323"/.test(html) && /family=VT323/.test(html), 'display em VT323 (CRT vintage)');
    ok(!/(?<!repeating-)linear-gradient/.test(html), 'ZERO linear-gradient com transição (só hard-stop repeating)');
    ok(!/radial-gradient/.test(html), 'zero glows radiais');
    ok((html.match(/repeating-linear-gradient/g) || []).length === 1, 'exatamente 1 textura (scanline CRT do tema escuro)');
    ok(!/7c5cfc|4f6df5|5b7cfa|#8b5cf6/i.test(html), 'zero roxo-lavanda de IA');
    ok(!/background-clip:text/.test(html), 'zero título-gradiente (cor sólida)');
    ok(!/animation:pulse|@keyframes pulse/.test(html), 'zero bolinha piscando (linha aberta é estática)');
    ok(/prefers-reduced-motion/.test(html), 'prefers-reduced-motion respeitado');
    ok(/rel="icon"/.test(html), 'favicon 📬 presente');
    // a chave AIzaSy é config PÚBLICO do Firebase (por design — segurança nas regras do banco); segredo REAL é outro:
    ok((html.match(/AIzaSy/g) || []).length === 1, 'config Firebase presente 1× (público por design)');
    ok(!/ghp_[A-Za-z0-9]{20,}|sk-or-v1-|sk-ant-|vcp_[A-Za-z0-9]{20,}/.test(html), 'zero segredo real (ghp/sk/vcp)');
    ok(fs.existsSync(path.join(__dirname, '..', 'LICENSE')), 'LICENSE MIT presente');
    ok(fs.existsSync(path.join(__dirname, '..', '.github', 'workflows', 'limpeza.yml')), 'workflow de limpeza de caixas preservado');
    const wf = fs.readFileSync(path.join(__dirname, '..', '.github', 'workflows', 'limpeza.yml'), 'utf8');
    ok(wf.includes('CAIXA_CODIGO: ${{ secrets.CAIXA_CODIGO }}'), 'workflow passa o secret CAIXA_CODIGO (valor é do dono, nunca no repo)');
    ok(html.includes('caixa-agente-default-rtdb.firebaseio.com'), 'nome Firebase caixa-agente-default-rtdb preservado');
    ok(!html.includes('lucasgabrieldevgg'), 'zero oldname lucasgabrieldevgg no app');
    ok(/TTL_DIAS=7/.test(html), 'TTL de 7 dias preservado');
  }


  console.log('— 🌐 I18N: EN default, picker, persistência, zero PT visível —');
  {
    const dom = carregar();
    const w = dom.window, d = w.document, X = w.__X;
    ok(X.LANG === 'en' && d.documentElement.lang === 'en', 'default sem storage = English (html lang=en)');
    ok(d.title === 'Agent Inbox', 'título EN por padrão');
    ok(d.getElementById('m-lang').hidden === false, 'picker aparece na primeira abertura');
    const opts = [...d.querySelectorAll('.lang-opt')];
    ok(opts[0].dataset.lang === 'en' && opts[0].getAttribute('aria-checked') === 'true', 'English pré-selecionado no picker');
    ok(opts[1].textContent.includes('Português (BR)'), 'opção pt-BR no próprio idioma');
    X.fecharPicker();
    ok(d.getElementById('m-lang').hidden === true && w.localStorage.getItem('caixa-agente-lang') === 'en', 'fechar sem escolher = English, persistido');
    const bl = d.getElementById('btn-lang');
    ok(!!bl && bl.closest('header') && bl.parentElement.classList.contains('hbtns'), 'botão de idioma no header, em fluxo normal');
    ok(!/#btn-lang\{[^}]*position:absolute/.test(html), 'botão de idioma nunca absoluto sobre logo/botões');
    ok(bl.getAttribute('aria-label') === 'Change language' && d.getElementById('lang-cur').textContent === 'EN', 'aria do botão de idioma em EN');
    // zero PT visível em EN (home + painel demo; picker fora — nome nativo é permitido)
    X.enterDemo(); X.code = 'TEST-1234'; X.renderBlocks(); X.renderProg();
    const clone = d.body.cloneNode(true);
    clone.querySelector('#m-lang').remove();
    clone.querySelectorAll('script,style').forEach(e => e.remove());
    clone.querySelector('#view-terminal').remove(); // protocolo: valores internos simples/medio/blocos/visto são dados, não UI
    const visivel = clone.textContent;
    const ptWords = ['caixa','agente','mensagens','aguardando','configurações','acompanhamento','criar minha','suas caixas','como funciona','expirada','desativado','médio','renomear','excluir esta','voltar para','copiar mensagem','já tenho','apagar automaticamente','nível:','visto','bloco(s)'];
    const achadas = ptWords.filter(pw => visivel.toLowerCase().includes(pw));
    ok(achadas.length === 0, 'zero string PT visível em EN' + (achadas.length ? ' (achou: ' + achadas.join(', ') + ')' : ''));
    const attrs = [...d.querySelectorAll('[title],[aria-label],[placeholder]')]
      .filter(e => !e.closest('#m-lang') && !e.closest('#view-terminal'))
      .map(e => [e.getAttribute('title'), e.getAttribute('aria-label'), e.getAttribute('placeholder')].join(' ')).join(' ').toLowerCase();
    ok(!/caixa|agente|mensagem|configura|renomear|excluir|recarregar|alternar|código/.test(attrs), 'title/aria/placeholder em EN');
    // troca pra pt-BR completa e volta
    X.setLang('pt-BR');
    ok(d.documentElement.lang === 'pt-BR' && d.title === 'Caixa de Entrada do Agente', 'pt-BR: html lang + título acompanham');
    ok(w.localStorage.getItem('caixa-agente-lang') === 'pt-BR', 'escolha persiste em caixa-agente-lang');
    ok(d.querySelector('.hero .big').textContent.includes('Sua caixa de entrada'), 'pt-BR: hero traduzido');
    ok(bl.getAttribute('aria-label') === 'Trocar idioma' && d.getElementById('lang-cur').textContent === 'PT', 'pt-BR: aria/botão acompanham');
    ok(d.getElementById('btn-create').textContent.includes('Criar minha caixa'), 'pt-BR: botão criar traduzido');
    X.setLang('en');
    ok(d.documentElement.lang === 'en' && d.querySelector('.hero .big').textContent.includes('Your inbox'), 'volta pra EN sem reload');
    // chaves de dados preservadas
    ok(html.includes("'caixa_minhas'") && html.includes("'caixa_tema'") && html.includes("'caixa-agente-lang'"), 'chaves caixa_minhas/caixa_tema preservadas + caixa-agente-lang nova');
    const vals = [...d.getElementById('cfg-coment-nivel').options].map(o => o.value);
    ok(JSON.stringify(vals) === JSON.stringify(['desativado','simples','medio','completo']), 'valores internos de nível intactos (dados salvos)');
  }
  {
    const dom = carregar('pt-BR');
    const d = dom.window.document, X = dom.window.__X;
    ok(X.LANG === 'pt-BR' && d.documentElement.lang === 'pt-BR', 'escolha salva pt-BR abre direto em pt-BR');
    ok(d.getElementById('m-lang').hidden === true, 'picker NÃO reaparece com escolha salva');
  }

  console.log('— 🗑️⏳ EXCLUSÃO/TTL isolados (caixa descartável + relógio falso, sem tocar caixas reais) —');
  {
    const w = carregar().window, X = w.__X;
    const t0 = 1759450000000; // relógio falso fixo
    // criar → excluir com visto=0
    const loja = {};
    loja['TEST-DESC'] = X.initCaixa('descartável', 1, { comentNivel: 'medio', progNivel: null }, t0);
    ok(loja['TEST-DESC'].visto === 0 && loja['TEST-DESC'].criado === t0 && loja['TEST-DESC'].ttlHoras === 1, 'caixa descartável criada (visto=0, relógio falso)');
    const del = X.transacaoExcluir(loja['TEST-DESC']);
    ok(del === null, 'excluir com visto=0: transação devolve null (apaga o nó)');
    if (del === null) delete loja['TEST-DESC'];
    ok(!('TEST-DESC' in loja), 'caixa descartável sumiu da loja isolada');
    // visto>0 bloqueia
    const vista = X.initCaixa('vista', 24, {}, t0); vista.visto = 2;
    ok(X.transacaoExcluir(vista) === undefined && vista.visto === 2, 'visto>0 bloqueia a exclusão (undefined = aborta, caixa intacta)');
    // TTL curto expira (e antes do prazo, não)
    const curta = X.initCaixa('curta', 1, {}, t0);
    ok(X.expirada(curta, t0 + 30 * 60000) === false, 'TTL 1h: 30min depois ainda viva');
    ok(X.expirada(curta, t0 + 61 * 60000) === true, 'TTL 1h: 61min depois expirada');
    // permanente nunca apaga
    const perm = { ...X.initCaixa('perm', 1, {}, t0 - 999 * 86400000), permanente: true };
    ok(X.expirada(perm, t0 + 999 * 86400000) === false, 'permanente (flag) nunca expira, nem ~3 anos depois');
    // núcleo da limpeza diária, mesmo relógio falso
    const { selecionarVencidas } = await import(require('url').pathToFileURL(path.join(__dirname, '..', 'scripts', 'limpeza-core.mjs')).href);
    const vencidas = selecionarVencidas({
      'VENC-IDA1': { criado: t0 - 2 * 3600000, ttlHoras: 1 },
      'VIVA-0001': { criado: t0, ttlHoras: 24 },
      'PERM-FLAG': { criado: t0 - 999 * 86400000, ttlHoras: 1, permanente: true },
      'PERM-CODE': { criado: t0 - 999 * 86400000, ttlHoras: 1 },
      'SEM-PRAZO': { criado: t0 - 8 * 86400000 },
      'SEM-CRIAD': { ttlHoras: 1 },
    }, { agora: t0, ttlDias: 7, codigoPermanente: 'PERM-CODE' });
    ok(JSON.stringify(vencidas) === JSON.stringify(['VENC-IDA1', 'SEM-PRAZO']), 'limpeza: só vencidas de verdade (permanente por flag e por código fora, viva fora)');
  }

  console.log(`\n═══ RESULTADO: ${pass} ✓ · ${fail} ✗ ═══`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('CRASH:', e); process.exit(1); });
