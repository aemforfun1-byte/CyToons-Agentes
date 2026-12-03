/*!
 * CyToons Agente v0.1 — assistente 2D animado (estilo Clippy) para sites.
 * CyToons Interactive · cytoons.com
 * Uso: CyToonsAgente.init({ nome, cor, personalidade, saudacao, voz, perguntas:[{p,r}], passos:[{seletor,nome,texto}] })
 */
(function (w, d) {
  'use strict';
  if (w.CyToonsAgente && w.CyToonsAgente._loaded) return;

  var SVGNS = 'http://www.w3.org/2000/svg';
  var MOUTHS = {
    fechada: 'M38 66 Q50 70 62 66',
    A: 'M40 63 Q50 80 60 63 Q50 66 40 63Z',
    E: 'M38 65 Q50 73 62 65 Q50 67 38 65Z',
    O: 'M45 64 Q50 76 55 64 Q50 60 45 64Z',
    sorriso: 'M36 63 Q50 78 64 63'
  };
  var VISEMES = ['A', 'E', 'O', 'fechada', 'A', 'sorriso', 'E', 'O'];

  var TOM = {
    formal: { fallback: 'Ainda não tenho essa informação. Por favor, utilize o formulário de contato que a equipe responde.', fim: '' },
    amigavel: { fallback: 'Boa pergunta! Ainda não sei isso, mas a equipe pode te responder pelo formulário.', fim: '' },
    divertido: { fallback: 'Opa, essa me pegou! 😅 Manda pelo formulário que o pessoal te responde rapidinho.', fim: ' 😉' }
  };

  function norm(s) {
    return (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ');
  }
  var STOP = { o: 1, a: 1, os: 1, as: 1, de: 1, da: 1, do: 1, e: 1, que: 1, eu: 1, um: 1, uma: 1, fica: 0, voces: 0, como: 1, qual: 1, onde: 1, me: 1, para: 1, pra: 1, no: 1, na: 1, em: 1, se: 1, tem: 1, e_: 1 };
  function words(s) {
    return norm(s).split(/\s+/).filter(function (x) { return x.length > 2 && !STOP[x]; });
  }
  function score(q, text) {
    var a = words(q), b = words(text), hit = 0;
    a.forEach(function (x) {
      for (var i = 0; i < b.length; i++) {
        var y = b[i];
        if (x === y || (x.length > 4 && y.length > 4 && (x.indexOf(y.slice(0, 5)) === 0 || y.indexOf(x.slice(0, 5)) === 0))) { hit++; break; }
      }
    });
    return a.length ? hit / a.length : 0;
  }

  function css(cor) {
    return '' +
      '.cta-root{position:fixed;z-index:2147483000;width:110px;height:130px;transition:left .6s cubic-bezier(.4,1.4,.5,1),top .6s cubic-bezier(.4,1.4,.5,1);font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;-webkit-tap-highlight-color:transparent}' +
      '.cta-root svg{width:110px;height:130px;overflow:visible;cursor:pointer;filter:drop-shadow(0 6px 8px rgba(0,0,0,.18))}' +
      '.cta-bob{animation:cta-bob 2.4s ease-in-out infinite;transform-origin:50px 100px}' +
      '@keyframes cta-bob{0%,100%{transform:translateY(0) scaleY(1)}50%{transform:translateY(-4px) scaleY(1.02)}}' +
      '.cta-arm{transition:transform .35s cubic-bezier(.4,1.5,.5,1)}' +
      '.cta-idleL{animation:cta-swL 2.4s ease-in-out infinite}.cta-idleR{animation:cta-swR 2.4s ease-in-out infinite}' +
      '@keyframes cta-swL{0%,100%{transform:rotate(0)}50%{transform:rotate(8deg)}}@keyframes cta-swR{0%,100%{transform:rotate(0)}50%{transform:rotate(-8deg)}}' +
      '.cta-wave{animation:cta-wave .45s ease-in-out 4 alternate}@keyframes cta-wave{from{transform:rotate(-150deg)}to{transform:rotate(-110deg)}}' +
      '.cta-eye{transition:transform .08s}.cta-blink .cta-eye{transform:scaleY(.1)}' +
      '.cta-bubble{position:fixed;z-index:2147483001;max-width:260px;min-width:160px;background:#fff;color:#1d1d1f;border-radius:16px;padding:12px 14px;font-size:14px;line-height:1.4;box-shadow:0 8px 28px rgba(0,0,0,.18);border:2px solid ' + cor + ';transition:opacity .2s,transform .2s;opacity:0;transform:scale(.9);pointer-events:none}' +
      '.cta-bubble.on{opacity:1;transform:scale(1);pointer-events:auto}' +
      '.cta-bubble b{display:block;font-size:12px;color:' + cor + ';margin-bottom:4px}' +
      '.cta-btns{display:flex;gap:6px;margin-top:10px;flex-wrap:wrap}' +
      '.cta-btns button,.cta-chat button{border:0;border-radius:999px;padding:6px 12px;font-size:13px;cursor:pointer;background:' + cor + ';color:#fff;font-weight:600}' +
      '.cta-btns button.sec{background:#eee;color:#333}' +
      '.cta-chat{display:flex;gap:6px;margin-top:10px}.cta-chat input{flex:1;min-width:0;border:1px solid #ccc;border-radius:999px;padding:6px 10px;font-size:14px;background:#fff!important;color:#111!important;-webkit-text-fill-color:#111}.cta-chat input::placeholder{color:#777!important;-webkit-text-fill-color:#777}' +
      '.cta-dots span{display:inline-block;width:6px;height:6px;margin:0 2px;border-radius:50%;background:' + cor + ';animation:cta-dot 1s infinite}' +
      '.cta-dots span:nth-child(2){animation-delay:.15s}.cta-dots span:nth-child(3){animation-delay:.3s}@keyframes cta-dot{0%,100%{opacity:.2}50%{opacity:1}}' +
      '.cta-hl{outline:3px solid ' + cor + '!important;outline-offset:4px;border-radius:8px;animation:cta-pulse 1.2s ease-in-out infinite!important}' +
      '.cta-spr{position:relative;width:130px;height:132px;cursor:pointer;filter:drop-shadow(0 8px 10px rgba(0,0,0,.25))}' +
      '.cta-spr img{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;opacity:0;transition:opacity .12s;pointer-events:none}.cta-spr img.on{opacity:1}' +
      '.cta-spr.flip img{transform:scaleX(-1)}.cta-spr .fala{transition:none}.cta-spr .base{transition:none}' +
      '.cta-fogo{position:absolute;width:18px;height:18px;border-radius:50% 50% 50% 50%/60% 60% 40% 40%;background:radial-gradient(circle at 50% 60%,#fff6b0 0,#ffd23f 30%,#ff7a1a 62%,rgba(230,40,0,0) 75%);pointer-events:none;z-index:3;animation:cta-fogo .75s ease-out forwards}' +
      '@keyframes cta-fogo{0%{transform:translate(0,0) scale(.3);opacity:0}15%{opacity:1}100%{transform:translate(var(--fx),var(--fy)) scale(var(--fs));opacity:0}}' +
      '.cta-fumaca{position:absolute;width:16px;height:16px;border-radius:50%;background:rgba(120,120,120,.35);pointer-events:none;z-index:2;animation:cta-fogo 1.3s ease-out forwards}' +
      '.cta-breath{animation:cta-br 3s ease-in-out infinite;transform-origin:50% 100%}@keyframes cta-br{0%,100%{transform:scale(1)}50%{transform:scale(1.025,.985)}}' +
      '@keyframes cta-pulse{0%,100%{box-shadow:0 0 0 0 ' + cor + '66}50%{box-shadow:0 0 0 10px ' + cor + '00}}';
  }

  function el(tag, attrs, parent) {
    var e = d.createElementNS(SVGNS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function Agente(cfg) {
    this.cfg = cfg;
    this.build();
  }

  Agente.prototype.build = function () {
    var cfg = this.cfg, self = this;
    var cor = cfg.cor || '#3A8EE6';
    this.style = d.createElement('style');
    this.style.textContent = css(cor);
    d.head.appendChild(this.style);

    var root = this.root = d.createElement('div');
    root.className = 'cta-root';
    var svg = el('svg', { viewBox: '-10 -10 120 132' });
    var bob = el('g', { 'class': 'cta-bob' }, svg);
    var OURO = '#F5B935', LINHA = '#2a1d3a';
    // lâmpada mágica e fumaça (atrás de tudo)
    el('path', { d: 'M40 88 C30 96 34 104 46 104 C58 104 70 100 76 108', stroke: cor, 'stroke-width': 14, fill: 'none', 'stroke-linecap': 'round', opacity: .55 }, bob);
    el('path', { d: 'M44 86 C36 94 40 100 50 100 C62 100 70 98 76 106', stroke: cor, 'stroke-width': 8, fill: 'none', 'stroke-linecap': 'round' }, bob);
    var lamp = el('g', {}, svg);
    el('path', { d: 'M52 110 Q66 100 80 110 Q92 108 100 100 Q98 112 86 116 L58 116 Q50 116 52 110Z', fill: OURO, stroke: LINHA, 'stroke-width': 2.5, 'stroke-linejoin': 'round' }, lamp);
    el('path', { d: 'M54 112 Q42 106 44 98', stroke: LINHA, 'stroke-width': 2.5, fill: 'none' }, lamp);
    el('ellipse', { cx: 70, cy: 118, rx: 12, ry: 3, fill: OURO, stroke: LINHA, 'stroke-width': 2 }, lamp);
    el('circle', { cx: 66, cy: 104, r: 2.5, fill: '#e0453a' }, lamp);
    // braços (atrás do corpo)
    var braco = function (dd, cx, cy, g) {
      el('path', { d: dd, stroke: LINHA, 'stroke-width': 10, fill: 'none', 'stroke-linecap': 'round' }, g);
      el('path', { d: dd, stroke: cor, 'stroke-width': 6, fill: 'none', 'stroke-linecap': 'round' }, g);
      el('circle', { cx: cx, cy: cy - 7, r: 4.5, fill: OURO, stroke: LINHA, 'stroke-width': 1.5 }, g);
      el('circle', { cx: cx, cy: cy, r: 6, fill: cor, stroke: LINHA, 'stroke-width': 2.5 }, g);
    };
    this.armL = el('g', { 'class': 'cta-arm', style: 'transform-origin:22px 66px' }, bob);
    var aL = el('g', { 'class': 'cta-idleL', style: 'transform-origin:22px 66px' }, this.armL);
    braco('M24 66 Q8 76 4 90', 4, 92, aL);
    this.armR = el('g', { 'class': 'cta-arm', style: 'transform-origin:78px 66px' }, bob);
    this.armRidle = el('g', { 'class': 'cta-idleR', style: 'transform-origin:78px 66px' }, this.armR);
    braco('M76 66 Q92 76 96 90', 96, 92, this.armRidle);
    // dedo indicador (aparece ao apontar)
    this.finger = el('path', { d: 'M99 94 L106 100', stroke: LINHA, 'stroke-width': 4, 'stroke-linecap': 'round', opacity: 0 }, this.armRidle);
    // tronco com colete
    this.body = el('path', { d: 'M26 70 Q26 60 38 60 L62 60 Q74 60 74 70 Q72 86 50 92 Q28 86 26 70Z', fill: cor, stroke: LINHA, 'stroke-width': 2.5 }, bob);
    el('path', { d: 'M38 60 Q36 76 42 88 M62 60 Q64 76 58 88', stroke: '#7b3fa0', 'stroke-width': 5, fill: 'none', 'stroke-linecap': 'round' }, bob);
    el('path', { d: 'M30 82 Q50 90 70 82', stroke: OURO, 'stroke-width': 3, fill: 'none' }, bob);
    // cabeça
    el('ellipse', { cx: 50, cy: 50, rx: 25, ry: 24, fill: cor, stroke: LINHA, 'stroke-width': 2.5 }, bob);
    el('ellipse', { cx: 24, cy: 52, rx: 4, ry: 6, fill: cor, stroke: LINHA, 'stroke-width': 2 }, bob);
    el('ellipse', { cx: 76, cy: 52, rx: 4, ry: 6, fill: cor, stroke: LINHA, 'stroke-width': 2 }, bob);
    el('circle', { cx: 23, cy: 59, r: 2.2, fill: OURO, stroke: LINHA, 'stroke-width': 1 }, bob);
    // turbante com joia e pena
    el('path', { d: 'M24 38 Q22 14 50 10 Q78 14 76 38 Q50 30 24 38Z', fill: '#fff6e6', stroke: LINHA, 'stroke-width': 2.5, 'stroke-linejoin': 'round' }, bob);
    el('path', { d: 'M28 30 Q50 20 72 30 M30 22 Q50 14 70 22', stroke: '#e8d3b0', 'stroke-width': 2, fill: 'none' }, bob);
    el('path', { d: 'M52 16 Q60 -4 70 -6 Q62 6 56 18Z', fill: '#e0453a', stroke: LINHA, 'stroke-width': 1.5 }, bob);
    el('path', { d: 'M50 18 l6 6 l-6 6 l-6 -6Z', fill: '#e0453a', stroke: OURO, 'stroke-width': 2 }, bob);
    // olhos
    this.face = el('g', {}, bob);
    var eyes = el('g', {}, this.face);
    [40, 60].forEach(function (x) {
      var g = el('g', { 'class': 'cta-eye', style: 'transform-origin:' + x + 'px 50px' }, eyes);
      el('ellipse', { cx: x, cy: 50, rx: 7, ry: 9, fill: '#fff', stroke: LINHA, 'stroke-width': 2 }, g);
      el('circle', { cx: x + 1, cy: 52, r: 3.6, fill: '#1d1d1f', 'class': 'cta-pupil' }, g);
      el('circle', { cx: x + 2.3, cy: 50, r: 1.2, fill: '#fff' }, g);
    });
    this.eyes = eyes;
    this.brows = el('g', { style: 'transition:transform .2s' }, this.face);
    el('path', { d: 'M32 39 Q39 35 46 40', stroke: LINHA, 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round' }, this.brows);
    el('path', { d: 'M54 40 Q61 35 68 39', stroke: LINHA, 'stroke-width': 3, fill: 'none', 'stroke-linecap': 'round' }, this.brows);
    // bigode e cavanhaque
    el('path', { d: 'M50 61 Q42 58 34 64 Q42 63 50 63 Q58 63 66 64 Q58 58 50 61Z', fill: LINHA }, this.face);
    el('path', { d: 'M45 74 Q50 86 55 74Z', fill: LINHA }, bob);
    this.mouth = el('path', { d: MOUTHS.sorriso, stroke: LINHA, 'stroke-width': 2.5, fill: '#7a2a2a', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, this.face);
    root.appendChild(svg);
    this.svg = svg;

    var bub = this.bubble = d.createElement('div');
    bub.className = 'cta-bubble';
    (cfg.container || d.body).appendChild(root);
    (cfg.container || d.body).appendChild(bub);

    if (cfg.sprites) this.usarSprites(cfg.sprites);
    this.liberarAudio();
    root.addEventListener('click', function (e) { if (self._dormindo || self._roteiroAtivo) return; if (e.target.closest && e.target.closest('.cta-root')) self.abrirChat(); });
    this.home();
    this.blinkLoop();
    this.ligarAjudaContextual();
    var me = this;
    this._onResize = function () { if (!me.alvo) me.home(); else me.irPara(me.alvo, true); };
    w.addEventListener('resize', this._onResize);
    w.addEventListener('scroll', this._onResize, true);
    setTimeout(function () { me.baforada && me.baforada(); }, 500);
    setTimeout(function () { me.acenar(); var bts = [['Iniciar tour', function () { me.tour(); }], ['Perguntar', function () { me.abrirChat(); }, 'sec']]; if (cfg.roteiro && cfg.roteiro.length) { me.ouvirEnvio(); me._dormindo = true; me.bubble.innerHTML = '<b>' + (cfg.nome || 'Gênio') + '</b><span class="cta-txt">Zzz... ' + (cfg.dormindo || 'toque para me acordar') + '</span>'; me.bubble.classList.add('on'); me.posBubble(); var acorda = function () { d.removeEventListener('pointerdown', acorda, true); d.removeEventListener('keydown', acorda, true); try { var AC = w.AudioContext || w.webkitAudioContext; me._ac = me._ac || new AC(); me._ac.resume && me._ac.resume(); } catch (e) {} me._liberado = true; me._humInicial = true; setTimeout(function () { me._dormindo = false; me.roteiro(0, bts); }, 150); }; d.addEventListener('pointerdown', acorda, true); d.addEventListener('keydown', acorda, true); return; } me.falar(cfg.saudacao || ('Seu desejo é uma ordem! Sou o ' + (cfg.nome || 'Gênio') + '. Quer que eu te mostre esta página?'), bts); if (cfg.saudacao2) { me._etapa = 1; me.continuar(cfg.saudacao2, bts, cfg.pausa || 3000); } }, cfg.sprites ? 1400 : 600);
  };


  // Modo personagem realista: troca o SVG por imagens de poses (base, aponta, acena, fala)
  Agente.prototype.usarSprites = function (sp) {
    var self = this, box = d.createElement('div');
    box.className = 'cta-spr cta-bob';
    var inner = d.createElement('div');
    inner.className = 'cta-breath';
    inner.style.cssText = 'position:absolute;inset:0';
    box.appendChild(inner);
    this.imgs = {};
    ['base', 'fala', 'aponta', 'acena'].forEach(function (k) {
      if (!sp[k]) return;
      var im = d.createElement('img');
      im.src = sp[k]; im.alt = ''; im.className = k;
      inner.appendChild(im);
      self.imgs[k] = im;
    });
    this.svg.style.display = 'none';
    this.root.appendChild(box);
    this.root.style.width = '130px'; this.root.style.height = '132px';
    this.sprBox = box;
    this.pose = 'base';
    this.mostrar('base');
    var boca = function (dd) { if (self.pose === 'base' || self.pose === 'fala') self.mostrar(dd === MOUTHS.sorriso || dd === MOUTHS.fechada || dd === MOUTHS.E ? 'base' : 'fala', true); };
    this.mouth = { setAttribute: function (k, v) { boca(v); } };
    this.blinkLoop = function () {};
    this.acenar = function () {
      self.mostrar('acena');
      clearTimeout(self._aceT);
      self._aceT = setTimeout(function () { if (self.pose === 'acena') self.mostrar('base'); }, 1900);
    };
    this.pensar = function (on) {
      box.style.transform = on ? 'rotate(-4deg)' : '';
      clearInterval(self._fungT);
      if (on) { self.fungada(); self._fungT = setInterval(function () { self.fungada(); }, (self.cfg && self.cfg.sons && self.cfg.sons.fungada) ? 2600 : 1500); }
    };
    this.apontar = function (target) {
      if (!target) { box.classList.remove('flip'); if (self.pose === 'aponta') self.mostrar('base'); return; }
      var r = target.getBoundingClientRect();
      box.classList.toggle('flip', r.left + r.width / 2 < self.x + 65);
      self.mostrar('aponta');
    };
  };

  // Baforada de foguinho saindo da boca (so no modo sprites)
  Agente.prototype.baforada = function () {
    var box = this.sprBox, self = this;
    if (!box || (w.matchMedia && w.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
    var esq = (this.x || 0) + 65 > (w.innerWidth || 800) / 2;
    var dir = esq ? -1 : 1;
    var bx = 63, by = 34; // boca, em % do sprite
    self.rugido();
    var n = 0, t = setInterval(function () {
      for (var i = 0; i < 3; i++) {
        var f = d.createElement('span');
        var fum = n > 10 && i === 0;
        f.className = fum ? 'cta-fumaca' : 'cta-fogo';
        f.style.left = 'calc(' + bx + '% - 9px)'; f.style.top = 'calc(' + by + '% - 9px)';
        f.style.setProperty('--fx', (dir * (45 + Math.random() * 55)) + 'px');
        f.style.setProperty('--fy', (-25 - Math.random() * 35) + 'px');
        f.style.setProperty('--fs', (fum ? 2.4 : 1.4 + Math.random() * 1.2).toFixed(2));
        box.appendChild(f);
        setTimeout(function (x) { return function () { x.remove(); }; }(f), 1400);
      }
      if (++n > 13) clearInterval(t);
    }, 45);
    if (self.imgs && self.imgs.fala && (self.pose === 'base' || self.pose === 'fala')) { self.mostrar('fala', true); setTimeout(function () { self.mostrar('base', true); }, 700); }
  };

  // Rugido curto sintetizado (WebAudio). So toca depois de o visitante tocar na pagina.
  Agente.prototype.liberarAudio = function () {
    var self = this, AC = w.AudioContext || w.webkitAudioContext; if (!AC) return;
    var f = function () { try { self._ac = self._ac || new AC(); self._ac.resume && self._ac.resume(); } catch (e) {} self._liberado = true; if (!self._humInicial) { self._humInicial = true; var pend = self._pendente; setTimeout(function () { if (pend && self._pendente === pend && self.bubble && self.bubble.classList.contains('on')) self.reFalar(pend); else self.som('hum'); }, 50); } d.removeEventListener('pointerdown', f, true); d.removeEventListener('keydown', f, true); };
    d.addEventListener('pointerdown', f, true); d.addEventListener('keydown', f, true);
  };

  // Depois da primeira fala: espera terminar, faz uma pausa e, se o visitante nao interagiu com o mascote, continua.
  Agente.prototype.continuar = function (texto, bts, pausa) {
    var self = this;
    clearInterval(this._contT); clearTimeout(this._contT2);
    this._contT = setInterval(function () {
      if (self._etapa !== 1) { clearInterval(self._contT); return; }
      if (self._speaking || self._digitando) return;
      clearInterval(self._contT);
      self._contT2 = setTimeout(function () { if (self._etapa === 1) { self._etapa = 2; self.falar(texto, bts); } }, pausa);
    }, 300);
  };

  // Chama cb quando a fala atual terminar (texto digitado e voz encerrada).
  Agente.prototype.aoTerminar = function (cb) {
    var self = this; clearInterval(this._fimT);
    this._fimT = setInterval(function () { if (self._speaking || self._digitando) return; clearInterval(self._fimT); cb(); }, 250);
  };

  // Roteiro de abertura: cada fala espera a pausa; se o visitante interagir com o mascote, o roteiro para.
  Agente.prototype.roteiro = function (i, bts) {
    var self = this, r = this.cfg.roteiro[i]; if (!r) return;
    this._roteiroAtivo = true; this._roteiroId = (this._roteiroId || 0) + 1; var id = this._roteiroId;
    this._falandoRoteiro = true; this.falar(r.texto, bts); this._falandoRoteiro = false;
    this.aoTerminar(function () {
      if (!self._roteiroAtivo || self._roteiroId !== id) return;
      self._contT2 = setTimeout(function () {
        if (!self._roteiroAtivo || self._roteiroId !== id) return;
        if (r.acao === 'tour') { self._roteiroAtivo = false; self.tour(); return; }
        self.roteiro(i + 1, bts);
      }, r.pausa || 0);
    });
  };

  // Quando o formulario de orcamento e enviado: fala de retorno e despedida.
  Agente.prototype.ouvirEnvio = function () {
    var self = this, cfg = this.cfg, el = this.campoForm && this.campoForm('enviar');
    var form = el && el.closest ? el.closest('form') : null; if (!form || !cfg.retorno) return;
    form.addEventListener('submit', function () {
      setTimeout(function () {
        self.falar(cfg.retorno, []);
        if (cfg.despedida) self.aoTerminar(function () { setTimeout(function () { var dp = cfg.despedida; if (dp.push) dp = dp[Math.floor(Math.random() * dp.length)]; self.falar(dp, [['Fechar', function () { self.fecharBalao(); }, 'sec']]); }, 1200); });
      }, 300);
    });
  };

  // Repete so a voz de uma fala que o navegador bloqueou antes do primeiro toque.
  Agente.prototype.reFalar = function (texto) {
    var self = this, cfg = this.cfg; this._pendente = null;
    if (cfg.falas && cfg.falas[texto]) { try { var a = this._falaAudio = new Audio(cfg.falas[texto]); this._speaking = true; a.onended = a.onerror = function () { self._speaking = false; }; var pr = a.play(); if (pr && pr.catch) pr.catch(function () { self._speaking = false; }); } catch (e) {} return; }
    if (w.speechSynthesis && w.SpeechSynthesisUtterance) { var u = new SpeechSynthesisUtterance(texto.replace(/Cydrak/g, cfg.pronuncia || 'Sáidrak').replace(/CyToons/gi, 'Sai Túns')); u.lang = 'pt-BR'; u.rate = cfg.velocidade || 0.92; u.pitch = cfg.tom || 0.4; w.speechSynthesis.speak(u); }
  };

  Agente.prototype.som = function (k) {
    var sons = this.cfg && this.cfg.sons; if (!sons || !sons[k] || this.cfg.voz === false) return false;
    try {
      this._audios = this._audios || {};
      var a = this._audios[k] || (this._audios[k] = new Audio(sons[k]));
      a.currentTime = 0; var pr = a.play(); if (pr && pr.catch) pr.catch(function () {});
      this._somTocou = true;
    } catch (e) { return false; }
    return true;
  };

  Agente.prototype.rugido = function () {
    if (this.cfg && this.cfg.voz === false) return;
    if (this.som('hum')) return;
    var AC = w.AudioContext || w.webkitAudioContext; if (!AC) return;
    try {
      var ac = this._ac || (this._ac = new AC());
      if (ac.state !== 'running') { ac.resume && ac.resume(); if (ac.state !== 'running') return; }
      var t = ac.currentTime, dur = 1.1;
      var buf = ac.createBuffer(1, ac.sampleRate * dur, ac.sampleRate), dt = buf.getChannelData(0);
      for (var i = 0; i < dt.length; i++) dt[i] = Math.random() * 2 - 1;
      var ru = ac.createBufferSource(); ru.buffer = buf;
      var lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(900, t); lp.frequency.exponentialRampToValueAtTime(220, t + dur);
      var os = ac.createOscillator(); os.type = 'sawtooth'; os.frequency.setValueAtTime(95, t); os.frequency.exponentialRampToValueAtTime(48, t + dur);
      var lfo = ac.createOscillator(); lfo.frequency.value = 28; var lg = ac.createGain(); lg.gain.value = 18; lfo.connect(lg); lg.connect(os.frequency);
      var g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.12); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      var g2 = ac.createGain(); g2.gain.value = 0.5;
      ru.connect(lp); lp.connect(g); os.connect(g2); g2.connect(lp);
      g.connect(ac.destination);
      ru.start(t); os.start(t); lfo.start(t); ru.stop(t + dur); os.stop(t + dur); lfo.stop(t + dur);
    } catch (e) {}
  };

  // Fungadas de dragao enquanto pensa (WebAudio)
  Agente.prototype.fungada = function () {
    if (this.cfg && this.cfg.voz === false) return;
    if (this.som('fungada')) return;
    var ac = this._ac; if (!ac || ac.state !== 'running') return;
    try {
      var t0 = ac.currentTime;
      [0, 0.28].forEach(function (off) {
        var t = t0 + off, dur = 0.22;
        var buf = ac.createBuffer(1, Math.floor(ac.sampleRate * dur), ac.sampleRate), dt = buf.getChannelData(0);
        for (var i = 0; i < dt.length; i++) dt[i] = Math.random() * 2 - 1;
        var src = ac.createBufferSource(); src.buffer = buf;
        var bp = ac.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.2; bp.frequency.setValueAtTime(600, t); bp.frequency.linearRampToValueAtTime(1500, t + dur);
        var g = ac.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.25, t + 0.06); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(bp); bp.connect(g); g.connect(ac.destination); src.start(t); src.stop(t + dur);
      });
    } catch (e) {}
  };

  Agente.prototype.mostrar = function (k, boca) {
    if (!this.imgs || !this.imgs[k]) return;
    if (!boca) this.pose = k;
    else if (k === 'fala' || k === 'base') this.pose = this.pose === 'fala' || this.pose === 'base' ? k : this.pose;
    for (var n in this.imgs) this.imgs[n].classList.toggle('on', n === k);
  };

  Agente.prototype.area = function () {
    var c = this.cfg.container;
    if (c) { var r = c.getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height }; }
    return { l: 0, t: 0, w: w.innerWidth, h: w.innerHeight };
  };

  Agente.prototype.pos = function (x, y) {
    this.x = x; this.y = y;
    this.root.style.left = x + 'px';
    this.root.style.top = y + 'px';
    this.posBubble();
  };

  Agente.prototype.home = function () {
    var a = this.area(), esq = this.cfg.posicao === 'esquerda';
    this.alvo = null;
    this.pos(esq ? a.l + 12 : a.l + a.w - 122, a.t + a.h - 142);
    this.apontar(null);
  };

  Agente.prototype.posBubble = function () {
    var b = this.bubble, a = this.area();
    var bw = Math.min(260, a.w - 24);
    b.style.maxWidth = bw + 'px';
    var bh = b.offsetHeight || 80;
    var left = this.x + 55 - bw / 2;
    left = Math.max(a.l + 8, Math.min(left, a.l + a.w - bw - 8));
    var top = this.y - bh - 6;
    if (top < a.t + 8) top = this.y + 135;
    b.style.left = left + 'px';
    b.style.top = top + 'px';
  };

  Agente.prototype.blinkLoop = function () {
    var self = this;
    clearTimeout(this._blink);
    this._blink = setTimeout(function () {
      self.svg.classList.add('cta-blink');
      setTimeout(function () { self.svg.classList.remove('cta-blink'); self.blinkLoop(); }, 130);
    }, 2000 + Math.random() * 4000);
  };

  Agente.prototype.acenar = function () {
    var r = this.armRidle;
    this.armR.style.transform = 'rotate(0deg)';
    r.classList.remove('cta-idleR');
    r.classList.add('cta-wave');
    setTimeout(function () { r.classList.remove('cta-wave'); r.classList.add('cta-idleR'); }, 1900);
  };

  Agente.prototype.pensar = function (on) {
    this.brows.style.transform = on ? 'translateY(-4px)' : '';
    var pupils = this.eyes.querySelectorAll('.cta-pupil');
    for (var i = 0; i < pupils.length; i++) pupils[i].setAttribute('cy', on ? 47 : 52);
    this.armL.style.transform = on ? 'rotate(-120deg)' : '';
  };

  Agente.prototype.apontar = function (target) {
    if (!target) {
      this.armR.style.transform = '';
      this.armRidle.classList.add('cta-idleR');
      this.finger.setAttribute('opacity', 0);
      return;
    }
    var r = target.getBoundingClientRect();
    var sx = this.x + 87, sy = this.y + 70; // ombro direito aproximado na tela
    var tx = r.left + r.width / 2, ty = r.top + r.height / 2;
    var ang = Math.atan2(ty - sy, tx - sx) * 180 / Math.PI;
    var base = Math.atan2(24, 18) * 180 / Math.PI; // ângulo de repouso do braço
    this.armRidle.classList.remove('cta-idleR');
    this.armR.style.transform = 'rotate(' + (ang - base) + 'deg)';
    this.finger.setAttribute('opacity', 1);
  };

  Agente.prototype.irPara = function (target, semScroll) {
    var self = this;
    this.alvo = target;
    if (!semScroll && target.scrollIntoView) {
      try { target.scrollIntoView({ behavior: 'smooth', block: 'center' }); } catch (e) { target.scrollIntoView(); }
    }
    setTimeout(function () {
      var a = self.area(), r = target.getBoundingClientRect();
      var x = r.left - 120;
      if (x < a.l + 4) x = r.right + 10;
      if (x + 110 > a.l + a.w) x = Math.max(a.l + 4, Math.min(r.left, a.l + a.w - 114));
      var y = r.top + r.height / 2 - 70;
      if (x === Math.max(a.l + 4, Math.min(r.left, a.l + a.w - 114))) y = r.bottom + 8; // sem espaço lateral: fica embaixo
      y = Math.max(a.t + 4, Math.min(y, a.t + a.h - 134));
      self.pos(x, y);
      setTimeout(function () { self.apontar(target); }, 450);
    }, semScroll ? 0 : 350);
  };

  Agente.prototype.destacar = function (target) {
    if (this._hl) this._hl.classList.remove('cta-hl');
    this._hl = target;
    if (target) target.classList.add('cta-hl');
  };

  Agente.prototype.calar = function () {
    clearInterval(this._mouthT); clearTimeout(this._typeT);
    if (w.speechSynthesis) w.speechSynthesis.cancel();
    if (this._falaAudio) { try { this._falaAudio.pause(); } catch (e) {} }
    this.mouth.setAttribute('d', MOUTHS.sorriso);
  };

  Agente.prototype.falar = function (texto, botoes, extraHTML) {
    var self = this, cfg = this.cfg, b = this.bubble;
    if (!this._falandoRoteiro && texto !== cfg.saudacao && texto !== cfg.saudacao2) { this._etapa = 0; this._roteiroAtivo = false; clearInterval(this._contT); clearTimeout(this._contT2); }
    this.calar();
    this.pensar(false);
    b.innerHTML = '<b>' + (cfg.nome || 'Gênio') + '</b><span class="cta-txt"></span>';
    var span = b.querySelector('.cta-txt');
    var btns = d.createElement('div');
    btns.className = 'cta-btns';
    (botoes || []).forEach(function (bt) {
      var x = d.createElement('button');
      x.textContent = bt[0];
      if (bt[2]) x.className = bt[2];
      x.onclick = function (e) { e.stopPropagation(); bt[1](); };
      btns.appendChild(x);
    });
    if (botoes && botoes.length) b.appendChild(btns);
    if (extraHTML) b.appendChild(extraHTML);
    b.classList.add('on');
    this.posBubble();

    var i = 0, v = 0;
    this._mouthT = setInterval(function () {
      self.mouth.setAttribute('d', MOUTHS[VISEMES[v++ % VISEMES.length]]);
    }, 110);
    this._digitando = true;
    var typing = function () {
      span.textContent = texto.slice(0, ++i);
      if (i >= texto.length) self._digitando = false;
      self.posBubble();
      if (i < texto.length) self._typeT = setTimeout(typing, 28);
      else if (!self._speaking) self.fimFala();
    };
    typing();

    this._speaking = false;
    this._pendente = null;
    var gravada = cfg.voz !== false && cfg.falas && cfg.falas[texto];
    if (gravada) {
      try {
        var a = this._falaAudio = new Audio(gravada);
        this._speaking = true;
        a.onended = a.onerror = function () { self._speaking = false; if (i >= texto.length) self.fimFala(); };
        var pr = a.play();
        if (pr && pr.catch) pr.catch(function () { self._speaking = false; self._pendente = texto; if (i >= texto.length) self.fimFala(); });
      } catch (e) { this._speaking = false; }
      return;
    }
    if (cfg.voz !== false && !this._liberado && w.speechSynthesis) { this._pendente = texto; return; }
    if (cfg.voz !== false && w.speechSynthesis && w.SpeechSynthesisUtterance) {
      try {
        var falado = texto.replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, '').replace(/Cydrak/g, cfg.pronuncia || 'Sáidrak').replace(/CyToons/gi, 'Sai Túns');
        var u = new SpeechSynthesisUtterance(falado);
        u.lang = 'pt-BR';
        u.rate = cfg.velocidade || 0.92;
        u.pitch = cfg.tom || 0.4;
        var vs = w.speechSynthesis.getVoices().filter(function (x) { return /pt[-_]BR/i.test(x.lang); });
        var nota = function (v) {
          var n = (v.name || '') + ' ' + (v.voiceURI || ''), p = 0;
          if (/antonio|francisco|daniel|thiago|ricardo|humberto|donato|fabio|julio|nicolau|valerio|male|masculin|homem|ptd|pte/i.test(n)) p += 10;
          if (/female|feminin|mulher|francisca|maria|luciana|thalita|leila|manuela|yara|giovanna|brenda|elza|afs/i.test(n)) p -= 10;
          if (/natural|neural|online|network|google|enhanced|premium/i.test(n)) p += 4;
          if (cfg.vozPreferida && n.toLowerCase().indexOf(cfg.vozPreferida.toLowerCase()) >= 0) p += 50;
          return p;
        };
        vs.sort(function (a, b) { return nota(b) - nota(a); });
        if (vs.length) u.voice = vs[0];
        if (vs.length && nota(vs[0]) < 10 && !cfg.tom) u.pitch = 0.15;
        this._speaking = true;
        u.onend = u.onerror = function () { self._speaking = false; if (i >= texto.length) self.fimFala(); };
        w.speechSynthesis.speak(u);
      } catch (e) { this._speaking = false; }
    }
  };

  Agente.prototype.fimFala = function () {
    clearInterval(this._mouthT);
    this.mouth.setAttribute('d', MOUTHS.sorriso);
  };

  Agente.prototype.fecharBalao = function () {
    this.calar();
    this.bubble.classList.remove('on');
  };

  Agente.prototype.passosValidos = function () {
    var base = this.cfg.container || d;
    return (this.cfg.passos || []).map(function (p) {
      var t = null;
      try { t = base.querySelector(p.seletor); } catch (e) {}
      return t ? { p: p, el: t } : null;
    }).filter(Boolean);
  };

  Agente.prototype.tour = function (idx) {
    var self = this, ps = this.passosValidos();
    idx = idx || 0;
    if (idx >= ps.length) {
      this.destacar(null); this.home(); this.acenar();
      this.falar(this.cfg.fimTour || ('Pronto! Se precisar, é só tocar em mim.' + (TOM[this.cfg.personalidade] || TOM.amigavel).fim), [['Fechar', function () { self.fecharBalao(); }, 'sec']]);
      return;
    }
    var s = ps[idx];
    this.fecharBalao();
    this.destacar(s.el);
    this.irPara(s.el);
    setTimeout(function () {
      self.falar(s.p.texto, [
        [idx + 1 < ps.length ? 'Próximo' : 'Concluir', function () { self.tour(idx + 1); }],
        ['Pular', function () { self.destacar(null); self.home(); self.fecharBalao(); }, 'sec']
      ]);
    }, 900);
  };

  Agente.prototype.explicar = function (s) {
    var self = this;
    this.fecharBalao();
    this.destacar(s.el);
    this.irPara(s.el);
    setTimeout(function () {
      self.falar(s.p.texto, [['Ok', function () { self.destacar(null); self.home(); self.fecharBalao(); }, 'sec']]);
    }, 900);
  };

  Agente.prototype.ligarAjudaContextual = function () {
    var self = this;
    this._hover = null;
    this.passosValidos().forEach(function (s) {
      if (s.el._ctaBound) return;
      s.el._ctaBound = true;
      s.el.addEventListener('mouseenter', function () {
        clearTimeout(self._hover);
        self._hover = setTimeout(function () { if (self._hl !== s.el && !self.bubble.classList.contains('on')) self.explicar(s); }, 1000);
      });
      s.el.addEventListener('mouseleave', function () { clearTimeout(self._hover); });
      s.el.addEventListener('click', function (e) { if (self.bubble.contains(e.target)) return; if (self._hl !== s.el) self.explicar(s); });
    });
  };

  Agente.prototype.abrirChat = function () {
    var self = this;
    var box = d.createElement('div');
    box.className = 'cta-chat';
    box.innerHTML = '<input type="text" placeholder="Digite sua dúvida..."><button>Enviar</button>';
    var inp = box.querySelector('input');
    var go = function () { var q = inp.value.trim(); if (q) self.responder(q); };
    box.querySelector('button').onclick = function (e) { e.stopPropagation(); go(); };
    inp.onkeydown = function (e) { if (e.key === 'Enter') go(); };
    this.destacar(null);
    this.falar('Em que posso ajudar?', [], box);
    setTimeout(function () { inp.focus(); }, 50);
  };

  Agente.prototype.responder = function (q) {
    var self = this, cfg = this.cfg;
    if (cfg.ia && w.fetch && !this._semIA) return this.responderIA(q);
    return this.responderLocal(q);
  };

  Agente.prototype.textoPagina = function () {
    var base = this.cfg.container || d.body, t = '';
    try { t = (base.innerText || '').replace(/\s+/g, ' '); } catch (e) {}
    var b = this.bubble.innerText || '';
    if (b) t = t.replace(b.replace(/\s+/g, ' '), '');
    return t.slice(0, 4000);
  };

  Agente.prototype.responderIA = function (q) {
    var self = this, cfg = this.cfg, b = this.bubble;
    var ps = this.passosValidos();
    this.calar();
    b.innerHTML = '<b>' + (cfg.nome || 'Cydrak') + '</b><span class="cta-dots"><span></span><span></span><span></span></span>';
    this.posBubble();
    this.pensar(true);
    this.hist = this.hist || [];
    var corpo = {
      pergunta: q, nome: cfg.nome, personalidade: cfg.personalidade,
      passos: ps.map(function (s) { return { nome: s.p.nome, texto: s.p.texto }; }),
      perguntas: cfg.perguntas || [], pagina: this.textoPagina(), historico: this.hist.slice(-6),
      conhecimento: cfg.conhecimento || '', areas: this.opcoesArea()
    };
    var ctrl = w.AbortController ? new AbortController() : null;
    var to = setTimeout(function () { if (ctrl) ctrl.abort(); }, 15000);
    w.fetch(cfg.ia, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=UTF-8' }, body: JSON.stringify(corpo), signal: ctrl ? ctrl.signal : undefined })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        clearTimeout(to);
        if (!j || !j.resposta) throw new Error('sem resposta');
        self.hist.push({ role: 'user', content: q }, { role: 'assistant', content: j.resposta });
        var alvo = (j.apontar != null && ps[j.apontar]) ? ps[j.apontar] : null;
        var preenchido = j.formulario ? self.preencherForm(j.formulario) : null;
        if (preenchido) { alvo = { el: preenchido }; if (!/formul/i.test(j.resposta)) j.resposta += ' Deixei o formulário preenchido: é só revisar e tocar em Enviar.'; }
        var bts = [['Outra dúvida', function () { self.abrirChat(); }], ['Fechar', function () { self.destacar(null); self.home(); self.fecharBalao(); }, 'sec']];
        if (alvo) {
          self.fecharBalao(); self.destacar(alvo.el); self.irPara(alvo.el);
          setTimeout(function () { if (preenchido) self.baforada(); self.falar(j.resposta, bts); }, 900);
        } else { self.destacar(null); self.home(); self.falar(j.resposta, bts); }
      })
      .catch(function () { clearTimeout(to); self.responderLocal(q); });
  };

  Agente.prototype.campoForm = function (k) {
    var f = this.cfg.formulario; if (!f || !f[k]) return null;
    try { return (this.cfg.container || d).querySelector(f[k]); } catch (e) { return null; }
  };

  Agente.prototype.opcoesArea = function () {
    var el = this.campoForm('area');
    if (!el || !el.options) return [];
    return Array.prototype.map.call(el.options, function (o) { return o.text.trim(); }).filter(Boolean);
  };

  Agente.prototype.preencherForm = function (dados) {
    var self = this, f = this.cfg.formulario, mexeu = false;
    if (!f) return null;
    function por(el, v) {
      if (!el || v == null || String(v).trim() === '') return;
      v = String(v).trim();
      if (el.type === 'radio' || el.type === 'checkbox') { el.checked = true; el.dispatchEvent(new Event('change', { bubbles: true })); mexeu = true; return; }
      if (el.tagName === 'SELECT') {
        var alvo = norm(v), op = Array.prototype.filter.call(el.options, function (o) { return norm(o.text) === alvo || norm(o.value) === alvo; })[0]
          || Array.prototype.filter.call(el.options, function (o) { return norm(o.text).indexOf(alvo) >= 0 || alvo.indexOf(norm(o.text)) >= 0; })[0];
        if (!op) return; el.value = op.value;
      } else el.value = v;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      mexeu = true;
    }
    ['nome', 'contato', 'empresa', 'area', 'detalhe'].forEach(function (k) { por(self.campoForm(k), dados[k]); });
    if (mexeu && f.tipo) por(self.campoForm('tipo'), f.tipoValor || 'Orçamento');
    if (!mexeu) return null;
    return self.campoForm('enviar') || self.campoForm('detalhe');
  };

  Agente.prototype.responderLocal = function (q) {
    var self = this, cfg = this.cfg;
    var best = null, bs = 0;
    (cfg.perguntas || []).forEach(function (x) {
      var s = score(q, x.p + ' ' + x.p + ' ' + x.r);
      if (s > bs) { bs = s; best = { tipo: 'qa', x: x }; }
    });
    this.passosValidos().forEach(function (s) {
      var sc = score(q, (s.p.nome || '') + ' ' + (s.p.nome || '') + ' ' + s.p.texto);
      if (sc > bs) { bs = sc; best = { tipo: 'passo', x: s }; }
    });
    var b = this.bubble;
    this.calar();
    b.innerHTML = '<b>' + (cfg.nome || 'Gênio') + '</b><span class="cta-dots"><span></span><span></span><span></span></span>';
    this.posBubble();
    this.pensar(true);
    setTimeout(function () {
      var tom = TOM[cfg.personalidade] || TOM.amigavel;
      if (best && bs >= 0.34) {
        if (best.tipo === 'passo') return self.explicar(best.x);
        self.destacar(null); self.home();
        self.falar(best.x.r + tom.fim, [['Outra dúvida', function () { self.abrirChat(); }], ['Fechar', function () { self.fecharBalao(); }, 'sec']]);
      } else {
        var form = self.passosValidos().filter(function (s) { return /form|contato/i.test(s.p.seletor + ' ' + (s.p.nome || '')); })[0];
        if (form) { self.destacar(form.el); self.irPara(form.el); }
        setTimeout(function () {
          self.falar(tom.fallback, [['Outra dúvida', function () { self.abrirChat(); }], ['Fechar', function () { self.destacar(null); self.home(); self.fecharBalao(); }, 'sec']]);
        }, form ? 900 : 0);
      }
    }, 700);
  };

  Agente.prototype.destruir = function () {
    this.calar();
    clearTimeout(this._blink);
    this.destacar(null);
    w.removeEventListener('resize', this._onResize);
    w.removeEventListener('scroll', this._onResize, true);
    this.root.remove(); this.bubble.remove(); this.style.remove();
  };

  w.CyToonsAgente = {
    _loaded: true,
    init: function (cfg) { return new Agente(cfg || {}); }
  };

  // Auto-init: <script src=".../agente.js" data-config='{...}'></script>
  var cur = d.currentScript;
  if (cur && cur.getAttribute('data-config')) {
    var start = function () {
      try { w.CyToonsAgente.init(JSON.parse(cur.getAttribute('data-config'))); } catch (e) { console.error('CyToons Agente: config inválida', e); }
    };
    if (d.readyState === 'loading') d.addEventListener('DOMContentLoaded', start); else start();
  }
  if (w.speechSynthesis) w.speechSynthesis.getVoices();
})(window, document);
