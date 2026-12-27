// Only one account can be remembered in a browser. Store a non-exportable CryptoKey.
function device(mode,action){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('lifolio-unlock',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('keys')
    request.onerror=()=>reject(request.error)
    request.onsuccess=()=>{
      const db=request.result
      const tx=db.transaction('keys',mode)
      tx.onabort=()=>reject(tx.error)
      try{
        const op=action(tx.objectStore('keys'))
        tx.oncomplete=()=>resolve(op.result)
      }catch(error){reject(error)}
      db.close()
    }
  })
}
export function forget(){
  return device('readwrite',store=>store.clear())
}
export function remember(user,key){
  return device('readwrite',store=>store.put({
    id:user.id,wrapped:user.vault.wrapped,key,until:Date.now()+30*86400000
  },'current'))
}
export async function recalled(user){
  const entry=await device('readonly',store=>store.get('current'))
  if(entry?.id===user.id&&entry.wrapped===user.vault?.wrapped&&entry.until>Date.now())return entry.key
}
