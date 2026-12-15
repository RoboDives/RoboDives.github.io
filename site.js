(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const englishTitle = document.title;
  function prefersChinese() {
    const lang = new URLSearchParams(location.search).get('lang');
    if (lang === 'zh' || lang === 'en') return lang === 'zh';
    try { return localStorage.getItem('skydive-language') === 'zh'; } catch { return false; }
  }
  let zh = prefersChinese();
  const text = (english, chinese) => zh ? chinese : english;
  const media = path => window.siteMedia?.[path] || path;
  function videoSource(video) {
    const file = video.dataset.src;
    const useWebM = !video.canPlayType('video/mp4; codecs="avc1.640015"') &&
      video.canPlayType('video/webm; codecs="vp9"');
    return media(useWebM ? file.replace(/\.mp4$/, '.webm') : file);
  }
  const press = (buttons, n) => buttons.forEach((b, i) => b.setAttribute('aria-pressed', i === n));
  function label(button, name) {
    button.setAttribute('aria-label', name);
    button.title = name;
  }
  function playIcon(button, playing, title) {
    button.querySelector('use').setAttribute('href', playing ? '#pause' : '#play');
    label(button, title);
  }

  const nav = $('.nav');
  const toggle = $('.toggle');
  function menu(open) {
    nav.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', open);
  }
  toggle.onclick = () => menu(!nav.classList.contains('open'));
  document.addEventListener('click', e => {
    if (!nav.contains(e.target) || e.target.closest('a')) menu(false);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      if (nav.classList.contains('open')) toggle.focus();
      menu(false);
    }
  });
  nav.onfocusout = event => { if (!nav.contains(event.relatedTarget)) menu(false); };
  const links = $$('#menu a');
  function section() {
    const active = links.filter(a => $(a.hash).getBoundingClientRect().top < innerHeight * .38).pop();
    for (const a of links) {
      if (a === active) a.setAttribute('aria-current', 'location');
      else a.removeAttribute('aria-current');
    }
  }
  addEventListener('scroll', section, {passive:true});
  addEventListener('resize', section);
  section();

  // The poster and page controls can work without a 3D engine. Share each
  // download across the cover and the interactive scene, even on a fast scroll.
  const scripts = new Map();
  function load(src) {
    if (window.siteMedia) return Promise.resolve();
    if (!scripts.has(src)) {
      scripts.set(src, new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.onload = () => resolve();
        script.onerror = () => {
          script.remove();
          scripts.delete(src);
          reject(new Error('Could not load ' + src));
        };
        document.head.append(script);
      }));
    }
    return scripts.get(src);
  }
  const model = entry => Promise.all(['assets/three.min.js','assets/panda.js','model.js',entry].map(load));
  const connection = navigator.connection;
  const conserve = connection?.saveData || ['slow-2g','2g','3g'].includes(connection?.effectiveType);

  // Keep the current slide and its clock together when leaving the first screen.
  const photos = $$('.scenery img'), tracks = $$('.tracks button');
  const tasks = $$('.scenes button');
  const play = $('#reel-play');
  let slide = 0, running = !reduce.matches && !conserve, inView = false, elapsed = 0;
  const interval = 10500;
  const canvas = $('#cover');
  let cover, rendered = -1, coverStarted = false;
  function drawCover(force=false) {
    if (!cover) return;
    if (!force && elapsed-rendered < 40) return;
    rendered = elapsed;
    const f = elapsed/interval;
    cover.draw(slide, f);
    canvas.style.opacity = Math.min(1,(1-f)*16);
  }
  function showPoster(i) {
    const img = photos[i];
    const display = () => {
      if (cover || slide !== i) return;
      photos.forEach(el => el.classList.toggle('current', el === img));
    };
    if (img.complete && img.naturalWidth) return display();
    img.onload = display;
    if (img.dataset.src) img.src = img.dataset.src;
  }
  const animating = () => running && inView && !document.hidden;
  async function startCover() {
    if (coverStarted || conserve || !animating()) return;
    coverStarted = true;
    try {
      // Give the poster a paint before fetching anything for the animation.
      await photos[0].decode().catch(() => {});
      await new Promise(requestAnimationFrame);
      await new Promise(resolve => {
        if (window.requestIdleCallback) requestIdleCallback(resolve,{timeout:750});
        else setTimeout(resolve,80);
      });
      if (!animating()) { coverStarted=false; return; }
      await model('cover.js');
      if (!animating()) { coverStarted=false; return; }
      cover = await createCover(canvas);
      if (!cover) return;
      drawCover(true);
      $('.scenery').classList.add('live');
      const observer = new ResizeObserver(() => { if (cover?.resize()) drawCover(true); });
      observer.observe(canvas);
      canvas.addEventListener('webglcontextlost', () => {
        observer.disconnect();
        cover=null;
        $('.scenery').classList.remove('live');
        showPoster(slide);
      });
    } catch (e) {
      cover = null;
      console.warn('Using static surface renders',e);
    }
  }
  function progress() {
    tracks.forEach((b,i) => {
      const fraction = i < slide ? 1 : i > slide ? 0 : elapsed / interval;
      b.firstElementChild.style.transform = 'scaleX(' + fraction + ')';
    });
  }
  function showPhoto(i) {
    slide = i;
    elapsed = 0;
    if (cover) drawCover(true);
    else showPoster(i);
    press(tracks, i);
    $('#count').textContent = '0' + (i+1) + ' / 03';
    $('#reel-name').textContent = tasks[i].textContent;
    progress();
  }
  function reelButton() {
    playIcon(play, running, running ? text('Pause illustration','暂停示意动画') : text('Play illustration','播放示意动画'));
  }
  let previous, reelFrame;
  function advance(now) {
    if (!animating()) return;
    elapsed += Math.min(250, Math.max(0,now - previous));
    previous = now;
    if (elapsed >= interval) showPhoto((slide + 1) % photos.length);
    else { progress(); drawCover(); }
    reelFrame = requestAnimationFrame(advance);
  }
  function syncReel() {
    cancelAnimationFrame(reelFrame);
    if (!animating()) return;
    previous = performance.now();
    reelFrame = requestAnimationFrame(advance);
    startCover();
  }
  play.onclick = () => { running = !running; reelButton(); syncReel(); };
  reduce.addEventListener('change', () => {
    if (reduce.matches) { running=false; reelButton(); syncReel(); }
  });
  document.addEventListener('visibilitychange', syncReel);
  tracks.forEach((b,i) => b.onclick = () => showPhoto(i));
  new IntersectionObserver(entries => {
    inView = entries[entries.length-1].intersectionRatio > .1;
    syncReel();
  },{threshold:[0,.1]}).observe($('#home'));

  // The interactive workbench has its own camera and timeline.
  let viewer, sceneIndex = 0, opening = false;
  const sceneStatus = $('#scene-status');
  const retryScene = $('#scene-status button');
  async function openScene() {
    if (viewer || opening) return;
    opening = true;
    retryScene.hidden = true;
    $('#scene-status span').hidden = false;
    try {
      await model('viewer.js');
      viewer = await createTabletop({$, $$, text, press, playIcon, label, load, reduce});
      viewer.choose(sceneIndex);
      sceneStatus.hidden = true;
    } catch (error) {
      console.warn(error);
      viewer = null;
      $('#scene-status span').hidden = true;
      retryScene.hidden = false;
    } finally {
      opening = false;
    }
  }
  retryScene.onclick = openScene;
  const preload = new IntersectionObserver(entries => {
    if (!entries[entries.length-1].isIntersecting) return;
    preload.disconnect();
    openScene();
  }, {rootMargin:'100px 0px'});
  preload.observe($('.stage'));
  function choose(i) {
    sceneIndex = i;
    press(tasks, i);
    if (viewer) viewer.choose(i);
    describe();
  }
  tasks.forEach((button,i) => button.onclick = () => choose(i));
  $('#explore-link').onclick = () => choose(slide);
  for (const a of $$('a[href="#explore"]')) a.addEventListener('click', openScene);

  // A video gets its poster and stream only when the reader approaches it.
  // Keep playback feedback next to the controls, outside the recording.
  function player(el) {
    const status = document.createElement('div');
    status.className = 'media-status';
    status.setAttribute('role','status');
    status.innerHTML = '<span data-zh="正在缓冲…">Buffering…</span> ' +
      '<span data-zh="视频加载失败。">Video unavailable.</span>' +
      '<button data-zh="重试">Retry</button>';
    status.hidden = true;
    el.parentElement.append(status);
    const [buffering, failed, retry] = status.children;
    let timer, stalled;
    function clear() {
      clearTimeout(timer);
      clearTimeout(stalled);
      status.hidden = true;
    }
    function error() {
      clear();
      buffering.hidden = true;
      failed.hidden = retry.hidden = status.hidden = false;
    }
    function waiting() {
      if (el.paused || el.error) return;
      clear();
      timer = setTimeout(() => {
        status.hidden = buffering.hidden = false;
        failed.hidden = retry.hidden = true;
        stalled = setTimeout(() => { retry.hidden = false; }, 5000);
      }, 600);
    }
    el.addEventListener('waiting', waiting);
    el.addEventListener('error', error);
    el.addEventListener('playing', clear);
    el.addEventListener('canplay', clear);
    el.addEventListener('pause', () => { if (!el.error) clear(); });
    function prepare() {
      if (el.hasAttribute('src')) return;
      el.poster = media(el.dataset.poster);
      el.preload = conserve ? 'none' : 'auto';
      el.src = videoSource(el);
    }
    function play(reload=false) {
      clear();
      prepare();
      if (reload || el.error) {
        const time = el.currentTime;
        el.load();
        if (time) el.currentTime = time;
      }
      el.playbackRate = 1;
      el.play().catch(e => {
        // A browser can interrupt autoplay when the reader scrolls away.
        if (e.name !== 'AbortError' && e.name !== 'NotAllowedError') error();
      });
      if (el.readyState < 3) waiting();
    }
    retry.onclick = () => play(true);
    const near = new IntersectionObserver(entries => {
      if (!entries[entries.length-1].isIntersecting) return;
      near.disconnect();
      prepare();
    },{rootMargin:'180px 0px'});
    near.observe(el);
    return {prepare, play};
  }

  // The source clock stops at 45 seconds. The extra 2.5 s are the held frame.
  const race = $('#race'), seek = $('#seek'), raceButton = $('#race-play');
  const replay = player(race);
  const limit = Number(seek.max);
  let clockFrame = 0, seenRace = false;
  function raceLabels() {
    const isOpen = $('#comparison').classList.contains('expanded');
    label($('#race-expand'), isOpen ? text('Exit full screen','退出全屏') : text('Full screen','全屏查看'));
    $('#race-expand use').setAttribute('href', isOpen ? '#shrink' : '#expand');
    playIcon(raceButton, !race.paused, race.paused ? text('Play replay','播放对比') : text('Pause replay','暂停对比'));
  }
  function tick() {
    cancelAnimationFrame(clockFrame);
    const t = Math.min(limit,race.currentTime);
    $('#clock').value = t.toFixed(2) + ' s';
    seek.value = t;
    seek.style.setProperty('--pct', t/limit*100 + '%');
    $('.methods').classList.toggle('finished',t>=6.61);
    if (t>=limit && !race.paused) race.pause();
    if (!race.paused && !document.hidden) clockFrame = requestAnimationFrame(tick);
  }
  function startRace() {
    seenRace = true;
    if (race.currentTime>=limit) race.currentTime = 0;
    replay.play();
  }
  function toggleRace() { race.paused ? startRace() : race.pause(); }
  raceButton.onclick = race.onclick = toggleRace;
  race.onplay = race.onpause = () => { raceLabels(); tick(); };
  race.onseeked = race.ontimeupdate = tick;
  document.addEventListener('visibilitychange', () => { if (document.hidden) race.pause(); });
  seek.oninput = () => { replay.prepare(); race.currentTime = Number(seek.value); tick(); };
  function raceFull(active) {
    $('#comparison').classList.toggle('expanded',active);
    $('.nav').inert = active;
    for (const el of $$('main>section:not(#overview),footer,#overview .context,#overview .comparison-note')) el.inert=active;
    raceLabels();
    $('#race-expand').focus({preventScroll:true});
  }
  $('#race-expand').onclick = () => raceFull(!$('#comparison').classList.contains('expanded'));
  document.addEventListener('keydown',e => {
    if ($('#comparison').classList.contains('expanded') && e.key==='Escape') raceFull(false);
  });
  let raceVisible = false;
  new IntersectionObserver(entries => {
    const e = entries[entries.length-1];
    if (e.intersectionRatio >= .65 && !seenRace && !reduce.matches && !conserve) startRace();
    if (raceVisible && !e.isIntersecting) race.pause();
    raceVisible = e.isIntersecting;
  },{threshold:[0,.65]}).observe(race);
  const watch = $('#watch');
  watch.addEventListener('pointerenter', replay.prepare);
  watch.addEventListener('focus', replay.prepare);
  watch.onclick = () => {
    replay.prepare();
    race.currentTime = 0;
    startRace();
  };

  // These are timestamps in the recorded clip, not controller latencies.
  const redirectVideo = $('#override');
  const directions = $$('.directions li');
  const redirectNotes = [
    ['The arm reaches for the bowl. The original path leads to the cabinet.',
     '机械臂伸向黑碗。原计划的终点在木柜上。'],
    ['RoboDive receives a new instruction and updates the plan while the arm moves.',
     'RoboDive 收到新指令，在机械臂运动中更新计划。'],
    ['The gripper follows the revised path toward the plate.',
     '机械臂沿更新后的路径把黑碗移向盘子。'],
    ['The bowl lands on the plate, following the revised instruction.',
     '机械臂按新指令把黑碗放到了盘子上。']
  ];
  let redirectPhase = -1;
  function showDirection(time) {
    $('#override-time').value = time.toFixed(2)+' s';
    const phase = time < 3.90 ? 0 : time < 5.25 ? 1 : time < 9.35 ? 2 : 3;
    if (phase === redirectPhase) return;
    redirectPhase = phase;
    directions.forEach((item,i) => {
      if (i === (phase ? 1 : 0)) item.setAttribute('aria-current','step');
      else item.removeAttribute('aria-current');
    });
    $('#redirect-note').textContent = text(...redirectNotes[phase]);
  }

  // Each clip owns its playback clock and viewport observer.
  function connectClip(video) {
    const stream = player(video);
    const container = video.parentElement;
    const play = container.querySelector('.play');
    const expand = container.querySelector('.expand-clip');
    const seek = container.querySelector('input');
    let frame = 0, visible = false, resume = !reduce.matches && !conserve, timer;
    function labels() {
      const expanded = container.classList.contains('expanded');
      label(expand, expanded ? text('Exit full screen','退出全屏') : text('Full screen','全屏查看'));
      expand.querySelector('use').setAttribute('href', expanded ? '#shrink' : '#expand');
      playIcon(play,!video.paused,video.paused ? text('Play excerpt','播放节选') : text('Pause excerpt','暂停节选'));
    }
    function progress() {
      cancelAnimationFrame(frame);
      const duration = video.duration || (video === redirectVideo ? 10.35 : 1);
      seek.max = duration;
      seek.value = video.currentTime;
      seek.style.setProperty('--pct', video.currentTime / duration * 100 + '%');
      if (video === redirectVideo) showDirection(video.currentTime);
      if (!video.paused && !document.hidden) frame = requestAnimationFrame(progress);
    }
    seek.oninput = () => { stream.prepare(); video.currentTime = Number(seek.value); progress(); };
    play.onclick = video.onclick = () => {
      clearTimeout(timer);
      resume = video.paused;
      if (resume) stream.play();
      else video.pause();
    };
    video.onplay = video.onpause = () => { labels(); progress(); };
    video.onloadedmetadata = video.onseeked = video.onemptied = progress;
    expand.onclick = () => {
      const expanded = container.classList.toggle('expanded');
      for (let node=container; node!==document.body; node=node.parentElement) {
        for (const item of node.parentElement.children) {
          if (item!==node && item instanceof HTMLElement) item.inert = expanded;
        }
      }
      labels();
      expand.focus({preventScroll:true});
    };
    document.addEventListener('keydown', e => {
      if (e.key==='Escape' && container.classList.contains('expanded')) expand.click();
    });
    function sync() {
      clearTimeout(timer);
      if (!visible || document.hidden || video.closest('[inert]')) {
        video.pause();
        return;
      }
      // Avoid starting clips when a navigation jump passes this section.
      if (resume) timer = setTimeout(() => {
        if (visible && !document.hidden && !video.closest('[inert]')) stream.play();
      }, 220);
    }
    document.addEventListener('visibilitychange', sync);
    new IntersectionObserver(entries => {
      const entry = entries[entries.length-1];
      if (entry.intersectionRatio >= .46) visible = true;
      else if (!entry.isIntersecting) visible = false;
      sync();
    }, {threshold:[0,.46]}).observe(video);
    function change(id) {
      const base = 'assets/demos/demo'+id;
      if (video.dataset.src === base+'.mp4') return;
      video.dataset.src = base+'.mp4';
      video.dataset.poster = base+'.webp';
      if (video.hasAttribute('src')) {
        video.poster = media(video.dataset.poster);
        video.src = videoSource(video);
      }
      resume = !reduce.matches && !conserve;
      sync();
    }
    function restart() {
      clearTimeout(timer);
      resume = true;
      stream.prepare();
      video.currentTime = 0;
      stream.play();
    }
    return {labels,change,prepare:stream.prepare,restart};
  }
  const clips = new Map($$('.clip-player video').map(video => [video.id,connectClip(video)]));
  const demoLink = $('#watch-demo');
  const firstDemo = clips.get('override');
  demoLink.addEventListener('pointerenter',firstDemo.prepare);
  demoLink.addEventListener('focus',firstDemo.prepare);
  demoLink.addEventListener('click',firstDemo.restart);
  const tasksOnFilm = [
    [1, 'One model call plans the reach, grasp and placement.',
        '模型一次规划好伸手、抓取、放置三步。'],
    [3, 'The arm opens a drawer, then turns a stove knob.',
        '机械臂先拉开抽屉，再转动炉灶旋钮。'],
    [4, 'The arm places the white mug on the left plate and the striped mug on the right.',
        '机械臂把白杯放到左盘，再把条纹杯放到右盘。']
  ];
  function describe() {
    const [id,en,cn] = tasksOnFilm[sceneIndex];
    $('#demo-description').textContent = text(en,cn);
    const excerpt = $('#excerpt');
    excerpt.setAttribute('aria-label', tasks[sceneIndex].textContent);
    clips.get('excerpt').change(id);
    clips.forEach(clip => clip.labels());
  }

  // The four lanes illustrate ordering only. All measured times are
  // reported separately, so the playhead is expressed as progress.
  const flow = $('#flow-seek'), flowPlay = $('#flow-play');
  const explanations = [
    ['All four approaches start with the same question. How should the arm reach the bowl?',
     '四组都先规划如何伸手靠近黑碗。'],
    ['In both RoboDive modes, the arm reaches while the model plans the grasp. The second row waits for the full plan.',
     'RoboDive 的两种模式都已经开始伸手，模型仍在规划怎么抓。第二组还在等待完整计划。'],
    ['In the last row, RoboDive (Full-Duplex) receives a new instruction to place the bowl on the plate. The arm keeps moving.',
     '最后一组的 RoboDive（全双工）收到新指令，放置地点从木柜改为盘子。机械臂继续运动。'],
    ['The second row starts the reach. Both RoboDive modes have reached the grasp, but only full-duplex mode has switched to the plate.',
     '第二组开始伸手。RoboDive 的两种模式都已进入抓取阶段，只有全双工模式把目的地改成了盘子。'],
    ['The arm under full-duplex control follows the revised path to the plate.',
     '全双工控制下，机械臂沿更新后的路径把黑碗移向盘子。'],
    ['RoboDive (Full-Duplex) places the bowl on the plate. The second arm is still carrying the bowl.',
     'RoboDive（全双工）已把碗放在盘子上。第二组仍在搬运。'],
    ['The first arm still needs a separate model call to place the bowl.',
     '第一组还要再调用一次模型，才能完成放置。'],
    ['All four runs have finished. In the last row, the robot followed the new instruction.',
     '四组都已完成。最后一组执行了中途收到的新指令。']
  ];
  let playing = false, lastStep = -1, flowFrame, lastTick;
  function paintFlow() {
    const pct = Number(flow.value)/10;
    $('.sequence').style.setProperty('--at',pct+'%');
    const step = [22,29,40,42,60,70,100].filter(t => pct >= t).length;
    if (step!==lastStep) {
      $('#flow-note').textContent = text(...explanations[step]);
      flow.setAttribute('aria-valuetext', $('#flow-note').textContent);
      lastStep = step;
    }
  }
  function flowTick(now) {
    if (!playing) return;
    flow.value = Math.min(1000,Number(flow.value) + Math.max(0,now-lastTick)/11);
    lastTick = now;
    paintFlow();
    if (Number(flow.value)>=1000) setFlow(false);
    else flowFrame = requestAnimationFrame(flowTick);
  }
  function setFlow(active) {
    playing = active;
    cancelAnimationFrame(flowFrame);
    if (playing) {
      if (Number(flow.value)>=1000) flow.value=0;
      lastTick = performance.now();
      flowFrame = requestAnimationFrame(flowTick);
    }
    playIcon(flowPlay,playing,playing ? text('Pause diagram','暂停示意') : text('Play diagram','播放示意'));
    flowPlay.querySelector('span').textContent = flowPlay.title;
    paintFlow();
  }
  flowPlay.onclick = () => setFlow(!playing);
  flow.oninput = () => setFlow(false);
  document.addEventListener('visibilitychange', () => { if (document.hidden) setFlow(false); });
  new IntersectionObserver(entries => {
    if (!entries[entries.length-1].isIntersecting) setFlow(false);
  }).observe($('.sequence'));

  // Links are usable immediately. Check the project ID once in case the repo moved.
  const sourceApi = 'https://api.github.com/repositories/1497469322';
  const revision = 'b3e3a49581b807c5d9843e55f0e26dc0f0fc6c46';
  const duplexRevision = '3b123c18b67e41334d9f00b2a2d4c562dc116b13';
  let upstream = 'https://github.com/VisionChengzhuo/skydive-embodied-harness';
  let lookupStarted = false;
  function destination(path,ref) {
    if (!path || path.startsWith('#')) return upstream+path;
    return upstream+'/blob/'+ref+'/'+path;
  }
  async function resolveSource() {
    if (lookupStarted) return;
    lookupStarted = true;
    try {
      const response = await fetch(sourceApi, {referrerPolicy:'no-referrer',signal:AbortSignal.timeout(3500)});
      if (!response.ok) return;
      const repo = await response.json();
      if (repo.id !== 1497469322 || !/^https:\/\/github\.com\/[\w-]+\/[\w.-]+$/.test(repo.html_url)) return;
      upstream = repo.html_url;
      for (const a of $$('a[data-source]')) a.href = destination(a.dataset.source,a.dataset.ref);
    } catch {
      // Keep the working GitHub links if the lookup times out or is unavailable.
    }
  }
  function sourceLink(link,path,ref=revision) {
    link.dataset.source = path;
    link.dataset.ref = ref;
    link.href = destination(path,ref);
    link.onpointerenter = link.onfocus = link.onclick = resolveSource;
  }
  for (const link of $$('a[data-source]')) {
    sourceLink(link,link.dataset.source,link.dataset.ref === 'duplex' ? duplexRevision : revision);
  }

  const comparisons = $$('.result-switch button');
  let resultIndex = 0;
  function results(i) {
    resultIndex = i;
    press(comparisons,i);
    const ablation = comparisons[i].dataset.view === 'ablation';
    const suites = [
      ['LIBERO-Spatial','10/10','100%','7.39 s','1.10'],
      ['LIBERO-Object','9/10','90%','8.15 s','1.20'],
      ['LIBERO-Goal','7/10','70%','23.65 s','3.50'],
      ['LIBERO-10','7/10','70%','30.45 s','4.20'],
      [text('Overall','总体'),'33/40','82.5%','17.41 s','2.50']
    ];
    const labels = $$('.lane-label');
    const methods = [
      ['4/10','40%','55.03 s','11.40'],
      ['9/10','90%','7.20 s','1.00'],
      ['10/10','100%','5.97 s','1.00'],
      ['10/10','100%','7.76 s','1.00']
    ].map((values,k) => [labels[k].querySelector('b').textContent, ...values]);
    const rows = ablation ? methods : suites;
    const finding = $('#result-finding');
    if (ablation) {
      const modeNames = methods.slice(2).map(([name]) => {
        const span = document.createElement('span');
        span.textContent = name;
        return span;
      });
      finding.replaceChildren(
        text('Both modes solved all ten tasks. ', '两种模式均完成了 10 项任务。'),
        modeNames[0], text(' averaged 5.97 seconds per task. ', '平均用时 5.97 秒。'),
        modeNames[1], text(
          ' lets you redirect the arm as it moves. In a separate test, it averaged 7.76 seconds per task, 1.79 seconds longer.',
          '支持在机械臂运动中随时更改指令，单独测试时平均用时 7.76 秒，比半双工多 1.79 秒。'
        )
      );
    } else finding.textContent = text(
      'RoboDive solved 33 of 40 tasks (82.5%) across four LIBERO suites.',
      'RoboDive 在四个 LIBERO 测试集中完成了 40 项任务中的 33 项（82.5%）。'
    );
    const headers = [ablation ? text('Method','方法') : text('Suite','测试集'), text('Solved','完成数'),text('Success','完成率'),text('Mean time','平均用时'),text('Mean model calls','平均模型调用次数')];
    $('#summary').textContent = ablation ? text(
      'All four configurations used GPT-6.2 Astra (low reasoning effort), two RGB-D cameras and SAM 3. Each ran once per task from the same starting positions.',
      '四组测试均使用 GPT-6.2 Astra（低推理强度）、两台 RGB-D 相机和 SAM 3。每组从相同的初始位置出发，每项任务运行一次。'
    ) : text(
      'We ran each task once with two RGB-D cameras and SAM 3. The Spatial results come from a separate run.',
      '每项任务运行一次，使用两台 RGB-D 相机和 SAM 3。空间任务的结果来自单独一轮测试。'
    );
    if (typeof renderBenchmark === 'function') renderBenchmark({rows, labels, experiment: ablation, zh});
    const table = $('#results table');
    table.replaceChildren();
    const head = table.createTHead().insertRow();
    for (const name of headers) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = name;
      head.append(th);
    }
    const body = table.createTBody();
    for (const data of rows) {
      const row = body.insertRow();
      data.forEach((value,k) => {
        const cell = row.insertCell();
        cell.textContent = value;
        cell.dataset.heading = headers[k];
      });
    }
    const dir = ablation ? 'ablation_v4_streaming' : 'bench_v4_6_streaming';
    sourceLink($('#report'), 'outputs/' + dir + '/report.md');
    const duplexReport = $('#duplex-report');
    duplexReport.hidden = !ablation;
    if (ablation) sourceLink(duplexReport, 'outputs/ablation/report.md', duplexRevision);
  }
  comparisons.forEach((b,i) => b.onclick = () => results(i));

  const language = $('#language');
  function translate() {
    document.documentElement.lang = zh ? 'zh-CN' : 'en';
    document.title = text(englishTitle, 'RoboDive — 面向机器人的 Skydive 式全双工流式执行框架');
    label(language, text('切换到中文','Switch to English'));
    language.querySelector('span').textContent = text('中','EN');
    $$('[data-zh]').forEach(el => {
      el.dataset.en ??= el.textContent;
      el.textContent = text(el.dataset.en, el.dataset.zh);
    });
    $$('[data-label-zh]').forEach(el => {
      el.dataset.labelEn ??= el.getAttribute('aria-label');
      label(el, text(el.dataset.labelEn, el.dataset.labelZh));
    });
    $('#reel-name').textContent = tasks[slide].textContent;
    reelButton();
    raceLabels();
    if (viewer) viewer.labels();
    lastStep = -1;
    setFlow(playing);
    redirectPhase = -1;
    showDirection(redirectVideo.currentTime);
    describe();
    results(resultIndex);
  }
  language.onclick = () => {
    zh = !zh;
    const lang = zh ? 'zh' : 'en';
    try { localStorage.setItem('skydive-language', lang); } catch {}
    const url = new URL(location.href);
    url.searchParams.set('lang',lang);
    // Some browsers restrict URL changes when opening the offline file.
    try { history.replaceState(history.state, '', url.href); } catch {}
    translate();
  };
  addEventListener('popstate', () => {
    const next = prefersChinese();
    if (next === zh) return;
    zh = next;
    translate();
  });
  translate();
  showPhoto(0);
})();
