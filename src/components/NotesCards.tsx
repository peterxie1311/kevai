import { useEffect, useRef, useState, type PointerEvent } from "react";
import { supabase } from "../services/auth";
import HtmlCard from "./HtmlCard";
import InformationCard from "./InformationCard";
type Point = [number, number];
type Stroke = { points: Point[]; color: string; width: number };
type Note = { id: string; title: string; body: string; markup: string; css: string; strokes: Stroke[] };
const blank = () => ({ id: "", title: "Game notes", body: "", markup: "", css: "", strokes: [] as Stroke[] });
export default function NotesCards({gameKey}: {gameKey:string}) {
 const [notes,setNotes]=useState<Note[]>([]);
 const [draft,setDraft]=useState<Note|null>(null);
 const [tab,setTab]=useState<"text"|"draw"|"html">("text");
 const [color,setColor]=useState("#416349");
 const [width,setWidth]=useState(4);
 const [eraser,setEraser]=useState(false);
 const [undo,setUndo]=useState<Stroke[][]>([]);
 const [busy,setBusy]=useState(false);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const active=useRef<number|null>(null);
 const [deleteId,setDeleteId]=useState<string|null>(null);
 useEffect(()=>{let alive=true; setLoading(true);setError("");setDraft(null);setNotes([]);void supabase.from("user_game_notes").select("id,title,body,markup,css,strokes").eq("game_key",gameKey).order("updated_at").then(({data,error})=>{if(!alive)return;if(error)setError(error.message);else setNotes((data||[]) as Note[]);setLoading(false);});return()=>{alive=false;};},[gameKey]);
 function edit(note:Note){setDraft(note);setUndo([]);setTab("text");setError("");}
 function patch(value:Partial<Note>){setDraft(d=>d?{...d,...value}:d);}
 async function save(){if(!draft||busy)return;setBusy(true);setError("");try{const {id,...fields}=draft;const payload={...fields,title:fields.title.trim()||"Game notes",game_key:gameKey,updated_at:new Date().toISOString()};const query=id?supabase.from("user_game_notes").update(payload).eq("id",id):supabase.from("user_game_notes").insert(payload);const {data,error}=await query.select("id,title,body,markup,css,strokes").single();if(error)throw error;setNotes(n=>[...n.filter(x=>x.id!==data.id),data as Note]);setDraft(null);}catch(e){setError(e instanceof Error?e.message:"Could not save notes.");}finally{setBusy(false);}}
 async function remove(){if(!deleteId||busy)return;setBusy(true);setError("");try{const {data,error}=await supabase.from("user_game_notes").delete().eq("id",deleteId).select("id");if(error||!data?.length)throw new Error("Could not delete note.");setNotes(n=>n.filter(x=>x.id!==deleteId));setDeleteId(null);}catch(e){setError(e instanceof Error?e.message:"Could not delete note.");}finally{setBusy(false);}}
 function point(e:PointerEvent<SVGSVGElement>):Point{const r=e.currentTarget.getBoundingClientRect();return [(e.clientX-r.left)*800/r.width,(e.clientY-r.top)*450/r.height];}
 function erase(p:Point,strokes:Stroke[]){return strokes.filter(s=>!s.points.some(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<Math.max(16,width*2)));}
 function down(e:PointerEvent<SVGSVGElement>){if(!draft||busy||active.current!==null||e.button!==0)return;e.preventDefault();active.current=e.pointerId;e.currentTarget.setPointerCapture(e.pointerId);setUndo(u=>[...u.slice(-29),draft.strokes]);const p=point(e);patch({strokes:eraser?erase(p,draft.strokes):[...draft.strokes,{points:[p,p],color,width}]});}
 function move(e:PointerEvent<SVGSVGElement>){if(active.current!==e.pointerId)return;const p=point(e);setDraft(d=>{if(!d)return d;if(eraser)return {...d,strokes:erase(p,d.strokes)};const last=d.strokes.at(-1);return last?{...d,strokes:[...d.strokes.slice(0,-1),{...last,points:[...last.points,p]}]}:d;});}
 function end(e:PointerEvent<SVGSVGElement>){if(active.current===e.pointerId)active.current=null;}
 function drawing(strokes:Stroke[],editable=false){return <svg className="notes-drawing" viewBox="0 0 800 450" aria-label="Notes drawing" style={{touchAction:editable?"none":"auto"}} onPointerDown={editable?down:undefined} onPointerMove={editable?move:undefined} onPointerUp={end} onPointerCancel={end} onLostPointerCapture={end}>{strokes.map((s,i)=><polyline key={i} points={s.points.map(p=>p.join(",")).join(" ")} fill="none" stroke={s.color} strokeWidth={s.width} strokeLinecap="round" strokeLinejoin="round"/>)}</svg>;}
 return <>
 <div className="notes-toolbar"><button type="button" className="secondary" disabled={!!draft||loading||busy} onClick={()=>edit(blank())}>＋ Notes card</button>{loading&&<small>Loading notes…</small>}{error&&<p role="alert">{error}</p>}</div>
 {draft&&<InformationCard title="Edit notes"><fieldset disabled={busy} className="notes-editor">
 <label>Card title<input value={draft.title} onChange={e=>patch({title:e.target.value})}/></label>
 <div className="notes-toolbar">{(["text","draw","html"] as const).map(t=><button type="button" className="secondary" aria-pressed={tab===t} key={t} onClick={()=>setTab(t)}>{t==="html"?"HTML":t==="draw"?"Draw":"Text"}</button>)}</div>
 {tab==="text"&&<textarea aria-label="Game notes" rows={7} value={draft.body} onChange={e=>patch({body:e.target.value})} placeholder="Write your game notes…"/>}
 {tab==="draw"&&<><div className="notes-toolbar"><input aria-label="Pen colour" type="color" value={color} onChange={e=>{setColor(e.target.value);setEraser(false);}}/><label>Width <input type="range" min={1} max={24} value={width} onChange={e=>setWidth(Number(e.target.value))}/></label><button type="button" className="secondary" aria-pressed={eraser} onClick={()=>setEraser(v=>!v)}>{eraser?"Eraser on":"Eraser"}</button><button type="button" className="secondary" disabled={!undo.length} onClick={()=>{patch({strokes:undo[undo.length-1]});setUndo(u=>u.slice(0,-1));}}>Undo</button><button type="button" className="secondary" onClick={()=>{setUndo(u=>[...u,draft.strokes]);patch({strokes:[]});}}>Clear</button></div>{drawing(draft.strokes,true)}</>}
 {tab==="html"&&<><label>HTML<textarea rows={6} value={draft.markup} onChange={e=>patch({markup:e.target.value})}/></label><label>CSS<textarea rows={4} value={draft.css} onChange={e=>patch({css:e.target.value})}/></label><HtmlCard title="HTML preview" content={{markup:draft.markup,css:draft.css,height:300}}/></>}
 <div className="notes-toolbar"><button type="button" className="secondary" onClick={()=>setDraft(null)}>Cancel</button><button type="button" className="secondary" onClick={()=>void save()}>{busy?"Saving…":"Save notes"}</button></div>
 </fieldset></InformationCard>}
 {notes.map(n=><InformationCard key={n.id} title={n.title}><div className="notes-toolbar"><button type="button" className="secondary" disabled={!!draft||busy} onClick={()=>edit(n)}>Edit</button><button type="button" className="secondary" disabled={busy||!!draft} onClick={()=>setDeleteId(n.id)}>Delete</button></div>{deleteId===n.id&&<div role="alert"><p>Delete this notes card permanently?</p><button type="button" disabled={busy} onClick={()=>void remove()}>Delete notes</button> <button type="button" disabled={busy} onClick={()=>setDeleteId(null)}>Cancel</button></div>}{n.body&&<p className="card-body">{n.body}</p>}{n.strokes.length>0&&drawing(n.strokes)}{n.markup&&<HtmlCard title={n.title} content={{markup:n.markup,css:n.css,height:300}}/>}</InformationCard>)}
 </>;
}
