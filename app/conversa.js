/* A IA só entende o pedido. Preços vêm da busca e a conta é feita aqui, para o modelo não inventar número. */
const conversa=[];
const semAcento=s=>String(s).normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase();
/* a busca das lojas traz coisa parecida: o título precisa ter as palavras do produto */
function doProduto(o,produto){
  const t=semAcento(o.titulo),p=semAcento(produto).split(/[^a-z0-9]+/).filter(w=>w.length>2);
  return p.every(w=>t.includes(w.replace(/s$/,'')));
}
function analisar(achadas,produto,tamanho,preco){
  const boas=achadas.filter(o=>LOJA_OK.test(o.loja)&&!(o.nota>0&&o.nota<4)&&doProduto(o,produto)).sort((a,b)=>a.preco-b.preco);
  const loja=o=>/amazon/i.test(o.loja)?'na Amazon':'no Mercado Livre';
  if(!boas.length)return {texto:`Não achei "${produto}" no Mercado Livre nem na Amazon. Tente dizer a marca ou o tipo.`,ofertas:[],boas};
  /* "2 L" vira 2 litros; o preço 1 é só para descobrir a quantidade */
  const um=tamanho?medida(tamanho,1):null,qtd=um?1/um.v:null;
  const porMedida=um?boas.filter(o=>o.m&&o.m.u===um.u):[];
  const parecidas=porMedida.filter(o=>{const q=o.preco/o.m.v;return q>=qtd*0.6&&q<=qtd*1.6});
  const melhor=[...porMedida].sort((a,b)=>a.m.v-b.m.v)[0];
  if(!preco||!parecidas.length){
    const ofertas=boas.slice(0,3),o=ofertas[0];
    let texto=`O mais barato que achei de ${produto} foi ${brl(o.preco)} ${loja(o)}, sem contar o frete.`;
    if(preco&&!tamanho)texto+=`\nPara comparar com os ${brl(preco)} do mercado, me diga o tamanho da embalagem (ex.: "é de 2 litros").`;
    else if(preco&&!um)texto+=`\nNão entendi o tamanho "${tamanho}". Diga em litros, ml, kg, g, rolos ou unidades.`;
    else if(preco)texto+=`\nNão achei embalagem parecida com ${tamanho} para comparar de igual para igual. Confira o tamanho em cada oferta.`;
    return {texto,ofertas,boas};
  }
  const igual=[...parecidas].sort((a,b)=>a.m.v-b.m.v)[0];
  const mercado=preco/qtd,equivale=igual.m.v*qtd,sobra=preco-equivale;
  let texto=`No mercado: ${brl(preco)} por ${tamanho} (${brl(mercado)} por ${um.u}).\nNa internet: ${brl(igual.preco)} ${loja(igual)} (${brl(igual.m.v)} por ${um.u}).\n`;
  texto+=sobra>preco*0.1?`Pode compensar pela internet se o frete for menor que ${brl(sobra)}. Se precisa hoje, leve no mercado.`
    :sobra<0?'Compre no mercado: está mais barato que na internet.':'Leve no mercado: a diferença é pequena e não cobre um frete.';
  const ofertas=[igual];
  if(melhor!==igual&&melhor.m.v<Math.min(mercado,igual.m.v)*0.85){
    texto+=`\nLevando mais, sai a ${brl(melhor.m.v)} por ${um.u}: ${brl(melhor.preco)} ${loja(melhor)}.`;ofertas.push(melhor);
  }
  return {texto,ofertas,boas};
}
/* resumo do que o app sabe, para perguntas sobre a lista e os gastos */
function dadosDoApp(){
  const d=new Date(),mes=[...S.compras.values()].filter(c=>{const x=new Date(c.data);return x.getMonth()===d.getMonth()&&x.getFullYear()===d.getFullYear()});
  const teto=localStorage.getItem('mercado-teto');
  return [`Hoje: ${d.toLocaleDateString('pt-BR')}`,
    `Lista: ${[...S.itens.values()].map(i=>`${i.nome} (${fmt(i.qtd)} ${i.un}${valor(i)!=null?', '+brl(valor(i)):''}${i.pego?', no carrinho':''})`).join('; ')||'vazia'}`,
    `Total da lista com preço: ${brl([...S.itens.values()].reduce((t,i)=>t+(valor(i)||0),0))}`,
    teto?`Teto desta compra: ${brl(+teto)}`:'',
    `Gasto neste mês: ${brl(mes.reduce((t,c)=>t+c.total,0))} em ${mes.length} compra(s)`,
    `Preços já vistos no mercado: ${[...S.produtos.values()].map(p=>`${p.nome} ${brl(p.preco)}/${p.pesavel?'kg':p.un}`).join('; ')||'nenhum'}`].filter(Boolean).join('\n');
}
function fala(de,texto){
  const p=el('div',{className:'fala '+de,textContent:texto});
  $('c-msgs').append(p);$('c-vazio').hidden=true;
  return p;
}
const descer=()=>{const m=document.querySelector('main');m.scrollTop=m.scrollHeight};
/* mostra o começo da resposta, não o fim da última oferta */
const mostrarDesde=n=>n.scrollIntoView({block:'start',behavior:'smooth'});
let pensando=false;
async function perguntar(t){
  t=String(t).trim().slice(0,500);if(!t||pensando||!ready)return;
  fala('eu',t);$('c-txt').value='';$('c-aviso').textContent='';
  if(!sb||!logado||!navigator.onLine){fala('ia','Para conversar, entre na sua conta e conecte à internet.');descer();return}
  pensando=true;$('c-enviar').disabled=true;
  conversa.push({de:'eu',texto:t});
  const r=fala('ia','Pensando…');descer();
  try{
    const d=await chamar({conversa,dados:dadosDoApp()});
    if(d.produto&&nomeValido(d.produto)){
      r.textContent=`Procurando ${d.produto} no Mercado Livre e na Amazon…`;
      const {texto,ofertas,boas}=analisar(await procurar(d.produto),d.produto,d.tamanho,d.preco_mercado);
      r.textContent=texto;
      if(ofertas.length){
        r.after(el('ul',{},...ofertas.map(o=>cartao(o,false))));
        if(boas.length>ofertas.length)r.nextSibling.after(el('button',{type:'button',className:'mais',textContent:`Ver as ${boas.length} ofertas`,onclick:()=>{ofItem=null;ofTodas=boas;$('of-titulo').textContent=d.produto;mostrar();$('ofertas').showModal()}}));
      }
      conversa.push({de:'ia',texto:`(busquei: ${d.produto}; tamanho: ${d.tamanho||'não dito'}; preço no mercado: ${d.preco_mercado??'não dito'}) ${texto}`});
    }else{
      r.textContent=d.produto?'Isso não parece item de mercado, então não vou buscar.':d.resposta||'Não entendi. Pergunte de outro jeito.';
      conversa.push({de:'ia',texto:r.textContent});
    }
  }catch(e){r.textContent=e.message;conversa.pop()}
  pensando=false;$('c-enviar').disabled=false;mostrarDesde(r);
}
$('c-form').onsubmit=e=>{e.preventDefault();perguntar($('c-txt').value)};
voz($('c-mic'),$('c-aviso'),'Falar',(t,p)=>{p.textContent='';perguntar(t)});
$('c-exemplos').replaceChildren(...['A água sanitária de 2 litros está R$ 13. Vale a pena?','Quanto está o amaciante no Mercado Livre?','Quanto gastei este mês?'].map(s=>el('button',{type:'button',textContent:s,onclick:()=>perguntar(s)})));
