export const DOWNLOAD_RETRY=Object.freeze({delaysMilliseconds:[800,2500]});
// What fetch says when the connection fails: Chrome, Safari, Firefox.
const CONNECTION=/failed to fetch|load failed|networkerror|network connection was lost|network error/i;
export const connectionFailure=error=>CONNECTION.test(String(error?.message??error));

/** Runs `load`, again after each delay if the connection failed. The final error names the file. */
export async function retryDownload(load,url,{delays=DOWNLOAD_RETRY.delaysMilliseconds,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))}={}){
  for(let attempt=0;;attempt++){
    try{return await load();}
    catch(error){
      if(!connectionFailure(error))throw error;
      if(attempt>=delays.length)throw new Error(`Download failed (${String(url).split('/').pop().split('?')[0]}): ${error.message}`,{cause:error});
      await wait(delays[attempt]);
    }
  }
}
