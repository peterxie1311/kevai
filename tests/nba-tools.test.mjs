import {test} from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
const b=await build({entryPoints:["supabase/functions/game-chat/handler.tsx"],bundle:true,write:false,format:"esm",platform:"node"});
const {createHandler}=await import("data:text/javascript;base64,"+Buffer.from(b.outputFiles[0].text).toString("base64"));
const common={season:"2026-27",season_type:"Regular Season",per_mode:"PerGame",measures:["Base","Advanced","Four Factors","Misc"],team_names:["OKC","Charlotte Hornets"],last_n_games:0,date_from:null,date_to:null,include_ranks:false};
const dataset=(measure)=>{
  const headers=["TEAM_ID","TEAM_NAME","GP",...({Base:["PTS","PTS_RANK"],Advanced:["OFF_RATING","EFG_PCT"],"Four Factors":["EFG_PCT","TM_TOV_PCT"],Misc:["PTS_PAINT"]}[measure])];
  const vals={Base:[[108,1],[98,2]],Advanced:[[115,0.52],[105,0.53]],"Four Factors":[[0.52,0.13],[0.54,0.14]],Misc:[[40],[35]]}[measure];
  // Deliberately shuffled measures: must join by team ID, not row position.
  const rows=[[1,"Oklahoma City Thunder",20,...vals[0]],[2,"Charlotte Hornets",20,...vals[1]]];
  return {resultSets:[{name:"LeagueDashTeamStats",headers,rowSet:measure==="Advanced"?rows.reverse():rows}]};
};
const game={title:"Oklahoma City Thunder at Charlotte Hornets",startsAt:"2026-12-19T00:00:00Z",venue:"Arena"};
function setup({failMeasure,mode="auto",supportsDataCards=true,invalid=false,allFail=false,espn=false,league=false}={}) {
  const apiCalls=[],modelCalls=[];
  const handler=createHandler({env:key=>({SUPABASE_URL:"https://project.test",SUPABASE_ANON_KEY:"public",SUPABASE_SERVICE_ROLE_KEY:"service"}[key]),fetch:async(url,options)=>{
    url=String(url);
    if(url.endsWith("/auth/v1/user"))return Response.json({id:"user-1"});
    if(url.includes("/rpc/kevai_openai_credentials"))return Response.json({key:"test-key",model:"test-model"});
    if(url.startsWith("https://stats.nba.com/")){
      const parsed=new URL(url),measure=parsed.searchParams.get("MeasureType");apiCalls.push({parsed,options});
      if(allFail||measure===failMeasure)return new Response("blocked",{status:403});
      return Response.json(dataset(measure));
    }
    if(url.startsWith("https://sports.core.api.espn.com/")){
      if(!espn)return new Response("ESPN unavailable",{status:503});
      const teamId=url.match(/teams\/(\d+)\/statistics/)[1];
      return Response.json({season:{$ref:"http://sports.core.api.espn.com/seasons/2027?lang=en"},team:{$ref:"http://sports.core.api.espn.com/teams/"+teamId+"?lang=en"},seasonType:{$ref:"http://sports.core.api.espn.com/types/2?lang=en"},splits:{categories:[{stats:[{name:"gamesPlayed",value:10},{name:"points",value:1200},{name:"effectiveFGPct",value:53.2},{name:"pointsInPaint",value:400}]}]}});
    }
    assert.equal(url,"https://api.openai.com/v1/responses");
    const payload=JSON.parse(options.body);modelCalls.push(payload);
    if(modelCalls.length===1)return Response.json({id:"r1",status:"completed",output:[{type:"function_call",name:"get_nba_team_stats",call_id:"call-stats",arguments:JSON.stringify(invalid?{...common,season:"bad"}:league?{...common,team_names:[]}:common)}]});
    const toolOutput=payload.input.find(i=>i.type==="function_call_output"&&i.call_id==="call-stats");
    assert.ok(toolOutput);
    const data=JSON.parse(toolOutput.output);
    if(!data.ok||mode==="text"||!supportsDataCards)return Response.json({id:"r2",status:"completed",output:[{type:"message",content:[{type:"output_text",text:data.ok?"Stats retrieved":data.error}]}]});
    return Response.json({id:"r2",status:"completed",output:[{type:"function_call",name:"create_nba_data_card",call_id:"call-card",arguments:JSON.stringify({dataset_id:data.dataset_id,title:"Joined NBA stats",columns:[]})}]});
  }});
  const req=new Request("https://example.test",{method:"POST",headers:{Authorization:"Bearer user-token"},body:JSON.stringify({input:[{role:"user",content:"Combine the NBA stats tables; make each column sortable."}],game,responseMode:mode,supportsDataCards})});
  return {handler,req,apiCalls,modelCalls};
}
test("four real API-shaped responses are joined by TEAM_ID, not row order, and produce a native data card",async()=>{
  const {handler,req,apiCalls,modelCalls}=setup();
  const res=await handler(req);
  assert.equal(res.status,200,await res.clone().text());
  assert.equal(apiCalls.length,4);assert.equal(modelCalls.length,2);
  for(const {parsed,options} of apiCalls){assert.equal(parsed.pathname,"/stats/leaguedashteamstats");assert.equal(parsed.searchParams.get("Season"),"2026-27");assert.equal(options.headers.Authorization,undefined);}
  const output=JSON.parse(modelCalls[1].input.find(i=>i.call_id==="call-stats"&&i.type==="function_call_output").output);
  assert.equal(output.ok,true);assert.equal(output.rows.length,2);assert.equal(output.columns.includes("PTS_RANK"),false);
  const card=JSON.parse((await res.json()).output[0].arguments);
  const team=card.table.rows.find(r=>r[card.table.columns.indexOf("TEAM_ID")]==="1");
  assert.equal(team[card.table.columns.indexOf("OFF_RATING")],"115");
  assert.equal(team[card.table.columns.indexOf("FOUR_FACTORS_EFG_PCT")],"0.52");
  assert.equal(team[card.table.columns.indexOf("PTS_PAINT")],"40");
  assert.equal(card.sources.length,4);
});
test("partial provider errors retain verified rows, and never create fake figures",async()=>{
  const {handler,req,modelCalls}=setup({failMeasure:"Misc"});
  const res=await handler(req);assert.equal(res.status,200);
  const data=JSON.parse(modelCalls[1].input.find(i=>i.type==="function_call_output").output);
  assert.equal(data.ok,true);assert.ok(data.warnings.some(w=>w.includes("403")));assert.ok(!data.columns.includes("PTS_PAINT"));
});
test("total provider failure is returned to GPT as an explicit error",async()=>{
  const {handler,req,modelCalls}=setup({allFail:true});
  assert.equal((await handler(req)).status,200);
  const data=JSON.parse(modelCalls[1].input.find(i=>i.type==="function_call_output").output);assert.equal(data.ok,false);assert.ok(data.warnings.length>=4);
});
test("invalid season blocks actual NBA fetches",async()=>{
  const {handler,req,apiCalls}=setup({invalid:true});assert.equal((await handler(req)).status,200);assert.equal(apiCalls.length,0);
});
test("older apps and text-only mode still have NBA data tools, without native wide-card tools",async()=>{
  for(const opts of [{supportsDataCards:false},{mode:"text"}]){
    const {handler,req,modelCalls}=setup(opts);assert.equal((await handler(req)).status,200);
    assert.ok(modelCalls[0].tools.some(t=>t.name==="get_nba_team_stats"));assert.ok(!modelCalls[0].tools.some(t=>t.name==="create_nba_data_card"));
  }
});

test("ESPN fallback after NBA failure is labeled, bounded, and based on real response fields",async()=>{
  const {handler,req,modelCalls}=setup({allFail:true,espn:true});
  const res=await handler(req);assert.equal(res.status,200,await res.clone().text());
  const data=JSON.parse(modelCalls[1].input.find(i=>i.type==="function_call_output").output);
  assert.equal(data.ok,true);assert.match(data.title,/ESPN fallback/);assert.ok(data.warnings.some(w=>w.includes("not the complete official NBA")));assert.equal(data.rows[0][data.columns.indexOf("PTS")],120);
});

test("league fallback retrieves and includes all 30 teams in one card",async()=>{
  const {handler,req}=setup({allFail:true,espn:true,league:true});
  const res=await handler(req);assert.equal(res.status,200,await res.clone().text());
  const card=JSON.parse((await res.json()).output[0].arguments);
  assert.equal(card.table.rows.length,30);assert.equal(card.sources.length,30);
});
