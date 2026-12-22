export function key(d = new Date()) {
  return [d.getFullYear(), d.getMonth()+1, d.getDate()].map(n => String(n).padStart(2,'0')).join('-')
}
export const local = day => new Date(day+'T12:00:00')
export function shift(day, count) {
  const d = local(day)
  d.setDate(d.getDate()+count)
  return key(d)
}
export const pretty = (date, options = {weekday:'long', month:'long', day:'numeric',year:'numeric'}) =>
  local(date).toLocaleDateString('en-US',options)
export const money = minor => (minor/100).toLocaleString('en-US',{maximumFractionDigits:2})+' MMK'
export const clock = time => time ? new Date('2000-01-01T'+time).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit'}) : 'All day'
export const total = rows => rows.reduce((sum,r)=>sum+(r.amount || 0),0)
export function highlights(rows, date) {
  return rows.filter(r=>r.date===date && r.type==='Event' &&
    r.status==='Scheduled' && r.important!==false)
    .sort((a,b)=>(a.time||'').localeCompare(b.time||''))
}
export function sample(today) {
  const rows = [
    ['Task',0,'Morning walk','07:00','Completed'],
    ['Task',0,'Review lecture notes','09:30','Completed'],
    ['Task',0,'Finish project proposal','14:00','Pending'],
    ['Task',0,'Pick up groceries','17:30','Pending'],
    ['Task',0,'Read for 20 minutes','21:00','Pending'],
    ['Event',0,'Study group','16:00','Scheduled'],
    ['Event',1,'Coffee with Maya','10:30','Scheduled'],
    ['Event',3,'Photography workshop','14:00','Scheduled'],
    ['Expense',0,'Lunch at campus café','','',450000,'Food'],
    ['Expense',0,'Bus fare','','',50000,'Transport'],
    ['Expense',0,'Iced coffee','','',250000,'Food'],
    ['Expense',-1,'A new sketchbook','','',1200000,'Shopping'],
    ['Memory',-1,'A quiet afternoon at the bookstore','','',0,'','Found a little corner by the window and stayed until the rain stopped.'],
    ['Memory',-4,'First hike of the season','','',0,'','Reached the top just in time for sunrise.'],
    ['Memory',-7,'Dinner with old friends']
  ]
  return {name:'Yoon',currency:'MMK',targets:{[today.slice(0,7)]:30000000}, reflections:{},
    rows:rows.map(([type,offset,title,time,status,amount,category,notes],id)=>({type,date:shift(today,offset),title,time,status,amount,category,notes,id}))}
}

// The old form did not store whether an entry came from My Day or Profile.
// Keep ambiguous notes off the profile until their owner chooses a destination.
export function separateNotes(db){
  return {...db,rows:db.rows.map(r=>r.type==='Life note'?
    {...r,type:'Memory',needsReview:typeof r.id==='string'}:r)}
}

// Old preview records used numeric IDs. User-created records use UUIDs.
export function useKyatSamples(db){
  if(db.currency==='MMK')return db
  const seed=db.rows.find(r=>r.id===0&&r.type==='Task')?.date??
    db.rows.find(r=>[1,2,3,4,5,8,9,10].includes(r.id))?.date
  if(!seed)return {...db,currency:'MMK'}
  const defaults=sample(seed)
  const oldPrices=new Map([[8,85000],[9,15000],[10,45000],[11,180000]])
  const rows=db.rows.map(r=>{
    const original=defaults.rows[r.id]
    if(!oldPrices.has(r.id)||r.type!=='Expense'||r.amount!==oldPrices.get(r.id)||
       r.belongingId!=null||r.notes||r.date!==original.date||r.title!==original.title||
       r.category!==original.category)return r
    return {...r,amount:original.amount}
  })
  const month=seed.slice(0,7)
  const targets={...db.targets}
  if(targets[month]===3000000)targets[month]=defaults.targets[month]
  return {...db,rows,targets,currency:'MMK'}
}
