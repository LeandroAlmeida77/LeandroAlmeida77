// Uma coleta por execução do workflow; cache local em dist, nunca publicado.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
export async function api(query,variables){
 const token=process.env.GITHUB_TOKEN;
 if(!token) throw Error('Defina GITHUB_TOKEN');
 const r=await fetch('https://api.github.com/graphql',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json','User-Agent':'developer-analytics'},body:JSON.stringify({query,variables})});
 const j=await r.json(); if(!r.ok||j.errors||!j.data) throw Error('GitHub GraphQL: '+JSON.stringify(j.errors||r.status)); return j.data;
}
export async function calendar(){
 const login=process.env.GITHUB_USER||process.env.GITHUB_REPOSITORY_OWNER;
 if(process.env.DEMO==='1'){
  const start=new Date(); start.setUTCHours(0,0,0,0); start.setUTCDate(start.getUTCDate()-364);
  const weeks=[]; let week;
  for(let i=0;i<365;i++){const d=new Date(+start+i*86400000),weekday=d.getUTCDay(); if(!week||weekday===0){week={contributionDays:[]};weeks.push(week);} week.contributionDays.push({date:d.toISOString().slice(0,10),weekday,contributionCount:i%7===0?3:i%11===0?2:0});}
  return {totalCommitContributions:120,totalPullRequestContributions:8,contributionCalendar:{weeks,totalContributions:weeks.flatMap(w=>w.contributionDays).reduce((s,d)=>s+d.contributionCount,0)}};
 }
 if(!login)throw Error('Defina GITHUB_USER');
 const file=process.env.CALENDAR_FILE;
 if(file){try{return JSON.parse(readFileSync(file,'utf8'));}catch(e){if(e.code!=='ENOENT')throw e;}}
 const {user}=await api(`query($login:String!){user(login:$login){contributionsCollection{totalCommitContributions totalPullRequestContributions contributionCalendar{totalContributions weeks{contributionDays{date weekday contributionCount}}}}}}`,{login});
 if(!user)throw Error('Usuário não encontrado');
 const c=user.contributionsCollection; const days=c.contributionCalendar.weeks.flatMap(w=>w.contributionDays);
 console.log(`Calendário: ${c.contributionCalendar.totalContributions} contribuições; ${days.filter(d=>d.contributionCount>0).length} dias ativos; soma diária ${days.reduce((s,d)=>s+d.contributionCount,0)}.`);
 if(file)writeFileSync(file,JSON.stringify(c)); return c;
}
