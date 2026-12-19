import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
const { indexPdfPage, findInPdfPage, createPdfFinder, markedPdfText, fittedPdfWidth, readPdfOutline } =
  await import(pathToFileURL(join(process.env.KIN_TEST_BUILD, 'bookSearch.mjs')).href);
const documentOf = (pages, onPage=()=>{}) => ({numPages: pages.length, async getPage(page) {
  onPage(page); return { async getTextContent(){ return {items:pages[page-1]}; } };
}});

test('find preserves style-split words, joins lines, keeps exact original item offsets', () => {
  const idx = indexPdfPage([{str:'A '},{str:'mar'},{str:'gin',hasEOL:true},{str:'note.'},{str:' Another margin note.'}]);
  const hits = findInPdfPage(idx,'MARGIN   note.',7,80);
  assert.deepEqual(hits.map(h=>[h.page,h.parts]),[
    [7,[{itemIndex:1,start:0,end:3},{itemIndex:2,start:0,end:3},{itemIndex:3,start:0,end:5}]],
    [7,[{itemIndex:4,start:9,end:21}]]
  ]);
});
test('control characters in a query are literal, and book text is never inserted as markup', () => {
  const idx = indexPdfPage([{str:'A [1] + B; A 1 B'}]);
  assert.equal(findInPdfPage(idx,'[1] +',1,80).length,1);
  assert.equal(markedPdfText('A < B & C',{itemIndex:0,start:2,end:3}), 'A <mark class="kin-pdf-hit">&lt;</mark> B &amp; C');
});
test('find orders results, caches within this document, and caps work once full',async()=>{
  const requested = [];
  const find = createPdfFinder(documentOf([[{str:'x '.repeat(90)}],[{str:'second page'}]],p=>requested.push(p)));
  assert.equal((await find('x')).length,80);
  assert.deepEqual(requested,[1]);
  assert.equal((await find('SECOND'))[0].page,2);
  assert.deepEqual(requested,[1,2]);
  assert.equal((await find('absent')).length,0);
  assert.deepEqual(requested,[1,2]);
});
test('image-only, genuinely absent and cancelled searches are different',async()=>{
  await assert.rejects(createPdfFinder(documentOf([[],[{str:'  '}]]))('ink'),/no searchable text/);
  const ac=new AbortController(); const seen=[];
  const find=createPdfFinder(documentOf([[{str:'first'}],[{str:'target'}]], p=>{seen.push(p);ac.abort();}));
  await assert.rejects(find('target',ac.signal),{name:'AbortError'});
  assert.deepEqual(seen,[1]);
});
test('fit page respects both axes for portrait, landscape and folded spreads',()=>{
  assert.equal(fittedPdfWidth(350,650,1.5),350);
  assert.equal(fittedPdfWidth(900,400,.66),264);
});
test('outline resolves local destinations, excludes missing/outside destinations and retains hierarchy',async()=>{
  const doc={numPages:7, async getOutline(){return [
    {title:'Part one',dest:'intro',items:[{title:'Study',dest:[2]}]},
    {title:'Companion site',url:'https://example.com'},{title:'Missing',dest:'broken'},
    {title:'Past the end',dest:[90]}];},
    async getDestination(id){return id==='intro'?[{num:5,gen:0}]:null;}, async getPageIndex(){return 1;}};
  assert.deepEqual(await readPdfOutline(doc),[
    {title:'Part one',page:2,depth:0},{title:'Study',page:3,depth:1}
  ]);
});
