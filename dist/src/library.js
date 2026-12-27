// A single local playlist. Replace it atomically so an interrupted save
// never destroys the previous selection. File objects stay in IndexedDB.
export function playlist(files) {
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open('kora-playlist',1)
    request.onupgradeneeded=()=>request.result.createObjectStore('songs')
    request.onerror=()=>reject(request.error)
    request.onsuccess=()=>{
      const db=request.result
      const tx=db.transaction('songs',files?'readwrite':'readonly')
      const songs=tx.objectStore('songs')
      const result=files?songs.put(files,1):songs.get(1)
      tx.oncomplete=()=>{db.close();resolve(files||result.result||[])}
      tx.onabort=()=>{db.close();reject(tx.error)}
    }
  })
}
