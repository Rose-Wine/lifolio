import {loginCredential,createVault,rewrap,unlock,recoveryProof,protectProfile,revealProfile} from './vault.js'

export async function prepare(user,password,oldSecret,backup=false){
  if(user.vault?.unified)return {user,key:await unlock(user.id,user.vault,password)}
  if(user.vault&&!oldSecret)return {user}
  const created=user.vault?await rewrap(user.id,user.vault,oldSecret,backup,password):await createVault(user.id,password)
  const profile=user.vault?await revealProfile(user,created.key):user
  const response=await fetch('/api/vault',{
    method:'POST',headers:{'Content-Type':'application/json','X-Account':user.id,'X-Lifolio':'1'},
    body:JSON.stringify({vault:created.vault,profile:await protectProfile(user.id,profile,created.key),
      proof:await recoveryProof(created.recovery),credential:await loginCredential(user.email,password)})
  })
  if(!response.ok)throw new Error(response.status===401?'Check your login password.':'Could not confirm setup. Reconnect and sign in again.')
  return {user:(await response.json()).user,key:created.key,recovery:created.recovery}
}

export async function signIn(request,mode,fields,remember,legacy){
  const {email,password,name,recovery}=fields
  const credential=await loginCredential(email,password)
  if(mode==='recover'){
    const proof=await recoveryProof(recovery)
    const account=await request('recover',{email,proof})
    const next=await rewrap(account.id,account.vault,recovery,true,password)
    const user=await request('reset',{email,proof,credential,remember,vault:next.vault,nextProof:await recoveryProof(next.recovery)})
    return {user,key:next.key,recovery:next.recovery,remember}
  }
  const user=await request(mode,{email,password:credential,remember,...(name?{name}:{}),...(legacy?{legacy:password}:{})})
  return {...await prepare(user,password),remember}
}
