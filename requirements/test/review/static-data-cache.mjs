// Cache original static report JSON only. Manual review RPCs never use this cache.
// Every caller projects the latest effective review and filter onto the raw data.
export function createReportDataCache(fetcher, {maxEntries=48,maxBytes=4*1024*1024}={}) {
  const entries=new Map();let bytes=0;
  const remove=key=>{const old=entries.get(key);if(old){bytes-=old.bytes;entries.delete(key);}};
  return async function read(input,init) {
    const url=new URL(typeof input==='string'||input instanceof URL?input:input.url,globalThis.location?.href);
    const key=url.origin+url.pathname;
    let slot=entries.get(key);
    if(slot){entries.delete(key);entries.set(key,slot);return slot.promise;}
    slot={bytes:0,promise:null};entries.set(key,slot);
    slot.promise=(async()=>{
      try {
        const response=await fetcher(input,init);
        if(!response.ok){if(entries.get(key)===slot)remove(key);return {response};}
        const text=await response.text(),value=JSON.parse(text);
        if(entries.get(key)===slot){
          slot.bytes=text.length*2;bytes+=slot.bytes;
          while(entries.size>maxEntries||bytes>maxBytes)remove(entries.keys().next().value);
        }
        return {value,headers:new Headers(response.headers),status:response.status,statusText:response.statusText};
      }catch(error){if(entries.get(key)===slot)remove(key);throw error;}
    })();
    return slot.promise;
  };
}
