import test from 'node:test'
import assert from 'node:assert/strict'
import {linkedExpense,saveItem,removeItem,updateRecord} from '../src/inventory.js'
import {reportRange,summarize} from '../src/reportData.js'

const item={type:'Belonging',acquisition:'Purchased',date:'2026-12-15',title:'Desk',price:145099}
const spent=rows=>summarize({rows,targets:{},reflections:{}},reportRange(item.date,false)).spent

test('Purchases count once and edits work from both sides',()=>{
  let rows=saveItem([],item,'add')
  assert.equal(spent(rows),145099)
  const saved=rows.find(r=>r.type==='Belonging')
  const id=linkedExpense(rows,saved).id
  rows=saveItem(rows,{...saved,price:9999},'add')
  assert.equal(spent(rows),9999)
  assert.equal(linkedExpense(rows,saved).id,id)
  rows=updateRecord(rows,{...linkedExpense(rows,saved),date:'2026-11-02',amount:15000})
  assert.equal(spent(rows),0)
  assert.equal(rows.find(r=>r.id===saved.id).price,15000)
  assert.equal(rows.find(r=>r.id===saved.id).date,'2026-11-02')
})

test('Gifts, other items and excluded purchases do not create expenses',()=>{
  for(const acquisition of ['Gift','Other','Purchased']){
    const rows=saveItem([],{...item,acquisition},acquisition==='Purchased'?'skip':'add')
    assert.equal(spent(rows),0)
    assert.equal(rows.length,1)
  }
})

test('Linking an existing purchase uses its price and prevents reuse',()=>{
  const expense={type:'Expense',id:0,title:'Furniture',amount:8500,date:item.date,category:'Home'}
  const rows=saveItem([expense],item,'existing','0')
  assert.equal(spent(rows),8500)
  assert.equal(rows[1].price,8500)
  assert.throws(()=>saveItem(rows,item,'existing','0'))
  assert.deepEqual(removeItem(rows,rows[1].id),[{...expense,belongingId:undefined}])
  const gift={...rows[1],acquisition:'Gift'}
  assert.equal(spent(saveItem(rows,gift,'remove')),0)
  assert.equal(spent(saveItem(rows,gift,'keep')),8500)
})
