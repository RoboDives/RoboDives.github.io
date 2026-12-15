(() => {
  'use strict';
  const $ = selector => document.querySelector(selector);
  const $$ = selector => [...document.querySelectorAll(selector)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  let zh = false;
  try { zh = localStorage.getItem('skydive-language') === 'zh'; } catch {}
  const text = (english, chinese) => zh ? chinese : english;
  const media = path => window.siteMedia?.[path] || path;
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
      el.src = media(el.dataset.src);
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
    for (const el of $$('main>section:not(#overview),footer,#overview .context')) el.inert=active;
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

  const demos = [
    {id:6, name:['Mid-flight chase','运动中追踪'], desc:[
      'The bowl moves 13.78 cm. The gripper changes course without stopping.',
      '黑碗移动了 13.78 厘米，夹爪在接近途中调整了方向，全程没有停顿。']},
    {id:2, name:['Grasp recovery','抓取纠偏'], desc:[
      'A 6 cm disturbance interrupts a grasp. Watch the controller detect the miss, then try again from the new position.',
      '抓取时，目标被挪动了 6 厘米。控制器检测到抓空后，根据目标的新位置再次尝试。']},
    {id:3, name:['Drawer and stove','抽屉与炉灶'], desc:[
      'The robot opens a drawer and operates a stove control. Each mechanism constrains the direction the gripper can move.',
      '机械臂拉开抽屉并操作炉灶开关。两种机构分别限制了夹爪的运动方向。']},
    {id:4, name:['Two-mug sequence','连续摆放双杯'], desc:[
      'The arm places the white mug on the left plate and the striped mug on the right. The planner looks ahead while the first move is underway.',
      '机械臂把白杯放在左盘，把黄白条纹杯放在右盘。第一段动作执行时，规划器已经开始准备下一段。']},
    {id:1, name:['Single-turn pickup','单轮抓取'], desc:[
      'One planning turn takes the black bowl from the cookie box to the plate. The inset shows the wrist camera during the grasp.',
      '一次规划完成从饼干盒上拿起黑碗并放到盘中的动作。画中画显示抓取时的腕部相机视角。']}
  ];
  const video = $('#demos video');
  const excerpt = player(video);
  const clipPlayer = $('#excerpt-player'), clipSeek = $('#excerpt-seek');
  const clipPlay = $('#excerpt-play'), clipExpand = $('#excerpt-expand');
  let clipFrame = 0;
  function clipLabels() {
    const expanded = clipPlayer.classList.contains('expanded');
    label(clipExpand, expanded ? text('Exit full screen','退出全屏') : text('Full screen','全屏查看'));
    clipExpand.querySelector('use').setAttribute('href', expanded ? '#shrink' : '#expand');
    playIcon(clipPlay, !video.paused, video.paused ? text('Play excerpt','播放节选') : text('Pause excerpt','暂停节选'));
  }
  function clipProgress() {
    cancelAnimationFrame(clipFrame);
    const duration = video.duration || 1;
    clipSeek.max = duration;
    clipSeek.value = video.currentTime;
    clipSeek.style.setProperty('--pct', video.currentTime / duration * 100 + '%');
    if (!video.paused && !document.hidden) clipFrame = requestAnimationFrame(clipProgress);
  }
  clipSeek.oninput = () => { excerpt.prepare(); video.currentTime = Number(clipSeek.value); clipProgress(); };
  clipPlay.onclick = video.onclick = () => video.paused ? excerpt.play() : video.pause();
  video.onplay = video.onpause = () => { clipLabels(); clipProgress(); };
  video.onloadedmetadata = video.onseeked = clipProgress;
  clipExpand.onclick = () => {
    const expanded = clipPlayer.classList.toggle('expanded');
    for (const el of $$('.nav,main>section:not(#demos),footer,#recordings')) el.inert = expanded;
    clipLabels();
    clipExpand.focus({preventScroll:true});
  };
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && clipPlayer.classList.contains('expanded')) clipExpand.click();
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) video.pause(); });
  let selected = 0;
  const recordings = demos.map((d,i) => {
    const b = document.createElement('button');
    b.setAttribute('aria-controls', 'excerpt');
    b.onclick = () => {
      started = true;
      if (i !== selected) {
        selected = i;
        const base = 'assets/demos/demo' + d.id;
        video.poster = media(base + '.webp');
        video.src = media(base + '.mp4');
        describe();
      }
      video.currentTime = 0;
      excerpt.play();
    };
    $('#recordings').append(b);
    return b;
  });
  function describe() {
    clipLabels();
    press(recordings, selected);
    recordings.forEach((b,i) => { b.textContent = text(...demos[i].name); });
    $('#demo-description').textContent = text(...demos[selected].desc);
    video.setAttribute('aria-label', text(...demos[selected].name));
  }
  let started = false;
  new IntersectionObserver((entries) => {
    const e = entries[entries.length-1];
    if (e.intersectionRatio >= .5 && !started && !reduce.matches && !conserve) {
      started = true;
      excerpt.play();
    } else if (!e.isIntersecting) video.pause();
  }, { threshold: [0, .5] }).observe(video);

  // Look up the upstream project by its stable GitHub ID only when a reader
  // opens a source link. The page and the offline version need no network.
  const sourceApi = 'https://api.github.com/repositories/1497469322';
  const revision = 'b3e3a49581b807c5d9843e55f0e26dc0f0fc6c46';
  let upstream;
  function sourceLink(link, path) {
    const file = path && !path.startsWith('#');
    link.href = file ? sourceApi + '/contents/' + path + '?ref=' + revision : sourceApi + path;
    link.onclick = async event => {
      event.preventDefault();
      const separate = link.target === '_blank' || event.ctrlKey || event.metaKey || event.shiftKey;
      const tab = separate && window.open('about:blank', '_blank');
      if (tab) tab.opener = null;
      let destination = link.href;
      try {
        upstream ??= fetch(sourceApi, {referrerPolicy:'no-referrer', signal:AbortSignal.timeout(6000)})
          .then(response => response.json()).then(repo => {
            if (repo.id !== 1497469322 || !repo.html_url.startsWith('https://github.com/')) throw Error();
            return repo.html_url;
          });
        destination = await upstream + (file ? '/blob/' + revision + '/' + path : path);
      } catch {
        upstream = undefined;
      }
      (tab || window).location.assign(destination);
    };
  }
  for (const link of $$('a[data-source]')) sourceLink(link, link.dataset.source);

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
    const methods = [
      [text('Single move','单步规划'),'4/10','40%','55.03 s','11.40'],
      [text('Batch planning','批量规划'),'9/10','90%','7.20 s','1.00'],
      [text('Streaming','流式规划'),'10/10','100%','5.97 s','1.00']
    ];
    const rows = ablation ? methods : suites;
    const headers = [ablation ? text('Method','方法') : text('Suite','测试集'), text('Solved','完成数'),text('Success','完成率'),text('Mean time','平均用时'),text('Mean VLM turns','平均模型调用轮数')];
    $('#summary').textContent = ablation ? text(
      'We ran GPT-6.2 Astra with low reasoning effort, two RGB-D cameras and SAM 3. Each method ran once on each of the ten LIBERO-Spatial tasks, starting from the same positions.',
      '项目使用 GPT-6.2 Astra（低推理强度）、双路 RGB-D 相机和 SAM 3。三种规划方法从相同初始状态出发，在 LIBERO-Spatial 的 10 个任务上各运行一次。'
    ) : text(
      'The arm completed 33 of 40 tasks (82.5%). Each task ran once, using two RGB-D cameras and SAM 3 for perception.',
      '40 个任务各测试一次，完成 33 个，完成率为 82.5%。机械臂通过两台 RGB-D 相机和 SAM 3 感知环境。'
    );
    if (typeof renderBenchmark === 'function') renderBenchmark({rows, experiment: ablation, zh});
    const table = $('table');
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
  }
  comparisons.forEach((b,i) => b.onclick = () => results(i));

  const language = $('#language');
  function translate() {
    document.documentElement.lang = zh ? 'zh-CN' : 'en';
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
    describe();
    results(resultIndex);
  }
  language.onclick = () => {
    zh = !zh;
    try { localStorage.setItem('skydive-language', zh ? 'zh' : 'en'); } catch {}
    translate();
  };
  translate();
  showPhoto(0);
})();
