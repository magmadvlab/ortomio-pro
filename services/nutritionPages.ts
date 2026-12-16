// A count and a stable second sort prevent silent truncation at the API row limit.
export async function nutritionPages<T>(read:(start:number,end:number)=>PromiseLike<{data:T[]|null,error:unknown,count:number|null}>) {
  const rows:T[]=[]
  let expected:number|undefined
  do {
    const {data,error,count}=await read(rows.length,rows.length+499)
    if(error) throw error
    if(!data || count==null || (expected!=null && count!==expected) || (!data.length && count>rows.length))
      throw Error('Elenco incompleto. Ricarica i dati.')
    expected=count
    rows.push(...data)
  } while(rows.length<expected)
  const ids = rows.map(r=>(r as {id:string}).id)
  if(rows.length!==expected || new Set(ids).size!==rows.length) throw Error('Elenco cambiato. Ricarica i dati.')
  return rows
}
