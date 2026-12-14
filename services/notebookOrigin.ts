import {notebookHref} from './workspaceNavigation'
const uuid='[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}'
const format=new RegExp('^#lotto=('+uuid+')/((?:op:)?'+uuid+')$','i')
export function lotTarget(hash:string){
  const found=hash.match(format)
  return found?{dispatch:found[1],key:found[2]}:null
}
export function lotPath(garden:string,year:number,dispatch:string,key:string){
  const hash='#lotto='+dispatch+'/'+key
  if(!lotTarget(hash))throw Error('Riferimento non valido')
  return notebookHref({garden,year,tab:'Rintracciabilità',detail:'partite'})+hash
}
