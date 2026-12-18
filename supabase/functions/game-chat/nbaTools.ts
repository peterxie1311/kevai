// Read-only, allowlisted NBA data tools. No model-supplied URL or arbitrary HTTP.
const measures = ["Base", "Advanced", "Four Factors", "Misc", "Scoring", "Opponent", "Defense", "Usage"] as const;
type Measure = typeof measures[number];
type Cell = string | number | null;
type Dataset = { id: string; title: string; columns: string[]; rows: Cell[][]; sources: {title:string;url:string}[]; totalRows:number; warnings:string[]; };
const str = {type:"string"}, int = {type:"integer"}, bool = {type:"boolean"};
const nullable = (value: object) => ({anyOf:[value,{type:"null"}]});
function tool(name:string, description:string, properties:Record<string,unknown>) {
  return {type:"function",name,description,strict:true,parameters:{type:"object",properties,required:Object.keys(properties),additionalProperties:false}};
}
const filters = {
  season: str, season_type: {type:"string",enum:["Regular Season","Playoffs","Pre Season","All Star"]},
  per_mode: {type:"string",enum:["PerGame","Totals","Per36","Per100Possessions","Per48"]},
  measures:{type:"array",items:{type:"string",enum:measures}},
  team_names:{type:"array",items:str}, // empty = all teams; exact names or official abbreviation
  last_n_games:int, date_from:nullable(str), date_to:nullable(str), include_ranks:bool,
};
export const nbaDataTools = [
  tool("get_nba_team_stats","Fetch real NBA Stats team statistics, including Traditional (Base), Advanced, Four Factors and Misc. Pass all requested measures in ONE call; backend joins by TEAM_ID, preserving distinct stats. team_names=[] for league-wide results/rankings; otherwise full team names or abbreviations. Dates YYYY-MM-DD or null. last_n_games=0 means season. include_ranks=true keeps API rank columns. Returns compact columns/rows, a dataset ID, source URLs and explicit errors. When NBA Stats is unavailable for a full-season request for named teams or the league, the backend may return a clearly labeled partial ESPN fallback; never represent it as the exact NBA Stats dataset.", filters),
  tool("get_nba_player_stats","Fetch actual NBA Stats player season/split stats. Same parameters as team stats; team_names=[] for all teams, player_names=[] for all players. Specify names (exact) and/or teams to keep results relevant. For league-wide rankings specify sort_by from NBA column names and descending; limit 1-100. All measures requested together are joined by PLAYER_ID.", {...filters, player_names:{type:"array",items:str},sort_by:nullable(str),descending:bool,limit:int}),
  tool("get_nba_game_logs","Retrieve actual NBA team or player game log rows (scores, box score stats, outcomes) for the given season/dates. team_names=[] returns league games by team; player_id=null means team game log. For a specific player use a confirmed NBA numeric PLAYER_ID. Limit 1-100, latest first. Returned GAME_ID is the NBA ID, not ESPN ID.", {season:str,season_type:filters.season_type,team_names:filters.team_names,player_id:nullable(int),date_from:filters.date_from,date_to:filters.date_to,limit:int}),
];
export const nbaDataCardTool = tool("create_nba_data_card","Propose a native sortable table using a dataset obtained this turn from an NBA data tool. No retyping stats; backend uses exact rows/columns and source links. Use for sortable or wide stats tables. columns=[] includes all columns; otherwise use exact dataset column names.",{dataset_id:str,title:str,columns:{type:"array",items:str}});
export const nbaToolNames = new Set(nbaDataTools.map(t=>t.name));
const teamAbbr:Record<string,string> = {ATL:"Atlanta Hawks",BOS:"Boston Celtics",BKN:"Brooklyn Nets",CHA:"Charlotte Hornets",CHI:"Chicago Bulls",CLE:"Cleveland Cavaliers",DAL:"Dallas Mavericks",DEN:"Denver Nuggets",DET:"Detroit Pistons",GSW:"Golden State Warriors",HOU:"Houston Rockets",IND:"Indiana Pacers",LAC:"LA Clippers",LAL:"Los Angeles Lakers",MEM:"Memphis Grizzlies",MIA:"Miami Heat",MIL:"Milwaukee Bucks",MIN:"Minnesota Timberwolves",NOP:"New Orleans Pelicans",NYK:"New York Knicks",OKC:"Oklahoma City Thunder",ORL:"Orlando Magic",PHI:"Philadelphia 76ers",PHX:"Phoenix Suns",POR:"Portland Trail Blazers",SAC:"Sacramento Kings",SAS:"San Antonio Spurs",TOR:"Toronto Raptors",UTA:"Utah Jazz",WAS:"Washington Wizards"};
const espnIds:Record<string,string> = {ATL:"1",BOS:"2",BKN:"17",CHA:"30",CHI:"4",CLE:"5",DAL:"6",DEN:"7",DET:"8",GSW:"9",HOU:"10",IND:"11",LAC:"12",LAL:"13",MEM:"29",MIA:"14",MIL:"15",MIN:"16",NOP:"3",NYK:"18",OKC:"25",ORL:"19",PHI:"20",PHX:"21",POR:"22",SAC:"23",SAS:"24",TOR:"28",UTA:"26",WAS:"27"};
const norm=(s:unknown)=>String(s??"").toLowerCase().replace(/[^a-z0-9]/g,"");
const teamsFor = (names:string[]) => new Set(names.map(n=>norm(teamAbbr[n.toUpperCase()]??n)));
type Row = Record<string,Cell>;
function teamMatches(row:Row, teams:Set<string>) {
  if (!teams.size) return true;
  const name=norm(row.TEAM_NAME??teamAbbr[String(row.TEAM_ABBREVIATION??String(row.MATCHUP??"").split(" ")[0])]);
  return teams.has(name) || (name==="losangelesclippers" && teams.has("laclippers")) || (name==="laclippers" && teams.has("losangelesclippers"));
}
function strings(value:unknown, limit:number):string[] {
  if (!Array.isArray(value)||value.length>limit||value.some(x=>typeof x!=="string"||!x.trim()||x.length>100)) throw Error("Invalid list.");
  return [...new Set(value)];
}
function date(value:unknown):string {
  if (value===null) return "";
  if(typeof value!=="string"||!/^(\d{4})-(\d{2})-(\d{2})$/.test(value)||!Number.isFinite(Date.parse(value))||new Date(value).toISOString().slice(0,10)!==value) throw Error("Dates must be YYYY-MM-DD or null.");
  return value.slice(5,7)+"/"+value.slice(8,10)+"/"+value.slice(0,4);
}
function bounded(value:unknown,min:number,max:number):number {
  if(typeof value!=="number"||!Number.isInteger(value)||value<min||value>max) throw Error("Invalid numeric parameter.");
  return value;
}
function base(a:Record<string,unknown>) {
  if(typeof a.season!=="string"||!/^\d{4}-\d{2}$/.test(a.season)||Number(a.season.slice(0,4))<1946||Number(a.season.slice(0,4))>2100||Number(a.season.slice(5))!==((Number(a.season.slice(0,4))+1)%100)) throw Error("Season must look like 2026-27.");
  if(!["Regular Season","Playoffs","Pre Season","All Star"].includes(String(a.season_type))) throw Error("Invalid season type.");
  const from=date(a.date_from), to=date(a.date_to);
  if(from&&to&&Date.parse(from)>Date.parse(to)) throw Error("Date range is reversed.");
  return {Season:a.season,SeasonType:String(a.season_type),LeagueID:"00",DateFrom:from,DateTo:to};
}
function readRows(json:unknown, datasetName:string):Row[] {
  const obj=json as {resultSets?:unknown;resultSet?:unknown};
  const sets=obj?.resultSets??obj?.resultSet;
  const set=(Array.isArray(sets)?sets:[sets]).find(s=>s?.name===datasetName);
  if(!set||!Array.isArray(set.headers)||!set.headers.length||set.headers.length>250||!set.headers.every((h:unknown)=>typeof h==="string"&&/^[A-Z0-9_]+$/.test(h))||new Set(set.headers).size!==set.headers.length||!Array.isArray(set.rowSet)||set.rowSet.length>50000) throw Error("NBA returned an unexpected result-set schema.");
  return set.rowSet.map((r:unknown)=>{
    if(!Array.isArray(r)||r.length!==set.headers.length) throw Error("NBA returned an invalid row.");
    return Object.fromEntries(set.headers.map((h:string,i:number)=>{
      const v=r[i]; if(v!==null&&typeof v!=="number"&&typeof v!=="string") throw Error("Unexpected NBA cell.");
      return [h,typeof v==="number"&&!Number.isFinite(v)?null:v];
    }));
  });
}
function errorMessage(error:unknown) { return error instanceof Error?error.message:"NBA request failed."; }
export function createNbaSession(fetcher:typeof fetch,env:(key:string)=>string|undefined,signal:AbortSignal) {
  const datasets=new Map<string,Dataset>();
  const cache=new Map<string,Promise<Row[]>>();
  let requests=0;
  let espnFallbackUsed=false;
  async function query(endpoint:string, params:Record<string,string>, expected:string):Promise<Row[]> {
    const root=env("NBA_STATS_GATEWAY_URL")||"https://stats.nba.com/stats";
    const baseUrl=new URL(root.endsWith("/")?root:root+"/");
    if(baseUrl.protocol!=="https:"||baseUrl.username||baseUrl.password||baseUrl.search||baseUrl.hash) throw Error("NBA stats gateway is misconfigured.");
    const url=new URL(endpoint,baseUrl);url.search=new URLSearchParams(params).toString();
    const canonical=new URL("https://stats.nba.com/stats/"+endpoint);canonical.search=url.search;
    const key=canonical.toString();
    if(cache.has(key)) return cache.get(key)!;
    if(++requests>12) throw Error("NBA request budget exceeded for this turn.");
    const task=(async()=>{
      try {
        const headers:Record<string,string>={Accept:"application/json", "Accept-Language":"en-US,en;q=0.9"};
        // Optional user-configured, authenticated gateway. Never forward the AI or Supabase key.
        const token=env("NBA_STATS_GATEWAY_TOKEN");if(env("NBA_STATS_GATEWAY_URL")&&token) headers.Authorization="Bearer "+token;
        const result=await fetcher(url.toString(),{headers,signal:AbortSignal.any([signal,AbortSignal.timeout(9_000)]),redirect:"error"});
        if(!result.ok) throw Error("NBA data provider returned HTTP "+result.status+".");
        const raw=await result.text();if(raw.length>12_000_000) throw Error("NBA response exceeded size limit.");
        const rows=readRows(JSON.parse(raw),expected);
        return rows;
      } catch(e) { if(signal.aborted) throw signal.reason; const msg=errorMessage(e); if(/^NBA /.test(msg)) throw e; throw Error("NBA data provider did not return usable JSON (network, timeout or invalid response)."); }
    })();
    cache.set(key,task);return task;
  }
  function source(endpoint:string,params:Record<string,string>,title:string) {
    const url=new URL("https://stats.nba.com/stats/"+endpoint);url.search=new URLSearchParams(params).toString();return {url:url.toString(),title};
  }
  function save(title:string,rows:Row[],sources:Dataset["sources"],warnings:string[],limit:number) {
    if(!rows.length) return {ok:false,error:"No matching data rows returned.",warnings,sources};
    const columns=[...new Set(rows.flatMap(r=>Object.keys(r)))];
    const totalRows=rows.length;
    let chosen=rows.slice(0,limit).map(r=>columns.map(c=>r[c]??null));
    // Bound context without dropping columns or converting unknown numbers to zero.
    while(chosen.length>1&&JSON.stringify(chosen).length>90_000) chosen=chosen.slice(0,Math.ceil(chosen.length/2));
    if(chosen.length<totalRows) warnings.push("Showing "+chosen.length+" of "+totalRows+" matching rows.");
    const ds:Dataset={id:"nba-"+(datasets.size+1),title,columns,rows:chosen,sources,totalRows,warnings};
    datasets.set(ds.id,ds);
    return {ok:true,dataset_id:ds.id,title,columns,rows:chosen,total_rows:totalRows,returned_rows:chosen.length,warnings,sources};
  }
  // ESPN is already Kevai's schedule fallback. Its statistics have distinct
  // definitions and may not include all NBA.com fields; never label them NBA API values.
  async function espnTeamFallback(a:Record<string,unknown>,common:{Season:string;SeasonType:string;DateFrom:string;DateTo:string},teams:Set<string>,requested:string[],warnings:string[]) {
    if(espnFallbackUsed||a.last_n_games!==0||common.DateFrom||common.DateTo||!["PerGame","Totals"].includes(String(a.per_mode))||!["Regular Season","Playoffs"].includes(common.SeasonType))return null;
    const selected=Object.entries(teamAbbr).filter(([,name])=>teamMatches({TEAM_NAME:name},teams)).map(([abbr,name])=>({abbr,name,id:espnIds[abbr]}));
    if(teams.size&&selected.length!==teams.size)return null;
    espnFallbackUsed=true;
    const year=Number(common.Season.slice(0,4))+1, seasonType=common.SeasonType==="Playoffs"?3:2;
    const fetchOne=async (t:typeof selected[number])=>{
      const url=`https://sports.core.api.espn.com/v2/sports/basketball/leagues/nba/seasons/${year}/types/${seasonType}/teams/${t.id}/statistics`;
      const response=await fetcher(url,{headers:{Accept:"application/json"},redirect:"error",signal:AbortSignal.any([signal,AbortSignal.timeout(6_000)])});
      if(!response.ok)throw Error("ESPN returned HTTP "+response.status+".");
      const raw=await response.text();if(raw.length>2_000_000)throw Error("ESPN response too large.");
      const data=JSON.parse(raw);
      if(!Array.isArray(data?.splits?.categories)||!String(data?.season?.$ref??"").includes("/seasons/"+year+"?")||!String(data?.team?.$ref??"").includes("/teams/"+t.id+"?")||!String(data?.seasonType?.$ref??"").includes("/types/"+seasonType+"?"))throw Error("Unexpected ESPN season/team statistics response.");
      const stats=new Map<string,{value?:number;perGameValue?:number}>();
      for(const c of data.splits.categories)if(Array.isArray(c.stats))for(const stat of c.stats)if(typeof stat.name==="string")stats.set(stat.name,stat);
      const gp=stats.get("gamesPlayed")?.value;if(typeof gp!=="number"||gp<=0)throw Error("ESPN returned no played games.");
      const row:Row={TEAM_NAME:t.name,GP:gp};
      const num=(key:string)=>{const v=stats.get(key)?.value;return typeof v==="number"&&Number.isFinite(v)?v:null;};
      const count=(key:string)=>{const v=num(key);return v===null?null:a.per_mode==="PerGame"?Math.round(v/gp*100)/100:v;};
      const add=(label:string,value:Cell)=>{if(value!==null)row[label]=value;};
      if(requested.includes("Base")){
        for(const [label,key] of Object.entries({PTS:"points",FGM:"fieldGoalsMade",FGA:"fieldGoalsAttempted",FG3M:"threePointFieldGoalsMade",FG3A:"threePointFieldGoalsAttempted",FTM:"freeThrowsMade",FTA:"freeThrowsAttempted",OREB:"offensiveRebounds",DREB:"defensiveRebounds",REB:"rebounds",AST:"assists",STL:"steals",BLK:"blocks",TOV:"turnovers",PF:"fouls"}))add(label,count(key));
        for(const [label,key] of Object.entries({FG_PCT:"fieldGoalPct",FG3_PCT:"threePointPct",FT_PCT:"freeThrowPct"}))add(label,num(key));
      }
      if(requested.includes("Advanced")||requested.includes("Four Factors")){
        for(const [label,key] of Object.entries({ESPN_EFG_PCT:"effectiveFGPct",ESPN_TS_PCT:"trueShootingPct",ESPN_AST_TO:"assistTurnoverRatio",ESPN_AST_RATIO:"assistRatio",ESPN_OREB_RATE:"offReboundRate",ESPN_TOV_RATIO:"turnoverRatio",ESPN_PACE_FACTOR:"paceFactor"}))add(label,num(key));
        const fta=num("freeThrowsAttempted"),fga=num("fieldGoalsAttempted");if(fta!==null&&fga!==null&&fga>0)add("FTA_PER_FGA",Math.round(fta/fga*10000)/10000);
      }
      if(requested.includes("Misc")){add("PTS_PAINT",count("pointsInPaint"));add("FAST_BREAK_PTS",count("fastBreakPoints"));}
      if(Object.keys(row).length<3)throw Error("ESPN returned no matching requested metrics.");
      return {row,source:{title:"ESPN "+t.name+" season stats",url}};
    };
    const results:PromiseSettledResult<Awaited<ReturnType<typeof fetchOne>>>[]=[];
    // Bound fan-out to eight requests at a time, never repeat league fallback within a turn.
    for(let i=0;i<selected.length;i+=8){
      if(signal.aborted)break;
      results.push(...await Promise.allSettled(selected.slice(i,i+8).map(fetchOne)));
    }
    const rows:Row[]=[],sources:Dataset["sources"]=[];
    for(let i=0;i<results.length;i++){const r=results[i];if(r.status==="fulfilled"){rows.push(r.value.row);sources.push(r.value.source);}else warnings.push("ESPN "+selected[i].name+": "+errorMessage(r.reason));}
    if(!rows.length)return null;
    if(rows.length<selected.length)warnings.push("ESPN returned "+rows.length+" of "+selected.length+" requested teams.");
    warnings.push("NBA.com Stats API was unavailable. This table uses ESPN season stats instead; only overlapping metrics are included, not the complete official NBA measure tables. ESPN percentage fields are percentage points, FTA_PER_FGA is a derived ratio. NBA ranks, opponent four factors, and unavailable metrics are omitted.");
    return save("ESPN fallback — "+common.Season+" "+common.SeasonType+" · "+a.per_mode,rows,sources,warnings,30);
  }
  async function run(name:string, args:string) {
    try {
      const a=JSON.parse(args) as Record<string,unknown>;
      if(!a||typeof a!=="object"||Array.isArray(a)) throw Error("Invalid NBA tool arguments.");
      const common=base(a), teams=teamsFor(strings(a.team_names,30));
      if(name==="get_nba_game_logs") {
        let endpoint="leaguegamelog", expected="LeagueGameLog";
        let params:Record<string,string>={...common,Counter:"0",Direction:"DESC",PlayerOrTeam:"T",Sorter:"DATE"};
        if(a.player_id!==null) { const id=bounded(a.player_id,1,2147483647);endpoint="playergamelog";expected="PlayerGameLog";params={...common,PlayerID:String(id)}; }
        const rows=(await query(endpoint,params,expected)).filter(r=>teamMatches(r,teams)).sort((a,b)=>Date.parse(String(b.GAME_DATE))-Date.parse(String(a.GAME_DATE)));
        return save("NBA "+common.Season+" "+common.SeasonType+" game logs",rows,[source(endpoint,params,"NBA Stats game logs")],[],bounded(a.limit,1,100));
      }
      if(!nbaToolNames.has(name)) throw Error("Unsupported data tool.");
      const isTeam=name==="get_nba_team_stats", entity=isTeam?"TEAM_ID":"PLAYER_ID";
      const endpoint=isTeam?"leaguedashteamstats":"leaguedashplayerstats";
      const expected=isTeam?"LeagueDashTeamStats":"LeagueDashPlayerStats";
      if(!["PerGame","Totals","Per36","Per100Possessions","Per48"].includes(String(a.per_mode))||typeof a.include_ranks!=="boolean") throw Error("Invalid stat mode.");
      const requested=strings(a.measures,measures.length);
      if(!requested.length||requested.some(m=>!measures.includes(m as Measure))) throw Error("Select valid measure types.");
      const last=bounded(a.last_n_games,0,82);
      const playerNames=isTeam?new Set<string>():new Set(strings(a.player_names,100).map(norm));
      const limit=isTeam?30:bounded(a.limit,1,100);
      const params:Record<string,string>={...common,LastNGames:String(last),Month:"0",OpponentTeamID:"0",PaceAdjust:"N",PerMode:String(a.per_mode),Period:"0",PlusMinus:"N",Rank:"N",Conference:"",Division:"",GameScope:"",GameSegment:"",Location:"",Outcome:"",PORound:"",PlayerExperience:"",PlayerPosition:"",SeasonSegment:"",ShotClockRange:"",StarterBench:"",TeamID:"0",TwoWay:"",VsConference:"",VsDivision:""};
      if(!isTeam)Object.assign(params,{College:"",Country:"",DraftPick:"",DraftYear:"",Height:"",Weight:""});
      const results=await Promise.allSettled(requested.map(m=>query(endpoint,{...params,MeasureType:m},expected)));
      const warnings:string[]=[], sources:Dataset["sources"]=[], merged=new Map<string,Row>(), usedColumns=new Set<string>();
      const identity=new Set(["TEAM_ID","TEAM_NAME","TEAM_ABBREVIATION","PLAYER_ID","PLAYER_NAME","GP","W","L","W_PCT","MIN"]);
      for(let i=0;i<requested.length;i++){
        const m=requested[i],result=results[i];
        if(result.status==="rejected"){warnings.push(m+": "+errorMessage(result.reason));continue;}
        sources.push(source(endpoint,{...params,MeasureType:m},"NBA Stats "+m));
        const matching=result.value.filter(r=>teamMatches(r,teams)&&(!playerNames.size||playerNames.has(norm(r.PLAYER_NAME))));
        const groupColumns=[...new Set(matching.flatMap(r=>Object.keys(r)))].filter(k=>a.include_ranks||!k.endsWith("_RANK"));
        // Determine column names once per measure, not per row: an overlapping
        // field must have the same key even when its value happens to match.
        const mapping=new Map(groupColumns.map(k=>[k,usedColumns.has(k)&&!identity.has(k)?m.toUpperCase().replaceAll(" ","_")+"_"+k:k]));
        for(const k of mapping.values())usedColumns.add(k);
        const seen=new Set<string>();
        for(const r of matching) {
          const id=r[entity];if(id===null||id===undefined)throw Error("NBA result is missing "+entity+".");
          const key=isTeam?String(id):String(id)+":"+String(r.TEAM_ID??r.TEAM_ABBREVIATION??"");
          if(seen.has(key))throw Error("NBA result contains duplicate entity keys for "+m+".");
          seen.add(key);
          const out=merged.get(key)??{};
          for(const [k,column] of mapping)if(!(column in out))out[column]=r[k]??null;
          merged.set(key,out);
        }
      }
      if(!sources.length){
        if(isTeam){const fallback=await espnTeamFallback(a,common,teams,requested,warnings);if(fallback)return fallback;}
        return {ok:false,error:"No requested NBA stats dataset could be fetched.",warnings};
      }
      let rows=Array.from(merged.values());
      if(!isTeam&&typeof a.sort_by==="string"){
        if(!rows.some(r=>(a.sort_by as string) in r)) warnings.push("Requested sort column not found.");
        else rows.sort((aRow,bRow)=>{const x=aRow[String(a.sort_by)],y=bRow[String(a.sort_by)];if(x==null)return y==null?0:1;if(y==null)return -1;const d=typeof x==="number"&&typeof y==="number"?x-y:String(x).localeCompare(String(y));return a.descending===true?-d:d;});
      }
      return save("NBA "+(isTeam?"team":"player")+" stats — "+common.Season+" "+common.SeasonType+" · "+a.per_mode+(last?" · last "+last+" games":""),rows,sources,warnings,limit);
    }catch(e){return {ok:false,error:errorMessage(e)};}
  }
  function card(args:string) {
    const a=JSON.parse(args);const ds=datasets.get(a.dataset_id);
    if(!ds)throw Error("Dataset is not available in this turn.");
    const requested=strings(a.columns,250),columns=requested.length?requested:ds.columns;
    if(columns.some(c=>!ds.columns.includes(c)))throw Error("Unknown dataset column.");
    const indices=columns.map(c=>ds.columns.indexOf(c));
    if(columns.length>250)throw Error("Too many columns for one card.");
    const rows=ds.rows.map(r=>indices.map(i=>r[i]===null?"Not available":String(r[i])));
    const result={title:typeof a.title==="string"&&a.title.trim()?a.title.slice(0,150):ds.title.slice(0,150),body:[ds.title,...ds.warnings].join("\n"),sources:ds.sources,images:[],graph:null,table:{columns,rows}};
    // Existing Supabase JSONB check is <30k characters (includes separator whitespace).
    const size=()=>JSON.stringify(result).length + rows.length*(columns.length+2)+100;
    while (rows.length>1&&size()>24_000) rows.pop();
    if(rows.length<ds.rows.length)result.body+="\nCard size limit: showing "+rows.length+" of "+ds.rows.length+" retrieved rows.";
    if(size()>24_500)throw Error("Select fewer columns for the card.");
    return result;
  }
  return {run,card};
}
