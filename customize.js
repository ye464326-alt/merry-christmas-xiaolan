const melody = [
  [67,1.5],[69,.5],[67,1],[64,2.8],[67,1.5],[69,.5],[67,1],[64,2.8],
  [74,2],[74,1],[71,2.8],[72,2],[72,1],[67,2.8],
  [69,2],[69,1],[72,1.5],[71,.5],[69,1],[67,1.5],[69,.5],[67,1],[64,2.8],
  [69,2],[69,1],[72,1.5],[71,.5],[69,1],[67,1.5],[69,.5],[67,1],[64,2.8],
  [74,2],[74,1],[77,1.5],[74,.5],[71,1],[72,2.8],[76,2.5],
  [72,1],[67,1],[64,1],[67,1.5],[65,.5],[62,1],[60,4]
];

function createMusic() {
  const button=document.querySelector('#music');
  const input=document.querySelector('#music-file');
  const reset=document.querySelector('#music-reset');
  const status=document.querySelector('#music-status');
  const audio=new Audio();
  audio.loop=true;
  let fileUrl='';
  let context;
  let timer;
  let bus;
  let playing=false;
  let starting=false;
  let request=0;

  function stop() {
    request++;
    playing=false;
    starting=false;
    audio.pause();
    clearTimeout(timer);
    if (bus) {
      bus.disconnect();
      bus=undefined;
    }
    button.setAttribute('aria-pressed','false');
    button.textContent=fileUrl ? '播放上传音乐' : '播放八音盒';
  }
  function note(midi,when,amplitude,destination) {
    const fundamental=440*Math.pow(2,(midi-69)/12);
    for (const [harmonic,ratio,duration] of [[1,1,1.58],[2.01,0.23,0.69],[3,0.065,0.37]]) {
      const tine=context.createOscillator();
      const envelope=context.createGain();
      tine.frequency.value=fundamental*harmonic;
      envelope.gain.setValueAtTime(0.0001,when);
      envelope.gain.exponentialRampToValueAtTime(amplitude*ratio,when+0.013);
      envelope.gain.exponentialRampToValueAtTime(0.0001,when+duration);
      tine.connect(envelope).connect(destination);
      tine.start(when);
      tine.stop(when+duration+0.04);
    }
  }
  function schedule() {
    if (!playing || !bus) return;
    const repeat=bus;
    let when=context.currentTime+0.075;
    const quarter=0.49;
    melody.forEach(([pitch,length],i) => {
      note(pitch,when,0.123,repeat);
      if (i%4===0) note(pitch-12,when+0.036,0.043,repeat);
      when+=quarter*length;
    });
    timer=setTimeout(schedule,(when-context.currentTime+1.2)*1000);
  }
  async function play() {
    const attempt=++request;
    starting=true;
    try {
      if (fileUrl) {
        await audio.play();
      } else {
        context??=new AudioContext();
        await context.resume();
      }
      if (attempt!==request) return;
      starting=false;
      playing=true;
      button.setAttribute('aria-pressed','true');
      button.textContent='暂停音乐';
      if (!fileUrl) {
        bus=context.createGain();
        const now=context.currentTime;
        bus.gain.setValueAtTime(0.075,now);
        bus.gain.exponentialRampToValueAtTime(.58,now+0.85);
        bus.connect(context.destination);
        schedule();
      }
    } catch {
      if (attempt!==request) return;
      stop();
      status.textContent='这段音频无法播放，请换一个文件。';
    }
  }
  button.addEventListener('click',() => (playing || starting) ? stop() : void play());
  input.addEventListener('change',() => {
    const file=input.files[0];
    if (!file) return;
    stop();
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    fileUrl=URL.createObjectURL(file);
    audio.src=fileUrl;
    status.textContent=file.name;
    reset.hidden=false;
    button.textContent='播放上传音乐';
    input.value='';
  });
  reset.addEventListener('click',() => {
    stop();
    audio.removeAttribute('src');
    audio.load();
    URL.revokeObjectURL(fileUrl);
    fileUrl='';
    reset.hidden=true;
    status.textContent='内置《平安夜》';
    button.textContent='播放八音盒';
  });
  window.addEventListener('pagehide',event => {
    stop();
    if (!event.persisted && fileUrl) URL.revokeObjectURL(fileUrl);
  });
  return () => { if (!playing && !starting) void play(); };
}

export function customize({announce}) {
  const settings=document.querySelector('#settings');
  const album=document.querySelector('#photo-dialog');
  const preview=document.querySelector('#photo-preview');
  const gallery=document.querySelector('#memories');
  const photoInput=document.querySelector('#photos');
  const count=document.querySelector('#photo-count');
  const list=document.querySelector('#photo-list');
  const clear=document.querySelector('#clear-photos');
  const openAlbum=document.querySelector('#open-album');
  const floating=document.querySelector('#floating-photos');
  const previous=document.querySelector('#previous-photo');
  const next=document.querySelector('#next-photo');
  const page=document.querySelector('#album-page');
  const photoName=document.querySelector('#photo-name');
  const greeting=document.querySelector('#greeting');
  const dedication=document.querySelector('#dedication');
  const narrow=matchMedia('(max-width: 700px)');
  const compactCards=matchMedia('(max-width: 700px), (pointer: coarse)');
  const limit=60;
  const photos=[];
  let selected=0;
  let firstCard=0;
  let upload=0;
  let touchStart;

  const cards=Array.from({length:6}, () => {
    const card=document.createElement('button');
    card.type='button';
    card.className='memory';
    card.hidden=true;
    gallery.append(card);
    return card;
  });

  document.querySelector('#customize').addEventListener('click',() => settings.showModal());
  document.querySelectorAll('[data-close]').forEach(button => button.addEventListener('click',() => {
    document.getElementById(button.dataset.close).close();
  }));
  for (const dialog of [settings,album]) {
    dialog.addEventListener('click',event => {
      const bounds=dialog.getBoundingClientRect();
      if (event.target===dialog && (event.clientX<bounds.left || event.clientX>bounds.right || event.clientY<bounds.top || event.clientY>bounds.bottom)) dialog.close();
    });
  }

  function fitTitle() {
    const length=Array.from(greeting.textContent).reduce((total,character) => total+(/[^\u0000-\u00ff]/.test(character)?1.65:1),0);
    greeting.style.fontSize=length>16 ? Math.min(narrow.matches ? 45 : 60,(innerWidth-34)/(length*0.86))+'px' : '';
  }
  document.querySelector('#message').addEventListener('input',event => {
    greeting.textContent=event.target.value.trim() || 'MERRY CHRISTMAS';
    fitTitle();
  });
  document.querySelector('#dedication-input').addEventListener('input',event => {
    dedication.textContent=event.target.value.trim();
    dedication.hidden=!dedication.textContent;
  });
  window.addEventListener('resize',fitTitle);

  function showPhoto(index) {
    selected=(index+photos.length)%photos.length;
    const photo=photos[selected];
    preview.src=photo.url;
    preview.alt=photo.name;
    photoName.textContent=photo.name;
    photoName.title=photo.name;
    page.textContent=(selected+1)+' / '+photos.length;
    previous.disabled=next.disabled=photos.length<2;
  }
  function openPhoto(index) {
    if (!photos.length) return;
    showPhoto(index);
    if (!album.open) album.showModal();
  }
  openAlbum.addEventListener('click',() => openPhoto(selected));
  previous.addEventListener('click',() => showPhoto(selected-1));
  next.addEventListener('click',() => showPhoto(selected+1));
  album.addEventListener('close',() => {
    preview.removeAttribute('src');
    touchStart=undefined;
  });
  album.addEventListener('keydown',event => {
    if (event.key!=='ArrowLeft' && event.key!=='ArrowRight') return;
    event.preventDefault();
    showPhoto(selected+(event.key==='ArrowLeft' ? -1 : 1));
  });
  const stage=album.querySelector('.photo-stage');
  stage.addEventListener('pointerdown',event => {
    if (!event.isPrimary || event.pointerType!=='touch') return;
    stage.setPointerCapture(event.pointerId);
    touchStart={id:event.pointerId,x:event.clientX,y:event.clientY};
  });
  stage.addEventListener('pointerup',event => {
    if (event.pointerId!==touchStart?.id) return;
    const dx=event.clientX-touchStart.x;
    const dy=event.clientY-touchStart.y;
    touchStart=undefined;
    if (Math.abs(dx)>36 && Math.abs(dx)>Math.abs(dy)*1.3) showPhoto(selected+(dx<0 ? 1 : -1));
  });
  stage.addEventListener('pointercancel',() => { touchStart=undefined; });

  function updateCards() {
    const rows=compactCards.matches ? ['34%','51%'] : ['30%','48%','66%'];
    cards.forEach((card,slot) => {
      if (!floating.checked || slot>=rows.length*2 || slot>=photos.length) {
        card.hidden=true;
        card.onclick=null;
        card.replaceChildren();
        return;
      }
      const index=(firstCard+slot)%photos.length;
      const photo=photos[index];
      card.style.setProperty('--row',rows[Math.floor(slot/2)]);
      card.setAttribute('aria-label','查看照片 '+photo.name);
      card.onclick=() => openPhoto(index);
      card.hidden=false;
      if (card.lastElementChild?.src===photo.thumbnail) return;
      const old=card.lastElementChild;
      const image=new Image();
      image.src=photo.thumbnail;
      image.alt='';
      card.replaceChildren(...(old ? [old,image] : [image]));
      image.addEventListener('animationend',() => old?.remove(),{once:true});
    });
  }
  const rotation=setInterval(() => {
    const slots=compactCards.matches ? 4 : 6;
    if (document.hidden || album.open || settings.open || gallery.contains(document.activeElement) || gallery.matches(':hover') || !floating.checked || photos.length<=slots) return;
    firstCard=(firstCard+slots)%photos.length;
    updateCards();
  },7200);
  floating.addEventListener('change',updateCards);
  compactCards.addEventListener('change',updateCards);

  function updateCount() {
    count.textContent=photos.length ? '已添加 '+photos.length+' / '+limit+' 张' : '可添加 '+limit+' 张照片';
    clear.disabled=!photos.length && !photoInput.disabled;
    openAlbum.disabled=!photos.length;
  }
  function addPhoto(file,url,thumbnail) {
    const row=document.createElement('div');
    const label=document.createElement('span');
    label.textContent=label.title=file.name;
    const remove=document.createElement('button');
    remove.type='button';
    remove.textContent='移除';
    remove.setAttribute('aria-label','移除 '+file.name);
    row.append(label,remove);
    list.append(row);
    const photo={url,thumbnail,name:file.name};
    photos.push(photo);
    remove.addEventListener('click',() => {
      const index=photos.indexOf(photo);
      photos.splice(index,1);
      row.remove();
      URL.revokeObjectURL(url);
      if (index<selected) selected--;
      selected=Math.max(0,Math.min(selected,photos.length-1));
      firstCard=0;
      updateCards();
      updateCount();
    });
  }
  clear.addEventListener('click',() => {
    upload++;
    photoInput.disabled=false;
    photos.forEach(photo => URL.revokeObjectURL(photo.url));
    photos.length=selected=firstCard=0;
    list.replaceChildren();
    updateCards();
    updateCount();
  });
  photoInput.addEventListener('change',async () => {
    const chosen=Array.from(photoInput.files);
    photoInput.value='';
    if (!chosen.length) return;
    const files=chosen.slice(0,limit-photos.length);
    const batch=++upload;
    photoInput.disabled=true;
    updateCount();
    let unreadable=0;
    const thumbnail=document.createElement('canvas');
    thumbnail.width=160;
    thumbnail.height=180;
    const brush=thumbnail.getContext('2d');
    for (const file of files) {
      const url=URL.createObjectURL(file);
      const image=new Image();
      image.src=url;
      let accepted=false;
      try {
        await image.decode();
        if (batch!==upload) break;
        const scale=Math.max(thumbnail.width/image.naturalWidth,thumbnail.height/image.naturalHeight);
        const width=image.naturalWidth*scale;
        const height=image.naturalHeight*scale;
        brush.clearRect(0,0,thumbnail.width,thumbnail.height);
        brush.drawImage(image,(thumbnail.width-width)/2,(thumbnail.height-height)/2,width,height);
        addPhoto(file,url,thumbnail.toDataURL('image/webp',0.83));
        accepted=true;
      } catch {
        unreadable++;
      } finally {
        if (!accepted) URL.revokeObjectURL(url);
      }
    }
    if (batch!==upload) return;
    photoInput.disabled=false;
    updateCards();
    updateCount();
    if (unreadable || files.length<chosen.length) {
      const message=[
        unreadable && unreadable+' 张照片无法读取',
        files.length<chosen.length && '最多可添加 '+limit+' 张照片'
      ].filter(Boolean).join('。');
      count.textContent+=' · '+message;
      announce(message);
    }
  });

  const playMusic=createMusic();
  window.addEventListener('pagehide',event => {
    if (event.persisted) return;
    upload++;
    clearInterval(rotation);
    photos.forEach(photo => URL.revokeObjectURL(photo.url));
  });
  return {
    playMusic,
    hasPhotos: () => photos.length>0,
    openNext() {
      if (photos.length) openPhoto(album.open ? selected+1 : selected);
    }
  };
}
