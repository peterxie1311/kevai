import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp,rm } from "node:fs/promises";
import path from "node:path";
import { Window } from "happy-dom";
import { build } from "esbuild";
const window=new Window({url:"https://kevai.test"});
for(const key of ["window","document","HTMLElement","Node","MutationObserver","Event"])globalThis[key]=key==="window"?window:window[key];
Object.defineProperty(globalThis,"navigator",{value:window.navigator,configurable:true});
globalThis.IS_REACT_ACT_ENVIRONMENT=true;
const React=await import("react");
const {render,fireEvent,cleanup}=await import("@testing-library/react");
const dir=await mkdtemp(path.resolve("tests/.sort-test-"));
try{
  await build({entryPoints:["src/components/InformationCard.tsx"],bundle:true,platform:"node",format:"esm",packages:"external",outfile:path.join(dir,"card.mjs")});
  const {default:Card}=await import(path.join(dir,"card.mjs"));
  test("sortable table toggles numeric ascending and descending, missing last, then sorts names",()=>{
    const view=render(React.createElement(Card,{title:"Stats",table:{columns:[{key:"name",label:"Team"},{key:"pts",label:"PTS"}],rows:[{name:"C",pts:"Not available"},{name:"B",pts:"100"},{name:"A",pts:"9"}]}}));
    const names=()=>Array.from(view.container.querySelectorAll("tbody tr")).map(row=>row.cells[0].textContent);
    fireEvent.click(view.getByRole("button",{name:"Sort by PTS"}));assert.deepEqual(names(),["A","B","C"]);
    fireEvent.click(view.getByRole("button",{name:"Sort by PTS"}));assert.deepEqual(names(),["B","A","C"]);
    fireEvent.click(view.getByRole("button",{name:"Sort by Team"}));assert.deepEqual(names(),["A","B","C"]);
    cleanup();
  });
}finally{await rm(dir,{recursive:true,force:true});}
