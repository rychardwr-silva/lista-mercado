/* lê a notinha: primeiro o QR code (dados oficiais), se não der, a foto */
let nota=[];
const carregarImg=f=>new Promise((ok,no)=>{const i=new Image();i.onload=()=>{URL.revokeObjectURL(i.src);ok(i)};i.onerror=no;i.src=URL.createObjectURL(f)});
function tela(img,maxL,maxA){
  const k=Math.min(1,maxL/img.width,maxA/img.height),c=el('canvas',{width:Math.round(img.width*k),height:Math.round(img.height*k)});
  c.getContext('2d').drawImage(img,0,0,c.width,c.height);return c;
}
const script=src=>new Promise((ok,no)=>document.head.append(el('script',{src,onload:ok,onerror:no})));
async function lerQR(img){
  try{
    if(!window.jsQR)await script('https://cdn.jsdelivr.net/npm/jsqr@1.4.0/dist/jsQR.js');
    const c=tela(img,1600,1600),d=c.getContext('2d').getImageData(0,0,c.width,c.height);
    const r=window.jsQR(d.data,d.width,d.height);
    return r&&/^https?:\/\/[^/]*fazenda\.[a-z]{2}\.gov\.br\//i.test(r.data)?r.data:null;
  }catch(e){return null}
}
async function pedirNota(body){
  const {data,error}=await sb.functions.invoke('ia',{body});
  if(!error&&data&&Array.isArray(data.itens)&&data.itens.length)return data.itens;
  let m='Não achei itens na imagem.';
  try{if(error)m=(await error.context.json()).erro||m}catch(e){}
  throw new Error(m);
}
function revisar(itens){
  nota=itens.map(x=>({nome:String(x.nome||'').trim(),qtd:num(x.qtd)||1,un:UN.includes(x.un)?x.un:'un',preco:num(x.preco)})).filter(x=>nomeValido(x.nome)&&x.preco!=null&&x.preco<100000);
  $('nota-itens').replaceChildren(...nota.map(x=>{
    const p=el('input',{value:fmt(x.preco),inputMode:'decimal'});p.setAttribute('aria-label','Preço de '+x.nome);p.onchange=()=>{const v=num(p.value);v==null?p.value=fmt(x.preco):x.preco=v};
    return el('li',{},el('div',{className:'top'},el('div',{className:'who'},el('span',{className:'name',textContent:x.nome}),el('span',{className:'sub',textContent:`${fmt(x.qtd)} ${x.un}`})),p));
  }));
  const hoje=new Date().toDateString();
  $('nota-compra').checked=![...S.compras.values()].some(c=>new Date(c.data).toDateString()===hoje);
  $('nota-rev').hidden=!nota.length;
  $('nota-msg').textContent=nota.length?`${nota.length} itens lidos. Confira os preços antes de salvar.`:'Não consegui ler os preços. Tente uma foto mais nítida.';
}
$('nota-bt').onclick=()=>{
  if(!sb||!logado){$('nota-msg').textContent='Entre na sua conta para ler a notinha.';return}
  if(!navigator.onLine){$('nota-msg').textContent='Sem internet. Tente quando voltar o sinal.';return}
  $('nota-arq').click();
};
$('nota-arq').onchange=async()=>{
  const f=$('nota-arq').files[0];$('nota-arq').value='';if(!f)return;
  $('nota-bt').disabled=true;$('nota-rev').hidden=true;$('nota-msg').textContent='Lendo a notinha…';
  try{
    const img=await carregarImg(f),url=await lerQR(img);
    const conhecidos=[...new Set([...S.itens.values(),...S.produtos.values()].map(x=>x.nome))];
    let itens=null;
    if(url)try{itens=await pedirNota({url,conhecidos})}catch(e){$('nota-msg').textContent='O QR não abriu. Lendo a foto…'}
    if(!itens)try{itens=await pedirNota({imagem:tela(img,1100,2600).toDataURL('image/jpeg',0.8),conhecidos})}catch(e){
      throw new Error(url?'O QR não abriu. Fotografe a parte com os itens.':e.message)}
    revisar(itens);
  }catch(e){$('nota-msg').textContent=e.message||'Não consegui ler. Tente outra foto.'}
  $('nota-bt').disabled=false;
};
$('nota-salvar').onclick=()=>{
  const valorDe=x=>Math.round((x.un==='g'?x.qtd/1000:x.qtd)*x.preco*100)/100;
  if($('nota-compra').checked)save('compras',uid(),{data:Date.now(),total:nota.reduce((t,x)=>t+valorDe(x),0),itens:nota.map(x=>({...x,valor:valorDe(x)}))});
  nota.forEach(x=>{
    const k=key(x.nome),p=S.produtos.get(k),pesavel=x.un==='kg'||x.un==='g'||!!p?.pesavel;
    save('produtos',k,{...p,nome:x.nome,preco:x.preco,pesavel,un:x.un,g:p?.g||pesoPadrao(x.nome)});
  });
  nota=[];$('nota-rev').hidden=true;$('nota-msg').textContent='Preços salvos.';
};
