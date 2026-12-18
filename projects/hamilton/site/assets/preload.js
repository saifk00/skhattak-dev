
              if(!location.hash || location.hash==='#map'){
                for(const href of ['/projects/hamilton/assets/soundmap.json','/projects/hamilton/data/map-index.json']){
                  const link=document.createElement('link');
                  Object.assign(link,{rel:'preload',as:'fetch',crossOrigin:'anonymous',href});
                  document.head.append(link);
                }
              }
