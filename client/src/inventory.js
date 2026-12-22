export function linkedExpense(rows,item){
  return item.id==null?undefined:rows.find(r=>r.type==='Expense'&&r.belongingId===item.id)
}

export function saveItem(rows,item,mode,expenseId){
  const id=item.id??crypto.randomUUID()
  const old=linkedExpense(rows,item)
  const purchase=item.acquisition==='Purchased'
  const record={...item,id,price:purchase?item.price:null}
  let next=rows.filter(r=>r.id!==id)
  if(purchase&&(mode==='add'||mode==='existing')){
    const expense=mode==='existing'?rows.find(r=>r.type==='Expense'&&String(r.id)===expenseId):old
    if(mode==='existing'){
      if(old||!expense||expense.belongingId!=null)throw new Error('Choose an unlinked expense.')
      record.date=expense.date
      record.price=expense.amount
    }
    if(!Number.isSafeInteger(record.price)||record.price<=0)throw new Error('Enter the purchase price.')
    const linked={
      ...(expense||{id:crypto.randomUUID(),type:'Expense',category:'Shopping',title:item.title}),
      date:record.date,amount:record.price,belongingId:id
    }
    if(old&&old.title===rows.find(r=>r.id===id)?.title)linked.title=item.title
    next=expense?next.map(r=>r.id===expense.id?linked:r):[...next,linked]
  }else if(old){
    if(mode==='remove')next=next.filter(r=>r.id!==old.id)
    else if(mode==='keep')next=next.map(r=>r.id===old.id?{...r,belongingId:undefined}:r)
    else throw new Error('Choose what to do with the linked expense.')
  }
  return [...next,record]
}

export function removeItem(rows,id){
  return rows.filter(r=>r.id!==id).map(r=>r.belongingId===id?{...r,belongingId:undefined}:r)
}

export function updateRecord(rows,record){
  if(record.id==null)return [...rows,{...record,id:crypto.randomUUID()}]
  return rows.map(r=>{
    if(r.id===record.id)return record
    if(record.type==='Expense'&&r.type==='Belonging'&&r.id===record.belongingId){
      return {...r,date:record.date,price:record.amount}
    }
    return r
  })
}
