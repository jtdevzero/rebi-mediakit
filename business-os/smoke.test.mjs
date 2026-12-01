import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

const html=fs.readFileSync(new URL('./index.html',import.meta.url),'utf8');
const js=html.match(/<script>\s*([\s\S]*?)<\/script>/)?.[1];
const seed=JSON.parse(fs.readFileSync(new URL('./brands-seed.json',import.meta.url),'utf8'));

test('frontend script parses',()=>{assert.ok(js);assert.doesNotThrow(()=>new Function(js));});
test('brand research data remains complete and unique',()=>{
  assert.equal(seed.brands.length,335);
  assert.equal(new Set(seed.brands.map(x=>x.name.trim().toLocaleLowerCase('hu-HU'))).size,335);
});
test('CRM actions have their user interface targets',()=>{
  for(const id of ['dashboard','brands','contacts','pipeline','tasks','importFile','authGate','nav','editor'])assert.match(html,new RegExp('id="'+id+'"'));
  for(const token of ['contactsCSV','dealsCSV','tasksICS','brandStatus','brandSort','brandCount'])assert.ok(js.includes(token));
});
test('no client-side access PIN or server secret committed',()=>{
  const config=fs.readFileSync(new URL('./config.js',import.meta.url),'utf8');
  assert.doesNotMatch(config,/ACCESS_PIN\s*[:=]\s*['"]\d+/);
  assert.doesNotMatch(config,/service_role\s*[:=]\s*['"][^'"]+/);
});
