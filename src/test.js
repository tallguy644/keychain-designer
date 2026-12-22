const fs=require('fs'), opentype=require('opentype.js'), K=require('./keycore.js');
const fonts={poppins:'@fontsource/poppins/files/poppins-latin-700-normal.woff',pacifico:'@fontsource/pacifico/files/pacifico-latin-400-normal.woff',bebas:'@fontsource/bebas-neue/files/bebas-neue-latin-400-normal.woff',lobster:'@fontsource/lobster/files/lobster-latin-400-normal.woff',fredoka:'@fontsource/fredoka/files/fredoka-latin-700-normal.woff',righteous:'@fontsource/righteous/files/righteous-latin-400-normal.woff',anton:'@fontsource/anton/files/anton-latin-400-normal.woff'};
const col={base:{hex:'#7B2FBE',slot:3},letters:{hex:'#FF69B4',slot:1},outline:{hex:'#FFFFFF',slot:4}};
const cases=[['poppins',{text:'Kesha'}],['pacifico',{text:'Jada',outline:'raised',ring:'right'}],['bebas',{text:'1SLW302',shape:'rect',ring:'top'}],['lobster',{text:"Kea'Anna",letters:'flush'}],['fredoka',{text:'Tilley',outline:'none'}],['righteous',{text:'Tom',shape:'rect',letters:'flush',outline:'raised'}],['anton',{text:'TJ',ring:'none'}],['poppins',{text:'Tilley',shape:'rect',outline:'none',letters:'flush'}]];
cases.forEach(([f,o],i)=>{const font=opentype.parse(fs.readFileSync('node_modules/'+fonts[f]).buffer);
 const t0=Date.now(); const r=K.buildTag(font,o); const ms=Date.now()-t0;
 fs.writeFileSync(`t${i}.3mf`,K.make3MF([{name:o.text,result:r}],col));
 console.log(i,f,o.text,r.size.map(v=>v.toFixed(1)).join('x'),ms+'ms',r.warnings.join(' '));});
// multi
const font=opentype.parse(fs.readFileSync('node_modules/'+fonts.poppins).buffer);
fs.writeFileSync('multi.3mf',K.make3MF(['Tilley','1SLWDZL','Kesha'].map(n=>({name:n,result:K.buildTag(font,{text:n})})),col));
