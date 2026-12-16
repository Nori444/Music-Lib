const starterTracks = [];
let savedTracks = JSON.parse(localStorage.getItem("ml_tracks") || "null");
let tracks = Array.isArray(savedTracks)
  ? savedTracks.filter(track => ![1, 2, 3, 4, 5, 6].includes(Number(track.id)))
  : starterTracks;
let savedPlaylists = JSON.parse(localStorage.getItem("ml_playlists") || "null");
let playlists = Array.isArray(savedPlaylists)
  ? savedPlaylists.filter(playlist => !["pl1", "pl2"].includes(String(playlist.id)))
  : [];
let currentTrack=null,currentIndex=-1,currentView="home",activePlaylistId=null;
const $=id=>document.getElementById(id),audio=$("audioPlayer");
// Аудіофайли зберігаються окремо в IndexedDB: LocalStorage не підходить для великих Blob.
const DB_NAME="MusicLibraryDB",DB_VERSION=1,STORE_NAME="audioFiles";
let dbPromise=null;
function openAudioDB(){
 if(!window.indexedDB)return Promise.reject(new Error("IndexedDB недоступний у цьому браузері"));
 if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
  const request=indexedDB.open(DB_NAME,DB_VERSION);
  request.onupgradeneeded=()=>{const db=request.result;if(!db.objectStoreNames.contains(STORE_NAME))db.createObjectStore(STORE_NAME);};
  request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
 });
 return dbPromise;
}
async function storeAudio(id,blob){const db=await openAudioDB();return new Promise((resolve,reject)=>{const tx=db.transaction(STORE_NAME,"readwrite");tx.objectStore(STORE_NAME).put(blob,String(id));tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});}
async function readAudio(id){const db=await openAudioDB();return new Promise((resolve,reject)=>{const req=db.transaction(STORE_NAME,"readonly").objectStore(STORE_NAME).get(String(id));req.onsuccess=()=>resolve(req.result||null);req.onerror=()=>reject(req.error);});}
async function removeAudio(id){try{const db=await openAudioDB();await new Promise((resolve,reject)=>{const tx=db.transaction(STORE_NAME,"readwrite");tx.objectStore(STORE_NAME).delete(String(id));tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);});}catch(error){console.warn("Не вдалося видалити аудіофайл",error);}}
function save(){
 try{
  const cleanTracks=tracks.map(({src,...track})=>track);
  localStorage.setItem("ml_tracks",JSON.stringify(cleanTracks));
  localStorage.setItem("ml_playlists",JSON.stringify(playlists));
 }catch(error){console.error("Не вдалося зберегти бібліотеку",error);toast("Не вистачає місця для збереження обкладинки або даних.");}
}
async function restoreAudioFiles(){
 let restored=0,missing=0;
 for(const track of tracks){
  if(!track.audioKey)continue;
  try{const blob=await readAudio(track.audioKey);if(blob){track.src=URL.createObjectURL(blob);restored++;}else missing++;}
  catch(error){console.warn("Не вдалося відновити аудіо",track.title,error);missing++;}
 }
 if(restored||missing){renderTracks();if(missing)toast(`Відновлено ${restored} аудіо; ${missing} файл(ів) потрібно додати повторно.`);}
}
save();
function toast(message){const el=$("toast");el.textContent=message;el.classList.add("show");setTimeout(()=>el.classList.remove("show"),2200);}
function plural(n,a,b,c){const x=n%10,y=n%100;return y>=11&&y<=14?c:x===1?a:x>=2&&x<=4?b:c;}
function escapeHTML(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function durationText(s){return Number.isFinite(s)?`${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,"0")}`:"0:00";}
function filteredTracks(){
 const q=$("searchInput").value.toLowerCase().trim(),genre=$("genreFilter").value,onlyFav=$("favoriteFilter").value==="favorites";
 let list=tracks.filter(t=>`${t.title} ${t.artist} ${t.album} ${t.genre||""}`.toLowerCase().includes(q));
 if(genre!=="all")list=list.filter(t=>(t.genre||"Інше")===genre);
 if(onlyFav||currentView==="favorites")list=list.filter(t=>t.favorite);
 const secs=v=>{const m=String(v||"").match(/^(\d+):(\d+)$/);return m?+m[1]*60 + +m[2]:0;};
 const sort=$("sortSelect").value;
 if(sort==="title")list.sort((a,b)=>a.title.localeCompare(b.title,"uk"));
 if(sort==="artist")list.sort((a,b)=>a.artist.localeCompare(b.artist,"uk"));
 if(sort==="duration")list.sort((a,b)=>secs(a.duration)-secs(b.duration));
 return list;
}
function coverMarkup(t){
 const style=t.cover ? `background-image:url("${t.cover}");background-size:cover;background-position:center` : `background:${t.color||"linear-gradient(135deg,#65518e,#b58eb7)"}`;
 return `<div class="cover" style='${style}'>${t.cover?"":"♫"}</div>`;
}
function renderTracks(list=filteredTracks()){
 $("trackList").innerHTML="";$("emptyState").hidden=list.length>0;
 list.forEach((t,i)=>{const row=document.createElement("div");row.className="track-row";
 row.innerHTML=`<span class="track-number">${String(i+1).padStart(2,"0")}</span><div class="track-info">${coverMarkup(t)}<div><b>${escapeHTML(t.title)}</b><small>${escapeHTML(t.artist)} · ${escapeHTML(t.genre||"Інше")}</small></div></div><span class="album-name">${escapeHTML(t.album||"—")}</span><span class="track-duration">${t.duration||"—"}</span><div class="row-actions"><button class="${t.favorite?"liked":""}" data-like="${t.id}" title="Обране">${t.favorite?"♥":"♡"}</button><button data-add="${t.id}" title="Додати до плейлиста">＋</button><button data-play="${t.id}" title="Відтворити">▶</button><button class="more-track-btn" data-track-menu="${t.id}" title="Інші дії" aria-label="Інші дії">⋯</button><div class="track-menu" data-menu-for="${t.id}" hidden><button data-edit-track="${t.id}">✎ Редагувати</button><button data-cover-track="${t.id}">▧ Змінити обкладинку</button><button class="danger" data-delete-track="${t.id}">× Видалити</button></div></div>`;
 $("trackList").appendChild(row);});
 $("resultsCount").textContent=`Знайдено: ${list.length} ${plural(list.length,"композиція","композиції","композицій")}`;
 $("trackCount").textContent=`${tracks.length} ${plural(tracks.length,"трек","треки","треків")}`;
 $("favoriteCount").textContent=`${tracks.filter(t=>t.favorite).length} ${plural(tracks.filter(t=>t.favorite).length,"трек","треки","треків")}`;
}
function renderPlaylists(){
 $("playlistGrid").innerHTML="";
 playlists.forEach(p=>{const card=document.createElement("div");card.className="playlist-card";
 const count=p.trackIds.filter(id=>tracks.some(t=>t.id===id)).length;
 card.innerHTML=`<div class="playlist-main" data-open-playlist="${p.id}"><div class="playlist-art" style="background:${p.color}">${p.icon}</div><div class="playlist-copy"><b>${escapeHTML(p.name)}</b><small>${count} ${plural(count,"композиція","композиції","композицій")} · Натисни, щоб відкрити</small></div></div><div class="playlist-actions"><button data-edit-playlist="${p.id}" title="Перейменувати">✎</button><button data-delete-playlist="${p.id}" title="Видалити">×</button></div>`;
 $("playlistGrid").appendChild(card);});
 $("playlistCount").textContent=`${playlists.length} ${plural(playlists.length,"плейлист","плейлисти","плейлистів")}`;
}
function showPlaylist(id){
 const p=playlists.find(x=>x.id===id);if(!p)return;activePlaylistId=id;
 $("playlistDetail").hidden=false;$("detailTitle").textContent=p.name;
 const list=p.trackIds.map(id=>tracks.find(t=>t.id===id)).filter(Boolean);
 $("detailMeta").textContent=`${list.length} ${plural(list.length,"композиція","композиції","композицій")}`;
 $("playlistEmpty").hidden=list.length>0;$("detailTrackList").innerHTML="";
 list.forEach((t,i)=>{const row=document.createElement("div");row.className="detail-track-row";
 row.innerHTML=`<span class="track-number">${String(i+1).padStart(2,"0")}</span><div class="track-info">${coverMarkup(t)}<div><b>${escapeHTML(t.title)}</b><small>${escapeHTML(t.artist)}</small></div></div><span class="detail-duration">${t.duration||"—"}</span><button class="remove-track" data-remove-from="${t.id}" title="Прибрати з плейлиста">×</button>`;
 $("detailTrackList").appendChild(row);});
}
function closePlaylist(){$("playlistDetail").hidden=true;activePlaylistId=null;}
function playTrack(t){currentTrack=t;currentIndex=tracks.findIndex(x=>x.id===t.id);$("currentTitle").textContent=t.title;$("currentArtist").textContent=t.artist;$("currentCover").style.background=t.color||"linear-gradient(135deg,#65518e,#b58eb7)";$("currentCover").style.backgroundImage=t.cover?`url("${t.cover}")`:"none";$("currentCover").style.backgroundSize="cover";$("currentCover").style.backgroundPosition="center";$("playerFavorite").textContent=t.favorite?"♥":"♡";$("playerFavorite").classList.toggle("liked",!!t.favorite);
 if(t.src){audio.src=t.src;audio.play().catch(()=>{});}else{audio.pause();$("playBtn").textContent="▶";toast("Демонстраційний трек: завантаж власний аудіофайл для прослуховування.");}}

function editTrack(id){
 const t=tracks.find(x=>x.id===id);if(!t)return;
 const title=prompt("Назва композиції:",t.title);if(title===null)return;
 const artist=prompt("Виконавець:",t.artist);if(artist===null)return;
 const album=prompt("Альбом:",t.album||"");if(album===null)return;
 const genre=prompt("Жанр:",t.genre||"Інше");if(genre===null)return;
 t.title=title.trim()||t.title;t.artist=artist.trim()||t.artist;t.album=album.trim();t.genre=genre.trim()||"Інше";
 save();renderTracks();renderPlaylists();if(activePlaylistId)showPlaylist(activePlaylistId);
 if(currentTrack?.id===id){currentTrack=t;$("currentTitle").textContent=t.title;$("currentArtist").textContent=t.artist;}
 toast("Інформацію про композицію оновлено");
}
function deleteTrack(id){
 const t=tracks.find(x=>x.id===id);if(!t)return;
 if(!confirm(`Видалити «${t.title}» з бібліотеки?`))return;
 tracks=tracks.filter(x=>x.id!==id);removeAudio(id);playlists.forEach(p=>p.trackIds=p.trackIds.filter(trackId=>trackId!==id));
 if(currentTrack?.id===id){audio.pause();audio.removeAttribute("src");currentTrack=null;currentIndex=-1;$("currentTitle").textContent="Обери свій трек";$("currentArtist").textContent="Тут з'явиться виконавець";$("currentCover").style.backgroundImage="none";$("playBtn").textContent="▶";$("currentTime").textContent="0:00";$("duration").textContent="0:00";$("progressFill").style.width="0%";}
 save();renderTracks();renderPlaylists();if(activePlaylistId)showPlaylist(activePlaylistId);toast("Композицію видалено з бібліотеки");
}
let coverTargetId=null;
function chooseCover(id){coverTargetId=id;$("coverUpload").click();}
// Витягує вбудовану обкладинку з ID3-тегів MP3 (APIC, ID3v2.3/v2.4).
async function extractEmbeddedCover(file){
 try{
  const bytes=new Uint8Array(await file.slice(0, Math.min(file.size, 8*1024*1024)).arrayBuffer());
  if(bytes.length<10||String.fromCharCode(...bytes.slice(0,3))!=="ID3")return null;
  const syncSafe=(a,b,c,d)=>((a&127)<<21)|((b&127)<<14)|((c&127)<<7)|(d&127);
  const version=bytes[3],tagSize=syncSafe(bytes[6],bytes[7],bytes[8],bytes[9]);
  if(version<3||version>4)return null;
  let pos=10,end=Math.min(bytes.length,10+tagSize);
  while(pos+10<=end){
   if(bytes[pos]===0)break;
   const frameId=String.fromCharCode(...bytes.slice(pos,pos+4));
   const size=version===4?syncSafe(bytes[pos+4],bytes[pos+5],bytes[pos+6],bytes[pos+7]):((bytes[pos+4]<<24)|(bytes[pos+5]<<16)|(bytes[pos+6]<<8)|bytes[pos+7]);
   if(!size||size<0||pos+10+size>end)break;
   if(frameId==="APIC"){
    const frame=bytes.slice(pos+10,pos+10+size);if(frame.length<5)return null;
    const encoding=frame[0];let mimeEnd=1;while(mimeEnd<frame.length&&frame[mimeEnd]!==0)mimeEnd++;
    const mime=new TextDecoder("ascii").decode(frame.slice(1,mimeEnd))||"image/jpeg";
    const typePos=mimeEnd+1,descStart=typePos+1;if(descStart>=frame.length)return null;
    let imageStart=descStart;
    if(encoding===1||encoding===2){while(imageStart+1<frame.length&&(frame[imageStart]!==0||frame[imageStart+1]!==0))imageStart+=2;imageStart+=2;}
    else{while(imageStart<frame.length&&frame[imageStart]!==0)imageStart++;imageStart++;}
    if(imageStart>=frame.length)return null;
    const imageBytes=frame.slice(imageStart);let binary="";
    for(let i=0;i<imageBytes.length;i+=0x8000)binary+=String.fromCharCode(...imageBytes.subarray(i,i+0x8000));
    return `data:${mime};base64,${btoa(binary)}`;
   }
   pos+=10+size;
  }
 }catch(error){console.warn("Не вдалося прочитати вбудовану обкладинку",error);}
 return null;
}
function optimizeCover(dataUrl){
 return new Promise(resolve=>{
  const img=new Image();img.onload=()=>{const canvas=document.createElement("canvas"),max=420,scale=Math.min(1,max/Math.max(img.width,img.height));canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);resolve(canvas.toDataURL("image/jpeg",.78));};
  img.onerror=()=>resolve(null);img.src=dataUrl;
 });
}
function loadCover(file,id){
 const t=tracks.find(x=>x.id===id);if(!t||!file)return;
 const reader=new FileReader();reader.onload=()=>{
  const img=new Image();img.onload=()=>{const canvas=document.createElement("canvas"),max=420,scale=Math.min(1,max/Math.max(img.width,img.height));canvas.width=Math.round(img.width*scale);canvas.height=Math.round(img.height*scale);canvas.getContext("2d").drawImage(img,0,0,canvas.width,canvas.height);t.cover=canvas.toDataURL("image/jpeg",.78);save();renderTracks();if(activePlaylistId)showPlaylist(activePlaylistId);if(currentTrack?.id===id){currentTrack=t;$("currentCover").style.backgroundImage=`url("${t.cover}")`;$("currentCover").style.backgroundSize="cover";$("currentCover").style.backgroundPosition="center";}toast("Обкладинку альбому оновлено");};img.src=reader.result;
 };reader.readAsDataURL(file);
}
function toggleFavorite(id){const t=tracks.find(x=>x.id===id);if(!t)return;t.favorite=!t.favorite;save();renderTracks();if(currentTrack?.id===id){currentTrack=t;$("playerFavorite").textContent=t.favorite?"♥":"♡";$("playerFavorite").classList.toggle("liked",t.favorite);}toast(t.favorite?"Додано в обране":"Видалено з обраного");}
function addTrackToPlaylist(trackId){
 if(!playlists.length){toast("Спочатку створи плейлист");return;}
 const options=playlists.map((p,i)=>`${i+1}. ${p.name}`).join("\n");
 const answer=prompt(`До якого плейлиста додати композицію?\n${options}\n\nВведи номер:`);
 const index=Number(answer)-1,p=playlists[index];
 if(!p)return;
 if(p.trackIds.includes(trackId)){toast("Ця композиція вже є в плейлисті");return;}
 p.trackIds.push(trackId);save();renderPlaylists();if(activePlaylistId===p.id)showPlaylist(p.id);toast("Композицію додано до плейлиста");
}
function createPlaylist(){const name=prompt("Введи назву нового плейлиста:");if(!name?.trim())return;
 const palette=["linear-gradient(135deg,#66558e,#9876bd)","linear-gradient(135deg,#8e4e68,#d28db8)","linear-gradient(135deg,#315b75,#7bb7b4)","linear-gradient(135deg,#80653a,#c9a76a)"];
 playlists.push({id:`pl${Date.now()}`,name:name.trim(),trackIds:[],color:palette[playlists.length%palette.length],icon:["♫","☾","◈","✦"][playlists.length%4]});
 save();renderPlaylists();toast("Плейлист створено");}
function renamePlaylist(id){const p=playlists.find(x=>x.id===id);if(!p)return;const name=prompt("Нова назва плейлиста:",p.name);if(name?.trim()){p.name=name.trim();save();renderPlaylists();if(activePlaylistId===id)showPlaylist(id);toast("Назву оновлено");}}
function deletePlaylist(id){const p=playlists.find(x=>x.id===id);if(!p)return;if(!confirm(`Видалити плейлист «${p.name}»?`))return;playlists=playlists.filter(x=>x.id!==id);if(activePlaylistId===id)closePlaylist();save();renderPlaylists();toast("Плейлист видалено");}
function setView(view){currentView=view;document.querySelectorAll(".nav-item").forEach(b=>b.classList.toggle("active",b.dataset.view===view));const titles={home:"Головна",library:"Моя бібліотека",playlists:"Плейлисти",favorites:"Обране"};$("breadcrumbTitle").textContent=titles[view];$("welcomeSection").style.display=view==="home"?"flex":"none";$("statsGrid").style.display=view==="home"?"grid":"none";$("playlistSection").style.display=view==="home"||view==="playlists"?"block":"none";$("recentSection").style.display=view==="playlists"?"none":"block";$("sectionTitle").textContent=view==="favorites"?"Обрані треки":view==="library"?"Уся бібліотека":"Нещодавно додані";closePlaylist();renderTracks();}
document.querySelectorAll(".nav-item").forEach(b=>b.addEventListener("click",()=>setView(b.dataset.view)));
$("browseBtn").onclick=()=>setView("library");$("seeAllBtn").onclick=()=>setView("library");
$("searchInput").addEventListener("input",()=>renderTracks());["genreFilter","sortSelect","favoriteFilter"].forEach(id=>$(id).addEventListener("change",()=>renderTracks()));
$("trackList").addEventListener("click",e=>{const like=e.target.closest("[data-like]"),play=e.target.closest("[data-play]"),add=e.target.closest("[data-add]"),menu=e.target.closest("[data-track-menu]"),edit=e.target.closest("[data-edit-track]"),cover=e.target.closest("[data-cover-track]"),del=e.target.closest("[data-delete-track]");if(menu){const row=menu.closest(".track-row"),panel=row.querySelector(".track-menu");document.querySelectorAll(".track-menu").forEach(x=>{if(x!==panel)x.hidden=true;});panel.hidden=!panel.hidden;}if(like)toggleFavorite(Number(like.dataset.like));if(play){const t=tracks.find(x=>x.id===Number(play.dataset.play));if(t)playTrack(t);}if(add)addTrackToPlaylist(Number(add.dataset.add));if(edit){editTrack(Number(edit.dataset.editTrack));edit.closest(".track-menu").hidden=true;}if(cover){chooseCover(Number(cover.dataset.coverTrack));cover.closest(".track-menu").hidden=true;}if(del)deleteTrack(Number(del.dataset.deleteTrack));});
document.addEventListener("click",e=>{if(!e.target.closest(".row-actions"))document.querySelectorAll(".track-menu").forEach(x=>x.hidden=true);});
$("coverUpload").addEventListener("change",e=>{if(e.target.files[0])loadCover(e.target.files[0],coverTargetId);e.target.value="";});
$("playlistGrid").addEventListener("click",e=>{const open=e.target.closest("[data-open-playlist]"),edit=e.target.closest("[data-edit-playlist]"),del=e.target.closest("[data-delete-playlist]");if(open)showPlaylist(open.dataset.openPlaylist);if(edit)renamePlaylist(edit.dataset.editPlaylist);if(del)deletePlaylist(del.dataset.deletePlaylist);});
$("createPlaylistBtn").onclick=createPlaylist;$("renamePlaylistBtn").onclick=()=>activePlaylistId&&renamePlaylist(activePlaylistId);$("deletePlaylistBtn").onclick=()=>activePlaylistId&&deletePlaylist(activePlaylistId);$("closePlaylistBtn").onclick=closePlaylist;
$("detailTrackList").addEventListener("click",e=>{const btn=e.target.closest("[data-remove-from]");if(!btn||!activePlaylistId)return;const p=playlists.find(x=>x.id===activePlaylistId);p.trackIds=p.trackIds.filter(id=>id!==Number(btn.dataset.removeFrom));save();renderPlaylists();showPlaylist(activePlaylistId);toast("Композицію прибрано з плейлиста");});
$("playerFavorite").onclick=()=>currentTrack?toggleFavorite(currentTrack.id):toast("Спочатку обери трек");
$("playBtn").onclick=()=>{if(!currentTrack)return toast("Спочатку обери трек");if(!currentTrack.src)return toast("Завантаж власний аудіофайл для прослуховування");audio.paused?audio.play():audio.pause();};
audio.volume=0.8;
audio.addEventListener("play",()=>$("playBtn").textContent="Ⅱ");
audio.addEventListener("pause",()=>$("playBtn").textContent="▶");
audio.addEventListener("loadedmetadata",()=>{$("duration").textContent=durationText(audio.duration);});
audio.addEventListener("timeupdate",()=>{
  $("currentTime").textContent=durationText(audio.currentTime);
  $("duration").textContent=durationText(audio.duration);
  const percent=audio.duration?audio.currentTime/audio.duration*100:0;
  $("progressFill").style.width=`${percent}%`;
  $("progressTrack").setAttribute("aria-valuenow",String(Math.round(percent)));
});
$("progressTrack").addEventListener("click",e=>{
  if(!Number.isFinite(audio.duration)||!audio.duration)return;
  const rect=e.currentTarget.getBoundingClientRect();
  audio.currentTime=Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width))*audio.duration;
});
$("progressTrack").addEventListener("keydown",e=>{
  if(!Number.isFinite(audio.duration)||!audio.duration)return;
  if(e.key==="ArrowRight"){audio.currentTime=Math.min(audio.duration,audio.currentTime+5);e.preventDefault();}
  if(e.key==="ArrowLeft"){audio.currentTime=Math.max(0,audio.currentTime-5);e.preventDefault();}
});
$("volumeSlider").addEventListener("input",e=>{audio.volume=Number(e.target.value);audio.muted=audio.volume===0;});
$("speedSelect").addEventListener("change",e=>{audio.playbackRate=Number(e.target.value);toast(`Швидкість: ${e.target.value}×`);});
audio.addEventListener("ended",()=>{
  if(!audio.loop&&tracks.length){
    const next=(currentIndex+1)%tracks.length;
    if(next!==currentIndex)playTrack(tracks[next]);
  }
});
$("nextBtn").onclick=()=>{if(tracks.length)playTrack(tracks[(currentIndex+1)%tracks.length]);else toast("Спочатку додай музику");};
$("prevBtn").onclick=()=>{if(tracks.length)playTrack(tracks[(currentIndex-1+tracks.length)%tracks.length]);else toast("Спочатку додай музику");};$("shuffleBtn").onclick=()=>tracks.length&&playTrack(tracks[Math.floor(Math.random()*tracks.length)]);$("repeatBtn").onclick=()=>{audio.loop=!audio.loop;toast(audio.loop?"Повтор увімкнено":"Повтор вимкнено");};
$("audioUpload").addEventListener("change",async e=>{
 const files=[...e.target.files];
 for(const file of files){
  const src=URL.createObjectURL(file),name=file.name.replace(/\.[^.]+$/,""),id=Date.now()+Math.floor(Math.random()*10000);
  const track={id,title:name,artist:"Мій аудіофайл",album:"Завантажена музика",duration:"…",genre:"Інше",color:"linear-gradient(135deg,#65518e,#b58eb7)",favorite:false,src,audioKey:id};
  tracks.unshift(track);
  try{await storeAudio(id,file);}catch(error){console.error("Не вдалося зберегти аудіофайл",error);track.audioKey=null;toast("Аудіо доступне лише до закриття сторінки: браузер не дозволив постійне збереження.");}
  const embeddedCover=await extractEmbeddedCover(file);
  if(embeddedCover){track.cover=await optimizeCover(embeddedCover);}
  const metadataAudio=new Audio();metadataAudio.preload="metadata";metadataAudio.src=src;
  metadataAudio.addEventListener("loadedmetadata",()=>{if(Number.isFinite(metadataAudio.duration)){track.duration=durationText(metadataAudio.duration);save();renderTracks();}}, {once:true});
  metadataAudio.addEventListener("error",()=>{track.duration="—";save();renderTracks();},{once:true});
 }
 save();renderTracks();
 toast(files.length?"Трек додано. Вбудована обкладинка відображається автоматично, якщо вона є у файлі.":"Трек не вибрано.");e.target.value="";
});
$("themeToggle").onclick=()=>{document.body.classList.toggle("light");localStorage.setItem("ml_theme",document.body.classList.contains("light")?"light":"dark");};
if(localStorage.getItem("ml_theme")==="light")document.body.classList.add("light");
document.addEventListener("keydown",e=>{
  if(["INPUT","TEXTAREA","SELECT"].includes(document.activeElement.tagName))return;
  if(e.code==="Space"&&currentTrack){e.preventDefault();$("playBtn").click();}
  if(e.code==="ArrowRight"&&currentTrack&&Number.isFinite(audio.duration))audio.currentTime=Math.min(audio.duration,audio.currentTime+5);
  if(e.code==="ArrowLeft"&&currentTrack&&Number.isFinite(audio.duration))audio.currentTime=Math.max(0,audio.currentTime-5);
});
renderTracks();renderPlaylists();
restoreAudioFiles();
