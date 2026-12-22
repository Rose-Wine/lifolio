import React,{useState} from 'react'
import {Plus,Package,Trash2,ChevronRight,Wallet} from 'lucide-react'
import {Keepsake} from './Journey'
import {linkedExpense,saveItem,removeItem} from './inventory'
import {money,pretty} from './data'
import './belongings.css'

const dateLabel=date=>pretty(date,{month:'short',day:'numeric',year:'numeric'})
const kinds=['Purchased','Gift','Other']

export function Belongings({rows,edit,add,today}){
  const [query,setQuery]=useState('')
  const [kind,setKind]=useState('All')
  const items=rows.filter(r=>r.type==='Belonging')
  const visible=items.filter(r=>(kind==='All'||r.acquisition===kind)&&
    [r.title,r.category,r.notes,r.giver,r.date].join(' ').toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b)=>b.date.localeCompare(a.date))
  return <section className="inventory">
    <div className="line"><h2><Package/>{items.length} {items.length===1?'item':'items'}</h2>
      <button className="primary" onClick={()=>add('Belonging',today)}><Plus size={16}/>Add item</button>
    </div>
    {items.length===0?<div className="blankShelf"><Package/><h2>What do I own?</h2>
      <p>Keep track of when I got something, what I paid, or who gave it to me.</p>
      <button className="link" onClick={()=>add('Belonging',today)}>Add my first item</button>
    </div>:<>
      <div className="inventoryFilters">
        <input type="search" aria-label="Find a belonging" placeholder="Search items, categories or names" value={query} onChange={e=>setQuery(e.target.value)}/>
        <select aria-label="How acquired" value={kind} onChange={e=>setKind(e.target.value)}>
          <option value="All">All items</option>{kinds.map(k=><option key={k}>{k}</option>)}
        </select>
      </div>
      {!visible.length&&<p>No matching items.</p>}
      {visible.map(item=><button className="row itemRow" key={item.id} onClick={()=>edit(item)}>
        <div className="print"><Keepsake item={item}/></div>
        <span className="fill">{item.title}<small>{item.category} · {dateLabel(item.date)}</small>
          {item.warranty&&<small>Warranty until {dateLabel(item.warranty)}</small>}
        </span>
        <span className="itemPrice">{item.acquisition==='Purchased'&&item.price!=null?money(item.price):item.acquisition}
          {item.acquisition==='Purchased'&&<small>{linkedExpense(rows,item)?'In Expenses':'Not in Expenses'}</small>}
          {item.acquisition==='Gift'&&item.giver&&<small>From {item.giver}</small>}
        </span><ChevronRight size={16}/>
      </button>)}
    </>}
  </section>
}

export function ItemEditor({item,rows,today,commit}){
  const linked=linkedExpense(rows,item)
  const [kind,setKind]=useState(item.acquisition||'Purchased')
  const [mode,setMode]=useState(linked||item.id==null||item.acquisition!=='Purchased'?'add':'skip')
  const [date,setDate]=useState(item.date>today?today:item.date)
  const [price,setPrice]=useState(item.price!=null?item.price/100:'')
  const [expenseId,setExpenseId]=useState('')
  const [detach,setDetach]=useState(false)
  const [error,setError]=useState('')
  const [busy,setBusy]=useState(false)
  const purchased=kind==='Purchased'
  const selecting=purchased&&mode==='existing'
  const available=rows.filter(r=>r.type==='Expense'&&r.belongingId==null&&r.date<=today).sort((a,b)=>b.date.localeCompare(a.date))
  const selected=available.find(r=>String(r.id)===expenseId)
  const cents=price===''?null:Math.round(Number(price)*100)
  const matches=available.filter(r=>r.date===date&&r.amount===cents)
  function changeKind(next){
    setKind(next)
    setMode(next==='Purchased'?'add':linked?'':'skip')
  }
  async function submit(e){
    e.preventDefault()
    const data=new FormData(e.currentTarget)
    const file=data.get('image')
    const record={...item,title:data.get('title').trim(),category:data.get('category').trim(),acquisition:kind,
      date,price:cents,giver:data.get('giver')?.trim(),notes:data.get('notes'),warranty:data.get('warranty')}
    if(file.size&&!['image/jpeg','image/png','image/webp'].includes(file.type)){setError('Choose a JPEG, PNG or WebP photo.');return}
    if(mode==='add'&&matches.length&&!linked&&!confirm('An expense with the same price and date already exists. Create a separate expense? Cancel to link the existing one instead.'))return
    if(mode==='remove'&&!confirm('Remove the linked expense from spending totals?'))return
    setBusy(true)
    try{
      if(detach){delete record.fileKey;delete record.filename}
      if(file.size){record.fileKey=crypto.randomUUID();record.filename=file.name}
      const next=saveItem(rows,record,mode,expenseId)
      await commit(next,file.size?new Map([[record.fileKey,file]]):undefined)
    }catch(err){setError(err.message||'Unable to save this item.')}
    finally{setBusy(false)}
  }
  async function discard(){
    if(!confirm('Delete this belonging?'+(linked?' Its expense will stay in your spending history.':'')))return
    try{
      setBusy(true)
      await commit(removeItem(rows,item.id))
    }finally{setBusy(false)}
  }
  return <form onSubmit={submit} className="itemForm">
    <label>Item name<input name="title" autoFocus required pattern=".*\S.*" maxLength={120} placeholder="Laptop, book, watch…" defaultValue={item.title}/></label>
    <div className="line">
      <label>Category<input name="category" required pattern=".*\S.*" maxLength={60} placeholder="Electronics" defaultValue={item.category}/></label>
      <label>How I got it<select value={kind} onChange={e=>changeKind(e.target.value)}>{kinds.map(k=><option key={k}>{k}</option>)}</select></label>
    </div>
    <div className="line">
      <label>{purchased?'Purchase date':'Date received'}<input type="date" required max={today} value={selecting&&selected?selected.date:date} disabled={selecting} onChange={e=>setDate(e.target.value)}/></label>
      {purchased&&<label>Price in MMK<input type="number" step="0.01" min="0" max="9999999999" required={mode==='add'} disabled={selecting} value={selecting&&selected?selected.amount/100:price} onChange={e=>setPrice(e.target.value)}/></label>}
      {kind==='Gift'&&<label>Gift from<input name="giver" maxLength={80} defaultValue={item.giver}/></label>}
    </div>
    {(purchased||linked)?<div className="expenseChoice">
      <label><Wallet size={16}/> Expenses
        <select required value={mode} onChange={e=>setMode(e.target.value)}>
          {purchased&&<option value="add">{linked?'Update linked expense':'Add to Expenses'}</option>}
          {!linked&&available.length>0&&<option value="existing">Link an existing expense</option>}
          {!linked&&<option value="skip">Keep out of Expenses</option>}
          {linked&&!purchased&&<option value="">Choose what to do with the old expense</option>}
          {linked&&<option value="keep">Unlink and keep the expense</option>}
          {linked&&<option value="remove">Unlink and delete the expense</option>}
        </select>
      </label>
      {selecting&&<label>Existing expense<select required value={expenseId} onChange={e=>setExpenseId(e.target.value)}>
        <option value="">Choose a purchase</option>
        {available.map(r=><option key={r.id} value={r.id}>{dateLabel(r.date)} · {r.title} · {money(r.amount)}</option>)}
      </select></label>}
      {mode==='add'&&<small>{linked?'Price and date stay in sync with “'+linked.title+'”.':'Creates one Shopping expense on the purchase date.'}</small>}
      {mode==='add'&&!linked&&matches.length>0&&<button type="button" className="link" onClick={()=>{setMode('existing');setExpenseId(String(matches[0].id))}}>Same price and date · Link “{matches[0].title}” instead</button>}
    </div>:<small>No expense will be added.</small>}
    <label>Description<textarea rows={2} name="notes" defaultValue={item.notes}/></label>
    <details open={!!item.fileKey||!!item.warranty}><summary>Photo &amp; warranty</summary>
      {item.fileKey&&!detach&&<div className="line fileRow"><Keepsake item={item} link/><button type="button" className="danger" onClick={()=>setDetach(true)}>Remove photo</button></div>}
      <label>Photo (up to 10 MB)<input type="file" name="image" accept="image/jpeg,image/png,image/webp"/></label>
      <label>Warranty ends<input type="date" name="warranty" defaultValue={item.warranty}/></label>
    </details>
    {error&&<p role="alert">{error}</p>}
    <div className="line"><button disabled={busy} className="primary">Save item</button>
      {item.id!=null&&<button disabled={busy} type="button" className="danger" onClick={discard}><Trash2 size={16}/>Delete</button>}
    </div>
  </form>
}
