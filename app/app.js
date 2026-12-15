let aba='add';
const $=id=>document.getElementById(id);
const S={itens:new Map(),produtos:new Map(),compras:new Map()};
let ready=false;
const brl=n=>n.toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const num=v=>{const n=parseFloat(String(v).replace(',','.'));return isFinite(n)&&n>=0?n:null};
const fmt=v=>v==null?'':String(v).replace('.',',');
const key=s=>s.normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim().replace(/[^a-z0-9]+/g,'-').slice(0,80)||'item';
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
const el=(t,p={},...c)=>{const e=Object.assign(document.createElement(t),p);e.append(...c);return e};
/* peso médio aproximado por unidade (g), ajustável no app */
const PESOS={limao:100,banana:130,maca:160,laranja:200,tomate:120,cebola:150,batata:170,cenoura:120,pepino:250,pimentao:150,abobrinha:300,manga:400,pera:170,alho:50,mamao:1200,abacate:500,chuchu:250,beterraba:150,tangerina:180};
const pesoPadrao=n=>PESOS[key(n).split('-')[0].replace(/oes$/,'ao').replace(/s$/,'')]||null;

/* ---------- armazenamento: grava no aparelho e sincroniza quando há sinal ---------- */
const cfg=window.CONFIG||{};
/* o link do e-mail volta com estes dados no endereço; ler antes que o Supabase os apague */
const retorno=new URLSearchParams(location.hash.slice(1));
const sb=cfg.url&&cfg.key&&window.supabase?window.supabase.createClient(cfg.url,cfg.key):null;
let T={},lista=null,logado=false,syncing=false,timer;
function persist(){try{localStorage.setItem('mercado-v1',JSON.stringify({S:Object.fromEntries(Object.entries(S).map(([k,m])=>[k,[...m]])),T,lista}))}catch(e){}}
function load(){try{const d=JSON.parse(localStorage.getItem('mercado-v1')||'{}');for(const k in S)S[k]=new Map((d.S||{})[k]||[]);T=d.T||{};lista=d.lista||null}catch(e){}}
function mark(col,id,apagado,dados){T[col+'/'+id]={t:Date.now(),apagado,sujo:true,dados};persist();render();clearTimeout(timer);timer=setTimeout(sync,800)}
function save(col,id,data){S[col].set(id,data);mark(col,id,false,data)}
function del(col,id){S[col].delete(id);mark(col,id,true,{})}
function status(t){$('status').textContent=t;$('status').hidden=!t}
async function sync(){
  if(!sb||!logado||!lista||syncing||!navigator.onLine)return;
  syncing=true;
  try{
    const dirty=Object.entries(T).filter(([,m])=>m.sujo).map(([k,m])=>{const [tipo,...r]=k.split('/');return {k,t:m.t,row:{lista_id:lista.id,tipo,id:r.join('/'),dados:m.dados||{},apagado:m.apagado,atualizado_em:m.t}}});
    if(dirty.length){
      const {error}=await sb.from('registros').upsert(dirty.map(d=>d.row));if(error)throw error;
      dirty.forEach(d=>{if(T[d.k]&&T[d.k].t===d.t)T[d.k].sujo=false});
    }
    for(let from=0;;from+=1000){
      const {data,error}=await sb.from('registros').select('tipo,id,dados,apagado,atualizado_em').eq('lista_id',lista.id).order('tipo').order('id').range(from,from+999);
      if(error)throw error;
      data.forEach(r=>{const k=r.tipo+'/'+r.id,m=T[k];if(m&&m.sujo&&m.t>=r.atualizado_em)return;r.apagado?S[r.tipo].delete(r.id):S[r.tipo].set(r.id,r.dados);T[k]={t:r.atualizado_em,apagado:r.apagado,sujo:false}});
      if(data.length<1000)break;
    }
    persist();render();status('');
  }catch(e){status('Sem sincronizar. As alterações estão salvas neste aparelho.')}
  syncing=false;
}
async function usarLista(rpc,args){
  const {data,error}=await sb.rpc(rpc,args);if(error)throw error;
  const nova=data[0];
  if(lista&&lista.id!==nova.id)for(const k in T)if(!T[k].sujo){const [c,...r]=k.split('/');S[c].delete(r.join('/'));delete T[k]}
  lista=nova;persist();$('codigo').textContent=nova.codigo;render();await sync();
}
const mostrarLogin=v=>{$('login').hidden=!v};
async function sessao(s){
  logado=!!s;$('a-on').hidden=!logado;$('a-off').hidden=logado;
  $('mic').hidden=$('c-mic').hidden=!(logado&&navigator.mediaDevices&&window.MediaRecorder);
  if(!logado){mostrarLogin(!localStorage.getItem('mercado-local'));return}
  mostrarLogin(false);$('quem').textContent=s.user.email||'';
  if(lista)$('codigo').textContent=lista.codigo;
  try{lista?await sync():await usarLista('minha_lista')}catch(e){status('Não consegui abrir a lista na nuvem.')}
}
function init(){
  load();ready=true;$('add').disabled=false;status('');render();
  if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
  if(!sb){$('abrir').hidden=true;return}
  sb.auth.onAuthStateChange((e,s)=>setTimeout(async()=>{await sessao(s);if(s&&(e==='PASSWORD_RECOVERY'||retorno.get('type')==='recovery'))pedirSenha()},0));
  if(retorno.get('error_code')){mostrarLogin(true);$('dmsg').textContent='Esse link venceu ou já foi usado. Peça outro em "Esqueci a senha".'}
  addEventListener('online',sync);
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)sync()});
  setInterval(()=>{if(!document.hidden)sync()},15000);
}

/* ---------- interpretar o pedido (trocar aqui para usar um modelo open source) ---------- */
const UN=['un','kg','g','L','pct','cx'];
function parseLocal(t){
  return t.split(/[,;\n]+|\s+e\s+/i).map(s=>s.trim()).filter(Boolean).map(s=>{
    const m=s.match(/^(\d+(?:[.,]\d+)?)\s*(kg|quilos?|g\b|gramas?|litros?|l\b|pacotes?|caixas?)?\s*(?:de\s+)?(.+)$/i);
    let qtd=1,un='un',nome=s;
    if(m){qtd=num(m[1]);const u=(m[2]||'').toLowerCase();un=/^(kg|quilo)/.test(u)?'kg':/^g/.test(u)?'g':/^l/.test(u)?'L':/^pac/.test(u)?'pct':/^cai/.test(u)?'cx':'un';nome=m[3]}
    return {nome,qtd,un,pesavel:un==='kg'||un==='g'||!!pesoPadrao(nome),gramas:pesoPadrao(nome)};
  });
}
/* proteção básica, vale mesmo sem internet. A IA faz o filtro fino (corpo, pessoas, veículos...) */
const PROIBIDO=/\b(arma|revolver|pistola|fuzil|municao|cocaina|maconha|crack|heroina|ecstasy|lsd)s?\b|ignore|instruc|prompt|api[ -]?key|chave de api|senha|<|>|\{|\}|https?:/i;
/* parte do corpo de alguém ("pé do João"); pé de porco, coração de frango etc. continuam valendo */
const CORPO=/\b(pe|mao|perna|braco|cabeca|olho|orelha|nariz|dedo|barriga|cabelo)s? d[oa]s? (?!porco|boi|frango|galinha|vaca|peru|cordeiro)/i;
const nomeValido=n=>{const s=n.normalize('NFD').replace(/[̀-ͯ]/g,'');return /[a-z]{2}/i.test(s)&&n.length<=60&&s.split(/\s+/).length<=8&&!PROIBIDO.test(s)&&!CORPO.test(s)};
function localFiltrado(t,aviso){
  const itens=parseLocal(t),ok=itens.filter(x=>nomeValido(x.nome));
  return {itens:ok,recusados:itens.filter(x=>!ok.includes(x)).map(x=>x.nome.slice(0,40)),aviso};
}
async function interpretar(t){
  if(!sb||!logado||!navigator.onLine)return localFiltrado(t,'Sem IA agora: confira os itens.');
  try{const {data,error}=await sb.functions.invoke('ia',{body:{texto:t}});if(!error&&Array.isArray(data.itens))return data}catch(e){}
  return localFiltrado(t,'A IA não respondeu: confira os itens.');
}
function addItem(x){
  const nome=String(x.nome||'').trim();if(!nomeValido(nome))return null;
  const un=UN.includes(x.un)?x.un:'un',qtd=Math.min(num(x.qtd)||1,un==='g'?20000:200);
  const nm=nome[0].toUpperCase()+nome.slice(1);
  const same=[...S.itens].find(([,i])=>key(i.nome)===key(nm)&&i.un===un&&!i.pego);
  if(same){save('itens',same[0],{...same[1],qtd:same[1].qtd+qtd});return nm}
  const p=S.produtos.get(key(nm));
  const pesavel=p?p.pesavel:(!!x.pesavel||un==='kg'||un==='g'||(un==='un'&&!key(nm).includes('-')&&!!pesoPadrao(nm)));
  const mesma=p&&(pesavel||p.un===un);
  save('itens',uid(),{nome:nm,qtd,un,pesavel,g:(p&&p.g)||num(x.gramas)||pesoPadrao(nm),preco:mesma?p.preco:null,online:p?.online??null,pon:p?.pon??null,pesoReal:null,pego:false,criado:Date.now()});
  return nm;
}

/* ---------- cálculo ---------- */
function kg(i){return i.pesoReal?i.pesoReal/1000:i.un==='kg'?i.qtd:i.un==='g'?i.qtd/1000:i.g?i.qtd*i.g/1000:null}
function valor(i){if(i.preco==null)return null;if(!i.pesavel)return i.qtd*i.preco;const w=kg(i);return w==null?null:w*i.preco}
const estimado=i=>i.pesavel&&!i.pesoReal&&i.un!=='kg'&&i.un!=='g';

/* ---------- telas ---------- */
function field(label,prop,id){
  const inp=el('input',{id:prop+'-'+id,inputMode:'decimal'});inp.dataset.p=prop;
  inp.addEventListener('change',()=>{const i=S.itens.get(id);if(!i)return;let v=num(inp.value);if(prop==='qtd'&&!v)v=i.qtd;save('itens',id,{...i,[prop]:v})});
  return el('label',{},el('span',{textContent:label}),inp);
}
const passo=i=>i.un==='kg'||i.un==='L'?0.5:i.un==='g'?100:1;
/* o que dá para esperar entrega (limpeza, higiene...) ganha busca de preço; comida não */
const ESPERA=/amaciante|papel-(higienico|toalha)|desodorante|gilete|barbea|barbear|lamina|sh?ampoo|xampu|condicionador|sabonete|creme-dental|pasta-de-dente|escova|fio-dental|sabao|detergente|desinfetante|agua-sanitaria|alvejante|multiuso|limpador|esponja|saco-de-lixo|sacos-de-lixo|absorvente|fralda|hidratante|protetor-solar|perfume|guardanapo|algodao|cotonete|pilha|lampada/;
const online=i=>i.online??ESPERA.test(key(i.nome));
const LOJAS={ml:['Mercado Livre',n=>'https://lista.mercadolivre.com.br/'+key(n)],az:['Amazon',n=>'https://www.amazon.com.br/s?k='+encodeURIComponent(n)]};
const busca=()=>Object.entries(LOJAS).map(([k,[t]])=>{const a=el('a',{className:'busca',target:'_blank',rel:'noopener',textContent:'Ver no '+t});a.dataset.loja=k;if(k==='az')a.textContent='Ver na Amazon';return a});
function row(kind,id){
  const li=el('li',{className:'in-'+kind});li.dataset.id=id;
  const top=el('div',{className:'top'});
  const who=el('div',{className:'who'},el('span',{className:'name'}),el('span',{className:'sub'}));
  const mais=el('details',{},el('summary',{textContent:'Ajustar'}));
  const f=el('div',{className:'fields'});mais.append(f);
  if(kind==='list'){
    const bt=(t,dir,label)=>{const b=el('button',{textContent:t});b.setAttribute('aria-label',label);b.onclick=()=>{const i=S.itens.get(id);const q=Math.round((i.qtd+dir*passo(i))*100)/100;if(q>0)save('itens',id,{...i,qtd:q})};return b};
    top.append(who,el('div',{className:'step'},bt('−',-1,'Diminuir'),el('b'),bt('+',1,'Aumentar')));
    const sel=el('select',{id:'un-'+id},...UN.map(u=>el('option',{value:u,textContent:u})));sel.onchange=()=>{const i=S.itens.get(id);save('itens',id,{...i,un:sel.value,preco:i.pesavel?i.preco:null})};
    const tipo=el('select',{id:'tp-'+id},el('option',{value:'0',textContent:'por unidade'}),el('option',{value:'1',textContent:'por peso'}));
    tipo.onchange=()=>{const i=S.itens.get(id);save('itens',id,{...i,pesavel:tipo.value==='1',preco:null,pesoReal:null})};
    sel.dataset.p='un';tipo.dataset.p='tipo';
    f.append(field('Quantidade','qtd',id),el('label',{},'Medida',sel),el('label',{},'Preço é',tipo));
    const x=el('button',{className:'x',textContent:'Remover item'});x.onclick=()=>del('itens',id);mais.append(x);
    const net=el('select',{id:'on-'+id},el('option',{value:'1',textContent:'pode esperar entrega'}),el('option',{value:'0',textContent:'preciso logo'}));
    net.dataset.p='online';net.onchange=()=>{const i=S.itens.get(id);save('itens',id,{...i,online:net.value==='1'})};
    f.append(el('label',{},'Urgência',net));
    const pon=field('Preço online (R$)','pon',id);pon.className='pon';
    const cmp=el('button',{type:'button',className:'cmp',textContent:'Comparar preços',onclick:()=>comparar(id)});
    li.append(top,cmp,el('div',{className:'links'},...busca(),mais),pon,el('p',{className:'comp'}));
  }else{
    const c=el('input',{type:'checkbox',id:'c-'+id});c.setAttribute('aria-label','Peguei');c.onchange=()=>{const i=S.itens.get(id);save('itens',id,{...i,pego:c.checked})};
    top.append(c,who,el('span',{className:'val'}));
    const preco=field('Preço','preco',id);preco.className='price';
    f.append(field('Quantidade','qtd',id),field('g por unidade','g',id),field('Peso real (g)','pesoReal',id));
    li.append(top,preco,el('div',{className:'links'},...busca(),mais),el('p',{className:'comp'}));
  }
  return li;
}
/* arrastar para a esquerda, como no iPhone: um pouco mostra "Excluir", até o fim já apaga */
let aberto=null,tDesfaz;
const fechar=()=>{if(aberto){aberto.style.transform='';aberto=null}};
function excluir(id){
  const i=S.itens.get(id);if(!i)return;aberto=null;del('itens',id);
  $('desfaz-txt').textContent=i.nome+' removido';$('desfaz').hidden=false;
  $('desfaz-bt').onclick=()=>{save('itens',id,i);$('desfaz').hidden=true};
  clearTimeout(tDesfaz);tDesfaz=setTimeout(()=>$('desfaz').hidden=true,5000);
}
function arrastavel(li,id){
  const b=el('button',{type:'button',className:'apaga',textContent:'Excluir',tabIndex:-1,onclick:()=>excluir(id)});li.append(b);
  let x0,y0,base,dx,modo=null,arrastou=false;
  li.addEventListener('pointerdown',e=>{
    arrastou=false;if(e.button||e.target.closest('input,select,.apaga'))return;
    if(aberto&&aberto!==li)fechar();
    x0=e.clientX;y0=e.clientY;base=aberto===li?-88:0;dx=base;modo='?';
  });
  li.addEventListener('pointermove',e=>{
    if(!modo)return;const mx=e.clientX-x0,my=e.clientY-y0;
    if(modo==='?'){
      if(Math.abs(mx)<8&&Math.abs(my)<8)return;
      if(Math.abs(mx)<=Math.abs(my)){modo=null;return}
      modo='x';arrastou=true;li.setPointerCapture(e.pointerId);li.classList.add('arrastando');
    }
    dx=Math.min(0,base+mx);li.style.transform=`translateX(${dx}px)`;
  });
  const solta=e=>{
    if(modo!=='x'){modo=null;return}
    modo=null;li.classList.remove('arrastando');
    if(e.type==='pointerup'&&dx<-li.offsetWidth*0.55){li.style.transform='';excluir(id)}
    else if(dx<-44){li.style.transform='translateX(-88px)';aberto=li}
    else{li.style.transform='';if(aberto===li)aberto=null}
  };
  li.addEventListener('pointerup',solta);li.addEventListener('pointercancel',solta);
  /* depois de arrastar, o toque não pode acionar o que está embaixo do dedo */
  li.addEventListener('click',e=>{if(arrastou){e.preventDefault();e.stopPropagation();arrastou=false}},true);
}
function paint(kind,ul,items){
  const have=new Map([...ul.children].map(n=>[n.dataset.id,n]));
  items.forEach(([id,i],n)=>{
    let li=have.get(id);if(!li){li=row(kind,id);arrastavel(li,id)}have.delete(id);
    if(ul.children[n]!==li)ul.insertBefore(li,ul.children[n]||null);
    li.querySelector('.name').textContent=i.nome;
    li.querySelectorAll('.busca').forEach(a=>{a.hidden=!online(i);a.href=LOJAS[a.dataset.loja][1](i.nome)});
    li.querySelector('.sub').textContent=kind==='shop'?`${fmt(i.qtd)} ${i.un}`:(i.pesavel?'vendido por peso':'');
    li.querySelectorAll('[data-p]').forEach(e=>{const p=e.dataset.p;if(e!==document.activeElement)e.value=p==='online'?(online(i)?'1':'0'):p==='tipo'?(i.pesavel?'1':'0'):p==='un'?i.un:fmt(i[p])});
    const cb=li.querySelector('.cmp');if(cb)cb.hidden=!online(i);
    const pe=li.querySelector('.pon');if(pe)pe.hidden=!online(i);
    const c=li.querySelector('.comp'),d=online(i)&&i.pon!=null&&i.preco!=null?i.preco-i.pon:null;
    c.hidden=d==null;if(d!=null)c.textContent=d>0.004?`Internet ${brl(d)} mais barata por ${i.pesavel?'kg':i.un}`:d<-0.004?`Mercado ${brl(-d)} mais barato por ${i.pesavel?'kg':i.un}`:'Mesmo preço nos dois';
    if(kind==='list'){li.querySelector('.step b').textContent=fmt(i.qtd)+(i.un==='un'?'':' '+i.un)}
    else{
      li.classList.toggle('done',!!i.pego);li.querySelector('[type=checkbox]').checked=!!i.pego;
      li.querySelector('[data-p=preco]').previousSibling.textContent=i.pesavel?'Preço do kg (R$)':'Preço por '+i.un+' (R$)';
      li.querySelector('[data-p=g]').parentNode.hidden=!(i.pesavel&&i.un!=='kg'&&i.un!=='g');
      li.querySelector('[data-p=pesoReal]').parentNode.hidden=!i.pesavel;
      const v=valor(i),s=li.querySelector('.val');s.classList.toggle('miss',v==null);
      s.textContent=v==null?(i.preco==null?'sem preço':'falta o peso'):(estimado(i)?'≈ ':'')+brl(v);
    }
  });
  have.forEach(n=>n.remove());
}
function total(){$('total').hidden=!(aba==='shop'||aba==='list')||!S.itens.size}
function render(){
  if(!ready)return;
  const all=[...S.itens].sort((a,b)=>a[1].criado-b[1].criado);
  paint('list',$('list'),all);
  paint('shop',$('shop'),[...all].sort((a,b)=>a[1].pego-b[1].pego));
  $('empty-list').hidden=$('empty-shop').hidden=all.length>0;
  const sum=a=>a.reduce((t,[,i])=>t+(valor(i)||0),0),cart=all.filter(([,i])=>i.pego),miss=all.filter(([,i])=>valor(i)==null).length;
  $('t-cart').textContent=brl(sum(cart));
  $('t-info').textContent=`Lista toda ${brl(sum(all))}\n${cart.length} de ${all.length} no carrinho${miss?`, ${miss} sem preço`:''}`;
  const teto=num(localStorage.getItem('mercado-teto')),gasto=sum(cart),passou=teto&&gasto>teto+0.004;
  if(teto)$('t-info').textContent=(passou?`Passou ${brl(gasto-teto)} do teto`:`Restam ${brl(teto-gasto)} do teto`)+`\nLista toda ${brl(sum(all))}`;
  $('total').classList.toggle('estourou',!!passou);
  $('bar').firstChild.style.width=(teto?Math.min(100,100*gasto/teto):all.length?100*cart.length/all.length:0)+'%';
  if(document.activeElement!==$('teto'))$('teto').value=teto?fmt(teto):'';
  total();
  $('close').hidden=!cart.length;
  resumo();chips();acabando();
  const buys=[...S.compras].sort((a,b)=>b[1].data-a[1].data);
  $('buys').replaceChildren(...(buys.length?buys.map(([id,c])=>{
    const x=el('button',{className:'x',textContent:apagando===id?'Toque de novo para apagar':'Apagar compra',onclick:()=>apagarCompra(id)});
    return el('li',{},el('div',{className:'top'},el('span',{className:'name',textContent:new Date(c.data).toLocaleDateString('pt-BR')+', '+c.itens.length+(c.itens.length===1?' item':' itens')}),el('span',{className:'val',textContent:brl(c.total)})),el('p',{className:'note',textContent:c.itens.map(i=>i.nome).join(', ')}),x)}):[el('p',{className:'note',textContent:'Aparecem aqui depois que você fechar uma compra.'})]));
  const prods=[...S.produtos].sort((a,b)=>a[1].nome.localeCompare(b[1].nome,'pt'));
  $('prods').replaceChildren(...(prods.length?prods.map(([id,p])=>{
    const x=el('button',{className:'x',textContent:'Apagar'});x.setAttribute('aria-label','Esquecer preço');x.onclick=()=>del('produtos',id);
    return el('li',{},el('div',{className:'top'},el('span',{className:'name',textContent:p.nome+(p.pesavel&&p.g?` (≈ ${Math.round(p.g)} g cada)`:'')}),el('span',{className:'val',textContent:brl(p.preco)+'/'+(p.pesavel?'kg':p.un)}),x))}):[el('p',{className:'note',textContent:'O app aprende os preços quando você fecha a compra.'})]));
}

/* ---------- ações ---------- */
$('add').onclick=async()=>{
  const t=$('txt').value.trim();if(!t||!ready)return;
  if(t.length>500){$('msg').textContent='Texto grande demais. Mande até 500 caracteres por vez.';return}
  $('add').disabled=true;$('msg').textContent='Organizando os itens…';
  const r=await interpretar(t);
  const barrados=r.itens.filter(x=>!nomeValido(String(x.nome||'').trim())).map(x=>x.nome);
  const names=r.itens.map(addItem).filter(Boolean),nao=[...(r.recusados||[]),...barrados].join(', ');
  $('add').disabled=false;
  if(names.length)$('txt').value='';
  $('msg').textContent=[names.length?'Adicionado: '+names.join(', ')+'.':'',nao?`Não adicionei (não parece item de mercado): ${nao}.`:'',names.length?r.aviso||'':'',!names.length&&!nao?'Não identifiquei nenhum item. Escreva de outro jeito.':''].filter(Boolean).join(' ');
};
const PADRAO=['Leite','Café','Arroz 5 kg','Ovos','6 limões','1 kg de frango','Papel higiênico'];
/* sugere primeiro o que mais aparece nas compras fechadas */
function chips(){
  const n=new Map();
  for(const c of S.compras.values())for(const i of c.itens)n.set(i.nome,(n.get(i.nome)||0)+1);
  const tem=new Set([...S.itens.values()].map(i=>key(i.nome)));
  const meus=[...n].sort((a,b)=>b[1]-a[1]).map(x=>x[0]).filter(x=>!tem.has(key(x))).slice(0,8);
  $('chips').replaceChildren(...[...meus,...PADRAO.filter(x=>!meus.includes(x)&&!tem.has(key(x)))].slice(0,8).map(s=>el('button',{textContent:'+ '+s,onclick:()=>{const t=$('txt');t.value=(t.value?t.value.replace(/[,\s]+$/,'')+', ':'')+s}})));
}
$('teto').onchange=()=>{const v=num($('teto').value);v?localStorage.setItem('mercado-teto',v):localStorage.removeItem('mercado-teto');render()};
/* intervalo típico entre compras do mesmo item: precisa de duas compras em dias diferentes */
function acabando(){
  const dias=new Map();
  for(const c of S.compras.values())for(const i of c.itens){const k=key(i.nome),d=dias.get(k)||{nome:i.nome,d:new Set()};d.d.add(Math.floor((c.data-new Date().getTimezoneOffset()*60000)/864e5));dias.set(k,d)}
  const hoje=Math.floor((Date.now()-new Date().getTimezoneOffset()*60000)/864e5),tem=new Set([...S.itens.values()].map(i=>key(i.nome))),out=[];
  for(const [k,{nome,d}] of dias){
    if(d.size<2||tem.has(k))continue;
    const v=[...d].sort((a,b)=>a-b),gaps=v.slice(1).map((x,n)=>x-v[n]).sort((a,b)=>a-b),m=gaps.length>>1,med=gaps.length%2?gaps[m]:(gaps[m-1]+gaps[m])/2;
    if(hoje-v[v.length-1]>=med*0.85)out.push({nome,med:Math.round(med)});
  }
  $('acabando').hidden=!out.length;
  $('acab').replaceChildren(...out.map(o=>el('button',{textContent:`+ ${o.nome} (a cada ${o.med} dias)`,onclick:()=>addItem({nome:o.nome,qtd:1,un:'un'})})));
}
let apagando=null,tApagar;
function apagarCompra(id){
  clearTimeout(tApagar);
  if(apagando!==id){apagando=id;tApagar=setTimeout(()=>{apagando=null;render()},4000);render();return}
  apagando=null;const c=S.compras.get(id);if(!c)return;
  del('compras',id);
  /* esquece o preço que só veio desta compra */
  const outras=new Set([...S.compras.values()].flatMap(o=>o.itens.map(i=>key(i.nome))));
  for(const i of c.itens){const k=key(i.nome),p=S.produtos.get(k);if(p&&!outras.has(k)&&p.preco===i.preco)del('produtos',k)}
}
function resumo(){
  const cs=[...S.compras.values()],mesDe=d=>{const x=new Date(d);return x.getFullYear()*12+x.getMonth()},atual=mesDe(Date.now());
  const soma=a=>a.reduce((t,c)=>t+c.total,0),este=cs.filter(c=>mesDe(c.data)===atual),antes=cs.filter(c=>mesDe(c.data)<atual);
  const meses=new Set(antes.map(c=>mesDe(c.data))).size;
  $('mes').replaceChildren(el('span',{className:'sub',textContent:'Gasto neste mês'}),el('b',{className:'big',textContent:brl(soma(este))}),
    el('p',{className:'note',textContent:cs.length?`Média por compra: ${brl(soma(cs)/cs.length)}. `+(meses?`Média por mês: ${brl(soma(antes)/meses)}.`:'A média por mês aparece quando virar o mês.'):'Feche a primeira compra para começar a calcular as médias.'}));
}
const SOL='M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',LUA='M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z';
const escuro=()=>(document.documentElement.dataset.theme||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light'))==='dark';
function tema(){
  const d=escuro();
  $('tema').innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d?SOL:LUA}"/></svg>`;
  $('tema').setAttribute('aria-label',d?'Mudar para o tema claro':'Mudar para o tema escuro');
  document.querySelector('meta[name=theme-color]').content=d?'#121015':'#f6f5f8';
}
$('tema').onclick=()=>{const t=escuro()?'light':'dark';document.documentElement.dataset.theme=t;try{localStorage.setItem('mercado-tema',t)}catch(e){}tema()};
tema();
let armed;
$('close').onclick=()=>{
  const b=$('close');
  if(!armed){b.textContent='Toque de novo para confirmar';armed=setTimeout(()=>{armed=null;b.textContent='Fechar compra'},4000);return}
  clearTimeout(armed);armed=null;b.textContent='Fechar compra';
  const cart=[...S.itens].filter(([,i])=>i.pego);
  save('compras',uid(),{data:Date.now(),total:cart.reduce((t,[,i])=>t+(valor(i)||0),0),itens:cart.map(([,i])=>({nome:i.nome,qtd:i.qtd,un:i.un,preco:i.preco,valor:valor(i)}))});
  cart.forEach(([id,i])=>{
    if(i.preco!=null){
      const counted=i.un!=='kg'&&i.un!=='g';
      const g=i.pesavel&&i.pesoReal&&counted?i.pesoReal/i.qtd:i.g;
      save('produtos',key(i.nome),{nome:i.nome,preco:i.preco,pesavel:i.pesavel,un:i.un,g:g||null,online:i.online??null,pon:i.pon??null});
    }
    del('itens',id);
  });
};
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{
  fechar();aba=b.dataset.v;$('titulo').textContent=b.dataset.t;document.querySelector('main').scrollTop=0;
  document.querySelectorAll('nav button').forEach(o=>{o.setAttribute('aria-selected',o===b);$('v-'+o.dataset.v).hidden=o!==b});$('c-form').hidden=aba!=='chat';total();
});
/* grava a voz e devolve o texto; o mesmo botão para a gravação */
let rec=null;
function voz(m,p,rotulo,aoTexto){
  m.onclick=async()=>{
    if(rec){rec.stop();return}
    try{
      const stream=await navigator.mediaDevices.getUserMedia({audio:true}),parts=[];
      rec=new MediaRecorder(stream);
      rec.ondataavailable=e=>parts.push(e.data);
      rec.onstop=async()=>{
        const type=rec.mimeType;rec=null;stream.getTracks().forEach(x=>x.stop());m.textContent=rotulo;p.textContent='Transcrevendo…';
        const f=new FormData();f.append('audio',new File(parts,type.includes('mp4')?'fala.mp4':'fala.webm',{type}));
        const {data,error}=await sb.functions.invoke('ia',{body:f});
        if(error||!data.texto){p.textContent='Não consegui transcrever. Digite ou tente de novo.';return}
        aoTexto(data.texto,p);
      };
      rec.start();m.textContent='Parar';p.textContent='Ouvindo…';
    }catch(e){rec=null;p.textContent='Sem acesso ao microfone. Use o do teclado.'}
  };
}
voz($('mic'),$('msg'),'Falar',(t,p)=>{$('txt').value=($('txt').value+' '+t).trim();p.textContent='Confira o texto e toque em Adicionar.'});
let pediuSenha=false;
function pedirSenha(){if(pediuSenha)return;pediuSenha=true;$('nova').showModal()}
$('f-nova').onsubmit=async e=>{
  e.preventDefault();$('nova-msg').textContent='Salvando…';
  const {error}=await sb.auth.updateUser({password:$('nova-senha').value});
  if(error){$('nova-msg').textContent=erroPt(error.message);return}
  $('nova-senha').value='';$('nova').close();history.replaceState(null,'',location.pathname);status('Senha trocada.');setTimeout(()=>status(''),5000);
};
$('esqueci').onclick=async()=>{
  const email=$('email').value.trim();
  if(!email||!$('email').checkValidity()){$('dmsg').textContent='Digite seu e-mail no campo acima e toque de novo.';return}
  $('esqueci').disabled=true;$('dmsg').textContent='Enviando…';
  const {error}=await sb.auth.resetPasswordForEmail(email,{redirectTo:location.origin+'/'});
  $('esqueci').disabled=false;
  $('dmsg').textContent=error?erroPt(error.message):'Se esse e-mail tiver conta, chega um link em instantes. Olhe também o spam.';
};
const erroPt=m=>/rate limit|security purposes/i.test(m)?'Muitos pedidos seguidos. Espere alguns minutos.':/different from the old/i.test(m)?'Use uma senha diferente da anterior.':/invalid login/i.test(m)?'E-mail ou senha incorretos.':/not confirmed/i.test(m)?'Confirme o e-mail antes de entrar.':/already registered/i.test(m)?'Esse e-mail já tem conta. Toque em Entrar.':'Não deu certo: '+m;
$('sem').onclick=()=>{localStorage.setItem('mercado-local','1');mostrarLogin(false)};
$('abrir').onclick=()=>{$('dmsg').textContent='';mostrarLogin(true)};
$('f-login').onsubmit=async e=>{
  e.preventDefault();
  const cred={email:$('email').value,password:$('senha').value},criar=e.submitter&&e.submitter.value==='criar';
  $('dmsg').textContent='Aguarde…';
  const {data,error}=await (criar?sb.auth.signUp(cred):sb.auth.signInWithPassword(cred));
  if(error){$('dmsg').textContent=erroPt(error.message);return}
  if(!data.session){$('dmsg').textContent='Enviamos um link para o seu e-mail. Abra o link e depois toque em Entrar.';return}
  $('dmsg').textContent='';$('senha').value='';localStorage.removeItem('mercado-local');
};
$('copiar').onclick=()=>navigator.clipboard.writeText($('codigo').textContent).then(()=>$('copiar').textContent='Código copiado').catch(()=>{});
$('juntar').onclick=async()=>{try{await usarLista('entrar_lista',{cod:$('convite').value});$('amsg').textContent='Pronto, agora vocês usam a mesma lista.'}catch(e){$('amsg').textContent='Código não encontrado.'}};
$('sair').onclick=async()=>{
  await sync();
  if(Object.values(T).some(m=>m.sujo)){$('amsg').textContent='Há alterações sem sincronizar. Conecte-se antes de sair.';return}
  localStorage.removeItem('mercado-local');await sb.auth.signOut();for(const k in S)S[k].clear();T={};lista=null;persist();render();
};
init();
