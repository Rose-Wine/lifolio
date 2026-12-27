const utf8=new TextEncoder()
const random=size=>crypto.getRandomValues(new Uint8Array(size))
function encode(bytes){
  let binary=''
  for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192))
  return btoa(binary)
}
const decode=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0))
const aes=bytes=>crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt'])
const params=(iv,context)=>({name:'AES-GCM',iv,additionalData:utf8.encode(JSON.stringify(['lifolio-v1',...context]))})

export async function seal(key,context,value){
  const iv=random(12)
  const bytes=await crypto.subtle.encrypt(params(iv,context),key,utf8.encode(JSON.stringify(value)))
  return encode(iv)+encode(new Uint8Array(bytes))
}
export async function unseal(key,context,box){
  const data=await crypto.subtle.decrypt(params(decode(box.slice(0,16)),context),key,decode(box.slice(16)))
  return JSON.parse(new TextDecoder().decode(data))
}

async function derive(passphrase,salt){
  const source=await crypto.subtle.importKey('raw',utf8.encode(passphrase),'PBKDF2',false,['deriveKey'])
  return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt:decode(salt),iterations:600000},
    source,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
}


// The random journal key has two independent wrappers. Neither secret leaves this browser.
// This credential is independent of the random salt used for journal encryption.
export async function loginCredential(email,password){
  const source=await crypto.subtle.importKey('raw',utf8.encode(password),'PBKDF2',false,['deriveBits'])
  const salt=utf8.encode('lifolio-login-v2:'+email.trim().toLowerCase())
  return encode(new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},source,256)))
}
export async function recoveryProof(recovery){
  return encode(new Uint8Array(await crypto.subtle.digest('SHA-256',utf8.encode('lifolio-recovery:'+recovery.trim()))))
}
export async function createVault(id,passphrase,raw=random(32)){
  if(passphrase.length<15)throw new Error('Use at least 15 characters.')
  const salt=encode(random(16))
  const recovery=encode(random(32))
  const wrapped=await seal(await derive(passphrase,salt),[id,'passphrase'],encode(raw))
  const backup=await seal(await aes(decode(recovery)),[id,'backup'],encode(raw))
  return {vault:{format:1,salt,wrapped,backup},recovery,key:await aes(raw)}
}
async function unwrap(id,vault,secret,backup){
  if(vault.format!==1)throw new Error('Update Lifolio to open this journal.')
  const wrapper=backup?await aes(decode(secret.trim())):await derive(secret,vault.salt)
  const raw=await unseal(wrapper,[id,backup?'backup':'passphrase'],backup?vault.backup:vault.wrapped)
  return decode(raw)
}
export async function unlock(id,vault,secret,backup=false){
  return aes(await unwrap(id,vault,secret,backup))
}
export async function rewrap(id,vault,secret,backup,password){
  return createVault(id,password,await unwrap(id,vault,secret,backup))
}

let active
export function activateKey(id,key){active={id,key}}
export function lock(){active=null}
export function journalKey(id){
  if(!active?.key||active.id!==id)throw new Error('Unlock this journal before continuing.')
  return active.key
}

const privateFields=['title','notes','text','category','giver','filename','unit','bedtime','wake','steps']
export async function protect(id,type,value){
  const fields={},stored={...value}
  if(type==='Steps'&&value.phoneSteps){
    fields.phoneSteps=true
    delete stored.phoneSteps
  }
  for(const name of privateFields){
    if(value[name]===undefined)continue
    fields[name]=value[name]
    stored[name]='*'
  }
  stored.sealed=await seal(journalKey(id),[id,type,value.id],fields)
  return stored
}
export async function reveal(id,row){
  const {sealed,...stored}=row
  const fields=await unseal(journalKey(id),[id,row.type,row.id],sealed)
  return {...stored,...fields}
}

const profileFields=['motto','bio','location','occupation','interests']
export async function protectProfile(id,fields,key=journalKey(id)){
  const stored={name:fields.name,photo:fields.photo}
  const privateData={}
  for(const name of profileFields){
    privateData[name]=fields[name]??''
    stored[name]=''
  }
  stored.privateProfile=await seal(key,[id,'profile'],privateData)
  return stored
}
export async function revealProfile(user,key){
  return {...user,...await unseal(key,[user.id,'profile'],user.privateProfile)}
}
