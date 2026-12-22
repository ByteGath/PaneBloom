// The draft stays in localStorage so old designs and portable builds keep working.
(() => {
  'use strict';
  const P=globalThis.PB;
  const key='panebloom.studio.document.v1';

  // IndexedDB serializes read/write transactions across tabs. Keep only a
  // revision and a digest there, never a second copy of the design.
  function revisions() {
    if (!globalThis.indexedDB) return null;
    const ready=new Promise((resolve,reject)=>{
      const request=indexedDB.open('panebloom.studio',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('revisions');
      request.onerror=request.onblocked=()=>reject(new Error('Cannot open draft revision store'));
      request.onsuccess=()=>{
        const db=request.result;
        db.onversionchange=()=>db.close();
        resolve(db);
      };
    });
    async function stamp(text) {
      if (text===null) return null;
      const bytes=new TextEncoder().encode(text);
      const digest=await crypto.subtle.digest('SHA-256',bytes);
      return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
    }
    async function read() {
      const db=await ready;
      return new Promise((resolve,reject)=>{
        const tx=db.transaction('revisions');
        const get=tx.objectStore('revisions').get(key);
        tx.oncomplete=()=>resolve(get.result?.version??0);
        tx.onabort=()=>reject(tx.error);
      });
    }
    async function write(version,previous,body,apply,repair=false) {
      const [db,from,to]=await Promise.all([ready,stamp(previous),stamp(body)]);
      return new Promise((resolve,reject)=>{
        const tx=db.transaction('revisions','readwrite');
        const table=tx.objectStore('revisions');
        const get=table.get(key);
        let result, rollback=false;
        get.onsuccess=()=>{
          const last=get.result;
          if ((last?.version??0)!==version) {result={kind:'changed'};return;}
          if (!repair && last && last.stamp!==from) {result={kind:'outdated'};return;}
          const put=table.put({version:version+1,stamp:to},key);
          put.onsuccess=()=>{
            result=apply();
            if (result?.kind!=='saved' && result?.kind!=='repaired') {
              rollback=true;
              tx.abort();
            }
          };
        };
        tx.oncomplete=()=>resolve(result);
        tx.onabort=()=>{
          // An IndexedDB abort cannot roll back a completed localStorage write.
          if (rollback) resolve(result);
          else if (result?.kind==='saved') resolve({kind:'uncertain',raw:previous});
          else reject(tx.error);
        };
      });
    }
    return {read,write};
  }

  P.createDraftStore=(storage=()=>localStorage,locks=()=>globalThis.navigator?.locks,clock=revisions)=>{
    function read() {
      try {return storage().getItem(key);}
      catch {return undefined;} // Access denied differs from a missing key (null).
    }
    function decode(raw) {
      if (typeof raw!=='string') return null;
      try {return P.parse(raw);}
      catch {return null;}
    }

    const first=read();
    const initial=decode(first);
    let expected=first??null;
    let baseline=initial?JSON.stringify(initial):null;
    let failure='',generation=0,outdatedRaw;
    let counter=null;
    try {if (first!==undefined) counter=clock();} catch {failure='blocked';}
    const revisionNow=()=>counter?Promise.resolve().then(()=>counter.read()).catch(()=>null):null;
    let revision=revisionNow();
    let queue=Promise.resolve();
    const cancel=()=>{generation++;};

    function check(body) {
      const raw=read();
      if (failure==='uncertain') return {kind:'uncertain',raw:outdatedRaw};
      if (raw===undefined) return {kind:'blocked'};
      if (failure==='blocked') return {kind:'blocked',raw};
      if (failure==='outdated' && raw===outdatedRaw) return {kind:'outdated',raw};
      if (raw!==expected || failure==='changed') return {kind:'changed',raw};
      if (raw!==null && baseline===null) return {kind:'unreadable',raw};
      if (baseline===body) return {kind:'saved',raw};
      return {kind:failure||'pending',raw};
    }
    const inspect=doc=>check(JSON.stringify(doc));
    const review=doc=>({...inspect(doc),revision:revisionNow()});

    function save(doc,confirmed) {
      const ticket=generation, body=JSON.stringify(doc);
      function guard() {
        const state=check(body);
        if (['blocked','uncertain','outdated'].includes(state.kind)) return state;
        if (confirmed && state.raw!==confirmed.raw) return {kind:'stale'};
        if (state.kind==='saved' || (!confirmed && !['pending','failed'].includes(state.kind))) return state;
        return null;
      }
      async function commit() {
        if (ticket!==generation) return null;
        const stop=guard();
        if (stop) return stop;
        const previous=read();
        const apply=()=>{
          if (ticket!==generation) return null;
          const latest=guard();
          if (latest) return latest;
          try {storage().setItem(key,body);}
          catch {return {kind:'failed',raw:previous};}
          return {kind:'saved',raw:body};
        };
        const seen=await (confirmed?.revision??revision);
        if (counter && seen==null) throw new Error('Draft coordination unavailable');
        const result=counter?await counter.write(seen,previous,body,apply):apply();
        if (!result) return null;
        if (result.kind==='saved') {
          expected=baseline=body;
          if (counter) revision=seen+1;
          outdatedRaw=undefined;
          failure='';
        } else if (result.kind!=='stale') {
          if (result.kind==='outdated'||result.kind==='uncertain') outdatedRaw=previous;
          failure=result.kind;
        }
        if (result.kind==='changed') return confirmed?{kind:'stale'}:{kind:'changed',raw:read()};
        return result;
      }
      return schedule(commit);
    }

    // Keep this tab's edits ordered even without the Web Locks API.
    function schedule(commit) {
      function enter() {
        const manager=locks();
        return manager?manager.request(key,commit):commit();
      }
      const task=queue.then(enter).catch(()=>{
        failure='blocked';
        return {kind:'blocked'};
      });
      queue=task;
      return task;
    }

    // Older versions can change the draft without updating the revision. An
    // explicit repair relinks only the metadata and never writes a design.
    function repair(snapshot) {
      return schedule(async()=>{
        const seen=await snapshot.revision;
        const unchanged=()=>failure==='outdated' && snapshot.kind==='outdated' &&
          snapshot.raw===outdatedRaw && read()===snapshot.raw;
        if (!counter || seen==null || !unchanged()) return {kind:'stale'};
        const result=await counter.write(seen,snapshot.raw,snapshot.raw,
          ()=>({kind:unchanged()?'repaired':'stale'}),true);
        if (result.kind!=='repaired') return {kind:'stale'};
        revision=seen+1;
        outdatedRaw=undefined;
        failure='changed';
        return result;
      });
    }

    function restore(snapshot) {
      if (failure==='uncertain'||failure==='outdated'&&read()===outdatedRaw) return null;
      const raw=read();
      if (raw!==snapshot.raw) return null;
      const doc=decode(raw);
      if (doc) {
        cancel();
        expected=raw;
        baseline=JSON.stringify(doc);
        revision=snapshot.revision??revisionNow();
        outdatedRaw=undefined;
        failure='';
      }
      return doc;
    }
    return {key,initial,inspect,review,save,restore,repair,decode,cancel};
  };
})();
