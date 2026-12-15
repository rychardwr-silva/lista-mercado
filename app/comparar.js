/* anúncios do Google Shopping (via SerpApi). Cada busca gasta 2 da franquia, por isso fica guardada por 12 h */
const LOJA_OK=/^\s*(mercado ?livre|amazon)/i;
let ofItem=null,ofTodas=[],ofOrdem='preco';
/* preço por rolo, unidade, litro ou quilo, quando o título informa */
function medida(t,preco){
  const s=String(t).toLowerCase().replace(/,/g,'.');let m;
  if(m=s.match(/(\d+)\s*(rolos?|unidades?|unid\b|und\b|un\b)/))return +m[1]>1?{v:preco/+m[1],u:m[2].startsWith('rolo')?'rolo':'unidade'}:null;
  const pk=+(s.match(/(?:kit|pack|c\/|com)\s*(\d+)\b(?!\s*(?:ml|l\b|g\b|kg|m\b|metros))/)?.[1]||1);
  if(m=s.match(/(\d+(?:\.\d+)?)\s*(ml|litros?|l\b|kg|g\b)/)){
    const q=+m[1]*pk/(m[2]==='ml'||m[2]==='g'?1000:1);
    return q>0?{v:preco/q,u:/kg|^g/.test(m[2])?'kg':'litro'}:null;
  }
  return null;
}
async function chamar(body){
  const {data,error}=await sb.functions.invoke('ia',{body});
  if(!error&&data)return data;
  let m='Não consegui buscar agora.';try{m=(await error.context.json()).erro||m}catch(e){}
  throw new Error(m);
}
function mostrar(){
  const lista=ofTodas.filter(o=>LOJA_OK.test(o.loja)&&!(o.nota>0&&o.nota<4));
  const com=o=>o.m?o.m.v:Infinity;
  lista.sort(ofOrdem==='preco'?(a,b)=>a.preco-b.preco:(a,b)=>com(a)-com(b)||a.preco-b.preco);
  $('of-msg').textContent=lista.length?'Só Mercado Livre e Amazon, sem produtos com nota abaixo de 4. Confira o vendedor e o frete.':'Nada no Mercado Livre nem na Amazon. Tente um nome mais específico, com marca ou tamanho.';
  $('of-lista').replaceChildren(...lista.map(o=>cartao(o,!!S.itens.get(ofItem))));
}
function cartao(o,usar){
    const acoes=el('div',{className:'of-acoes'});
    const abrir=(href,t)=>el('a',{href,target:'_blank',rel:'noopener',textContent:t});
    if(/^https:/.test(o.link||''))acoes.append(abrir(o.link,o.direto?'Abrir na Amazon':'Ver oferta'));
    if(o.token){
      const b=el('button',{type:'button',textContent:'Ir direto na loja'});
      b.onclick=async()=>{
        b.disabled=true;b.textContent='Buscando o link…';
        try{
          const {lojas}=await chamar({oferta:o.token}),nome=/amazon/i.test(o.loja)?/amazon/i:/mercado ?livre/i;
          const l=lojas.find(x=>nome.test(x.loja||''));
          if(l&&/^https?:/.test(l.link))b.replaceWith(abrir(l.link,'Abrir anúncio: '+l.loja));else b.textContent='Link direto não encontrado';
        }catch(e){b.textContent=e.message}
      };
      acoes.append(b);
    }
    if(usar)acoes.append(el('button',{type:'button',textContent:'Usar este preço',onclick:()=>{const i=S.itens.get(ofItem);if(i)save('itens',ofItem,{...i,pon:o.preco});$('ofertas').close()}}));
    const info=el('div',{className:'who'},el('span',{className:'val',textContent:brl(o.preco)}),el('span',{className:'sub',textContent:[o.loja,o.m?`${brl(o.m.v)} por ${o.m.u}`:'',o.nota?`nota ${fmt(o.nota)}${o.avaliacoes?` (${o.avaliacoes} avaliações)`:''}`:'sem avaliação',o.frete||''].filter(Boolean).join(', ')}),el('span',{className:'sub',textContent:o.titulo}),acoes);
    return el('li',{},el('div',{className:'of'},el('img',{src:o.foto||'',alt:'',loading:'lazy'}),info));
}
async function procurar(nome){
  const k='ofertas3:'+key(nome);
  let c=null;try{c=JSON.parse(localStorage.getItem(k))}catch(e){}
  if(!c||Date.now()-c.t>432e5){const {ofertas}=await chamar({busca:nome});c={t:Date.now(),ofertas};try{localStorage.setItem(k,JSON.stringify(c))}catch(e){}}
  return c.ofertas.filter(o=>o.preco>0).map(o=>({...o,m:medida(o.titulo,o.preco)}));
}
async function comparar(id){
  const i=S.itens.get(id);if(!i)return;
  ofItem=id;ofTodas=[];$('of-titulo').textContent=i.nome;$('of-lista').replaceChildren();$('ofertas').showModal();
  if(!sb||!logado||!navigator.onLine){$('of-msg').textContent='Entre na sua conta e conecte à internet para comparar.';return}
  $('of-msg').textContent='Procurando anúncios…';
  try{
    const achadas=await procurar(i.nome);
    if(ofItem!==id)return;
    ofTodas=achadas;mostrar();
  }catch(e){$('of-msg').textContent=e.message}
}
$('of-fechar').onclick=()=>$('ofertas').close();
document.querySelectorAll('.of-ordem button').forEach(b=>b.onclick=()=>{ofOrdem=b.dataset.o;document.querySelectorAll('.of-ordem button').forEach(o=>o.setAttribute('aria-pressed',o===b));mostrar()});
