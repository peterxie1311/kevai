import type { CardData } from "../types/informationCards";

// Treat all generated content as hostile. The CSP is parsed before any model content.
export function htmlCardDocument(content: NonNullable<CardData["html"]>) {
  const template = document.createElement("template");
  template.innerHTML = content.markup;
  const doc = template.content;
  doc.querySelectorAll("template, script, iframe, frame, object, embed, meta, base, link, form, area, foreignObject, animate, set, animateMotion, animateTransform").forEach(node => node.remove());
  for (const anchor of Array.from(doc.querySelectorAll("a"))) {
    const label = document.createElement("span");
    label.className = anchor.className;
    label.style.fontWeight = "700";
    label.style.display = "inline-block";
    label.style.marginBottom = "8px";
    label.append(...Array.from(anchor.childNodes));
    anchor.replaceWith(label);
  }
  for (const node of Array.from(doc.querySelectorAll("*"))) {
    for (const attr of Array.from<Attr>(node.attributes)) {
      if (/^on/i.test(attr.name) || /^(href|xlink:href|src|srcset|action|formaction|ping|poster|background|data)$/i.test(attr.name)) {
        if (node.tagName === "IMG" && attr.name === "src") {
          try {
            const url = new URL(attr.value);
            if (url.origin === "https://cdn.nba.com" && /^\/headshots\/nba\/(?:latest|[0-9]{4})\/[0-9]{2,4}x[0-9]{2,4}\/[0-9]+\.png$/.test(url.pathname) && !url.search && !url.hash) {
              node.setAttribute("referrerpolicy", "no-referrer");
              continue;
            }
          } catch { /* not an absolute URL */ }
        }
        if (attr.name === "src" && /^data:image\/(png|jpeg|gif|webp);base64,/i.test(attr.value)) continue;
        if (/^(href|xlink:href)$/i.test(attr.name) && attr.value.startsWith("#")) continue;
        node.removeAttribute(attr.name);
      }
    }
  }
  for (const table of Array.from(doc.querySelectorAll("table"))) {
    const wrapper = document.createElement("div");
    wrapper.style.cssText = "max-width:100%;overflow-x:auto;min-width:0;";
    table.before(wrapper);
    wrapper.append(table);
  }
  // Raw web citation tokens are not resolvable inside a sandboxed card.
  // Keep the separate card sources list intact.
  const walker = document.createTreeWalker(doc, NodeFilter.SHOW_TEXT);
  while (walker.nextNode()) {
    const node = walker.currentNode;
    node.nodeValue = (node.nodeValue || "").replace(/[\u0020\t]*\uE200cite\uE202turn\d+(?:search|news|view|fetch)\d+(?:\uE202turn\d+(?:search|news|view|fetch)\d+)*\uE201/g, "");
  }
  const markup = template.innerHTML;
  const css = content.css.replace(/<\/style/gi, "<\\/style");
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data: https://cdn.nba.com/headshots/nba/; script-src 'none'; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'"><meta name="viewport" content="width=device-width, initial-scale=1"><style>html{color-scheme:light dark}body{margin:0;padding:12px;font:14px system-ui,sans-serif;overflow-wrap:break-word}*{box-sizing:border-box}svg,img{max-width:100%}</style><style>${css}</style><style>
html,body{max-width:100%;overflow-x:auto;background:transparent!important;color-scheme:light dark}
body{min-width:0!important;width:auto!important;overflow-wrap:break-word!important}
body > *{max-width:100%!important;min-width:0!important}
img,svg,canvas{max-width:100%!important;height:auto}
table{table-layout:auto!important;width:100%!important;min-width: min(520px, 100vw)!important}
th,td{word-break:normal!important;overflow-wrap:normal!important;white-space:normal!important;min-width:70px}
@media(max-width:600px){body{padding:8px!important} table{min-width:520px!important}}
@media(prefers-color-scheme:dark){html,body{color:#e0eadc}}
</style></head><body>${markup}</body></html>`;
}
export default function HtmlCard({ title, content }: { title: string; content: NonNullable<CardData["html"]> }) {
  return <iframe title={title} sandbox="" referrerPolicy="no-referrer" srcDoc={htmlCardDocument(content)} style={{width:"100%",height:content.height,border:0,display:"block",background:"transparent"}} />;
}
