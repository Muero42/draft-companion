export function newsDocument(){
 const element=()=>({children:[],style:{},textContent:'',append(...nodes){this.children.push(...nodes);},replaceChildren(){this.children=[];}});
 const document={createElement:element,createTextNode:textContent=>({textContent}),getElementById:()=>({parentElement:{after(panel){document.panel=panel;}}})};
 return document;
}
export function displayed(node){return [node.textContent,...(node.children||[]).map(displayed)].join(' ');}
