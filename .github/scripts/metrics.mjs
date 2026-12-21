import { api, calendar } from './calendar.mjs';
import { mkdirSync, writeFileSync } from 'node:fs';
const user=process.env.GITHUB_USER || process.env.GITHUB_REPOSITORY_OWNER;
const token=process.env.GITHUB_TOKEN;
const demo=process.env.DEMO==='1';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function streak(days){
 const sorted=[...days].sort((a,b)=>a.date.localeCompare(b.date)); let run=0,max=0,previous=null;
 for(const d of sorted){if(previous && Date.parse(d.date)-Date.parse(previous)!==86400000)run=0; run=d.contributionCount>0?run+1:0; max=Math.max(max,run); previous=d.date;}
 if(sorted.at(-1)?.contributionCount===0 && sorted.at(-1)?.date===new Date().toISOString().slice(0,10)){run=0; for(let i=sorted.length-2;i>=0&&sorted[i].contributionCount>0&&Date.parse(sorted[i+1].date)-Date.parse(sorted[i].date)===86400000;i--)run++;}
 return [run,max];
}
async function collect(){
 const c=await calendar();
 const days=c.contributionCalendar.weeks.flatMap(w=>w.contributionDays);
 const base={contributions:c.contributionCalendar.totalContributions,commits:c.totalCommitContributions,prs:c.totalPullRequestContributions,streak:streak(days)};
 if(demo)return {...base,repos:12,stars:8,languages:[['Java',42],['SQL',28],['JavaScript',15],['CSS',10],['HTML',5]]};
 let repos=0,stars=0; const langs=new Map(), seen=new Set();
 const fields=`id name isPrivate isFork stargazerCount languages(first:100){pageInfo{hasNextPage} edges{size node{name}}}`;
 function add(repo){
  if(!repo || repo.isFork || seen.has(repo.id))return;
  seen.add(repo.id);
  if(repo.languages.pageInfo.hasNextPage)throw Error('Limite de linguagens por repositório excedido');
  for(const e of repo.languages.edges)if(e.size>0)langs.set(e.node.name,(langs.get(e.node.name)||0)+e.size);
 }
 async function pages(connection,args){
  let cursor=null;
  do{
   const {user:u}=await api(`query($login:String!,$cursor:String){user(login:$login){${connection}(first:30,after:$cursor,${args}){pageInfo{hasNextPage endCursor} nodes{${fields}}}}}`,{login:user,cursor});
   const page=u[connection];
   for(const repo of page.nodes){
    if(!repo)continue;
    if(connection==='repositories'&&!repo.isPrivate&&!repo.isFork){repos++;stars+=repo.stargazerCount;}
    add(repo);
   }
   cursor=page.pageInfo.hasNextPage?page.pageInfo.endCursor:null;
  }while(cursor);
 }
 await pages('repositories','ownerAffiliations:OWNER,isFork:false');
 await pages('repositoriesContributedTo','includeUserRepositories:true,contributionTypes:[COMMIT,PULL_REQUEST,ISSUE,PULL_REQUEST_REVIEW,REPOSITORY]');
 console.log(`Linguagens: ${langs.size}; repositórios acessíveis considerados: ${seen.size}.`);
 return {...base,repos,stars,languages:[...langs].sort((a,b)=>b[1]-a[1])};
}
function render(d){
 const colors=['#38BDF8','#237CA7','#235479','#50728C','#8B949E','#64748B'];
 const text=(x,y,s,size=18,color='#E6EDF3',weight=400,anchor='start')=>`<text x="${x}" y="${y}" font-size="${size}" fill="${color}" font-weight="${weight}" text-anchor="${anchor}">${esc(s)}</text>`;
 const rect=(x,y,w,h)=>`<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="#0D1117" stroke="#1E3A5F"/>`;
 let b='<rect x="1" y="1" width="898" height="674" rx="15" fill="#161B22" stroke="#1E3A5F"/>';
 b+=text(28,40,'Visão geral',24,'#E6EDF3',600)+text(872,40,d.contributions+' contribuições · 12 meses',18,'#38BDF8',600,'end');
 [['Commits · 12 meses',d.commits],['Repositórios públicos próprios',d.repos],['Pull requests · 12 meses',d.prs],['Estrelas recebidas · repos. próprios',d.stars]].forEach(([label,v],i)=>{let x=28+(i%2)*430,y=60+Math.floor(i/2)*90;b+=rect(x,y,414,78)+text(x+16,y+24,label,15,'#8B949E')+text(x+16,y+59,v,32,'#38BDF8',600);});
 b+=rect(28,244,844,110)+text(44,270,'Sequência de contribuições · últimos 12 meses',17,'#E6EDF3',600);
 d.streak.forEach((v,i)=>{let x=239+i*422;b+=text(x,310,v+(v===1?' dia':' dias'),29,i?'#E6EDF3':'#38BDF8',600,'middle')+text(x,336,i?'Maior sequência':'Sequência atual',15,'#8B949E',400,'middle');});
 b+=text(28,390,'Distribuição de linguagens',22,'#E6EDF3',600)+text(28,414,'Volume de código · projetos próprios e colaborativos, sem forks',15,'#8B949E');
 const total=d.languages.reduce((s,l)=>s+l[1],0);const top=d.languages.slice(0,5);if(d.languages.length>5)top.push(['Outras',d.languages.slice(5).reduce((s,l)=>s+l[1],0)]);
 const circumference=2*Math.PI*78;let offset=0;b+='<circle cx="190" cy="526" r="78" fill="none" stroke="#1E3A5F" stroke-width="22"/>';
 top.forEach(([name,v],i)=>{const len=v/total*circumference;b+=`<circle cx="190" cy="526" r="78" fill="none" stroke="${colors[i]}" stroke-width="22" stroke-dasharray="${len} ${circumference-len}" stroke-dashoffset="${-offset}" transform="rotate(-90 190 526)"/>`;offset+=len;const y=447+i*30;b+=`<rect x="350" y="${y-13}" width="12" height="12" rx="2" fill="${colors[i]}"/>`+text(374,y,name,17)+text(850,y,(100*v/total).toFixed(1).replace('.',',')+'%',17,'#8B949E',400,'end');});
 b+=text(190,525,d.languages.length,31,'#E6EDF3',600,'middle')+text(190,547,'Linguagens',15,'#8B949E',400,'middle');if(!total)b+=text(374,480,'Sem dados de linguagens',17,'#8B949E');
 b+='<path d="M28 633H872" stroke="#1E3A5F"/>'+text(28,658,demo?'DEMONSTRAÇÃO · dados fictícios':'Atualizado em '+new Date().toISOString().slice(0,10)+' UTC',14,'#8B949E')+text(872,658,'GitHub API',14,'#8B949E',400,'end');
 return `<svg xmlns="http://www.w3.org/2000/svg" width="900" height="676" viewBox="0 0 900 676" role="img"><title>Developer Metrics</title><g font-family="Segoe UI, Arial, sans-serif">${b}</g></svg>`;
}
const data=await collect();mkdirSync('dist',{recursive:true});writeFileSync('dist/developer-analytics.svg',render(data));console.log('Developer Metrics gerado'+(demo?' (DEMO)':''));
