// Four suites and the first three control modes use b3e3a49581b807c5d9843e55f0e26dc0f0fc6c46.
// Per-task tables use the report's task IDs, one trial per task.
const renderBenchmark = (() => {
  // Time in seconds, model turns, success, task in English and Chinese.
  const trials = [
    [7.3, 1, 1, "Pick up the black bowl between the plate and the ramekin and place it on the plate.", "把餐盘和烤盅之间的黑碗放到盘子上。"],
    [6.9, 1, 1, "Pick up the black bowl next to the ramekin and place it on the plate.", "把烤盅旁边的黑碗放到盘子上。"],
    [6.4, 1, 1, "Pick up the black bowl from table center and place it on the plate.", "把桌面中央的黑碗放到盘子上。"],
    [6.9, 1, 1, "Pick up the black bowl on the cookie box and place it on the plate.", "把饼干盒上的黑碗放到盘子上。"],
    [12.0, 2, 1, "Pick up the black bowl in the top drawer of the wooden cabinet and place it on the plate.", "从木柜最上层的抽屉里取出黑碗，放到盘子上。"],
    [7.1, 1, 1, "Pick up the black bowl on the ramekin and place it on the plate.", "把烤盅上的黑碗放到盘子上。"],
    [6.8, 1, 1, "Pick up the black bowl next to the cookie box and place it on the plate.", "把饼干盒旁边的黑碗放到盘子上。"],
    [7.2, 1, 1, "Pick up the black bowl on the stove and place it on the plate.", "把炉灶上的黑碗放到盘子上。"],
    [7.3, 1, 1, "Pick up the black bowl next to the plate and place it on the plate.", "把盘子旁边的黑碗放到盘子上。"],
    [6.0, 1, 1, "Pick up the black bowl on the wooden cabinet and place it on the plate.", "把木柜上的黑碗放到盘子上。"],
    [7.8, 1, 0, "Pick up the alphabet soup and place it in the basket.", "把字母意面汤罐头放进篮子里。"],
    [22.8, 3, 1, "Pick up the cream cheese and place it in the basket.", "把奶油奶酪放进篮子里。"],
    [5.5, 1, 1, "Pick up the salad dressing and place it in the basket.", "把沙拉酱放进篮子里。"],
    [4.8, 1, 1, "Pick up the BBQ sauce and place it in the basket.", "把烧烤酱放进篮子里。"],
    [11.0, 1, 1, "Pick up the ketchup and place it in the basket.", "把番茄沙司放进篮子里。"],
    [8.5, 1, 1, "Pick up the tomato sauce and place it in the basket.", "把番茄调味酱放进篮子里。"],
    [5.2, 1, 1, "Pick up the butter and place it in the basket.", "把黄油放进篮子里。"],
    [5.5, 1, 1, "Pick up the milk and place it in the basket.", "把牛奶放进篮子里。"],
    [5.0, 1, 1, "Pick up the chocolate pudding and place it in the basket.", "把巧克力布丁放进篮子里。"],
    [5.4, 1, 1, "Pick up the orange juice and place it in the basket.", "把橙汁放进篮子里。"],
    [14.3, 3, 0, "Open the middle drawer of the cabinet.", "拉开柜子中间的抽屉。"],
    [5.6, 1, 1, "Put the bowl on the stove.", "把碗放到炉灶上。"],
    [37.0, 5, 1, "Put the wine bottle on top of the cabinet.", "把葡萄酒瓶放到柜顶。"],
    [47.5, 7, 1, "Open the top drawer and put the bowl inside.", "拉开最上层的抽屉，把碗放进去。"],
    [4.7, 1, 1, "Put the bowl on top of the cabinet.", "把碗放到柜顶。"],
    [32.1, 5, 0, "Push the plate to the front of the stove.", "把盘子推到炉灶前面。"],
    [8.0, 1, 1, "Put the cream cheese in the bowl.", "把奶油奶酪放进碗里。"],
    [60.4, 10, 0, "Turn on the stove.", "打开炉灶。"],
    [22.4, 1, 1, "Put the bowl on the plate.", "把碗放到盘子上。"],
    [4.5, 1, 1, "Put the wine bottle on the rack.", "把葡萄酒瓶放到架子上。"],
    [12.9, 2, 1, "Put both the alphabet soup and the tomato sauce in the basket.", "把字母意面汤罐头和番茄调味酱放进篮子里。"],
    [44.0, 6, 1, "Put both the cream cheese box and the butter in the basket.", "把盒装奶油奶酪和黄油放进篮子里。"],
    [18.3, 3, 1, "Turn on the stove and put the moka pot on it.", "打开炉灶，把摩卡壶放上去。"],
    [63.7, 10, 0, "Put the black bowl in the bottom drawer of the cabinet and close it.", "把黑碗放进最下层的抽屉，再关上抽屉。"],
    [8.9, 2, 1, "Put the white mug on the left plate and put the yellow and white mug on the right plate.", "把白杯放到左边的盘子上，把黄白相间的杯子放到右边的盘子上。"],
    [16.0, 3, 0, "Pick up the book and place it in the back compartment of the caddy.", "把书放进收纳盒后面的隔层。"],
    [13.7, 2, 1, "Put the white mug on the plate and put the chocolate pudding to the right of the plate.", "把白杯放在盘子上，把巧克力布丁放在盘子右侧。"],
    [11.9, 2, 1, "Put both the alphabet soup and the cream cheese box in the basket.", "把字母意面汤罐头和盒装奶油奶酪放进篮子里。"],
    [14.2, 2, 1, "Put both moka pots on the stove.", "把两个摩卡壶放到炉灶上。"],
    [100.9, 10, 0, "Put the yellow and white mug in the microwave and close it.", "把黄白相间的杯子放进微波炉，关上炉门。"]
  ];
  // Matched spatial tasks (init_state_id 0), ordered by method.
  // [seconds, success, model calls]. The reports round individual times to 0.1 s
  // and calculate the 0.01 s means from unrounded times.
  const matched = [
    [[41.8,1,9], [63.1,1,12], [54.9,0,12], [64.3,0,12], [44.1,1,9], [63.6,1,12], [56.7,0,12], [59.8,0,12], [46.0,0,12], [56.1,0,12]],
    [[7.9,1,1], [6.5,1,1], [5.9,1,1], [7.0,1,1], [9.2,1,1], [7.5,0,1], [6.3,1,1], [8.4,1,1], [6.0,1,1], [7.2,1,1]],
    [[4.9,1,1], [5.9,1,1], [6.2,1,1], [4.5,1,1], [9.3,1,1], [7.9,1,1], [5.1,1,1], [5.2,1,1], [4.9,1,1], [5.8,1,1]],
    // Separate full-duplex run from outputs/ablation/report.md at 3b123c18b67e41334d9f00b2a2d4c562dc116b13.
    [[7.2,1,1], [7.3,1,1], [8.9,1,1], [7.2,1,1], [7.8,1,1], [7.2,1,1], [9.9,1,1], [8.9,1,1], [5.6,1,1], [7.4,1,1]]
  ];
  // FlashRUA Appendix C, Tables 8–9. The paper reports wall time for all
  // attempts. Its controller and inputs differ from our matched runs above.
  const flash = [
    {steps:8, mean:1343.6, runs:[[1071,0],[902.8,0],[1626.7,1],[2041.3,0],[2283.6,0],[1515.3,0],[669.8,0],[1240.5,1],[723.6,0],[1361,0]]},
    {steps:12, mean:337.9, runs:[[117,1],[550,0],[205.1,0],[242.1,1],[971.6,0],[326.6,0],[147.8,1],[197.8,1],[218.1,1],[402.4,0]]}
  ];
  let selectedTrial = 0;
  let matchedTask = -1;
  return function renderBenchmark({rows, labels, experiment, zh}) {
    const chart = document.getElementById('chart');
    const t = (en,cn) => zh ? cn : en;
    const description = i => trials[i][zh ? 4 : 3];
    const outcome = ok => ok ? t('Solved','已完成') : t('Unsolved','未完成');
    const taskLabel = id => t('Task ' + id,'任务 ' + id);
    const seconds = (n, decimals = 1) => n.toFixed(decimals) + t(' s',' 秒');
    chart.className = experiment ? 'time-bars' : 'task-map';
    if (experiment) {
      chart.innerHTML = `
        <div class="plot-heading">
          <label for="trial-selection">RoboDive · LIBERO-Spatial</label>
          <div class="plot-picker">
            <select id="trial-selection" aria-label="${t('Compare methods on','选择对照任务')}">
              <option value="-1">${t('Mean of 10 tasks','十项任务平均值')}</option>
              ${trials.slice(0,10).map((_,i) => '<option value="'+i+'">'+taskLabel(i)+'</option>').join('')}
            </select>
          </div>
        </div>
        <div class="time-scale" aria-hidden="true"><span>${t('Approach','规划方式')}</span><span class="outcome-label"></span><span>${t('Model calls','模型调用次数')}</span><div>
          ${[0,10,20,30,40,50,60,70].map(s=>'<span>'+s+'</span>').join('')}
        </div><span>${t('Seconds','秒')}</span></div>
        ${rows.map(([name],i) => `<div class="time-row${i===3 ? ' duplex' : i===2 ? ' streaming' : ''}">
          <div class="method-name"><b>${name}</b></div>
          <span class="outcome"></span><span class="calls"></span>
          <div class="time-track"><i></i></div><b class="time-value"></b>
        </div>`).join('')}
        <p class="trial-note" aria-live="polite"></p>
        <details class="study">
          <summary>${t('Results from the FlashRUA paper','FlashRUA 论文结果')}</summary>
          <div class="study-heading">
            <h3 id="study-heading">${t('Evaluation setup','评测设置')}</h3>
            <a class="text-link" href="https://arxiv.org/html/2612.13580v4#A3.T8" target="_blank" rel="noopener">${t('FlashRUA, Tables 8–9','FlashRUA 表 8–9')} ↗</a>
          </div>
          <p>${t(
            'The FlashRUA team ran the same ten tasks with RGB images, their own controller and GPT-6.2 Astra at medium reasoning effort.',
            'FlashRUA 团队在相同的 10 项任务上使用 RGB 图像、自研控制器和 GPT-6.2 Astra（中等推理强度）。'
          )}</p>
          <div class="study-row study-labels"><span>${t('Replanning interval','重新规划间隔')}</span><span class="outcome-label"></span><span class="wall-label"></span></div>
          ${flash.map(({steps},i)=>`<div class="study-row">
            <span>${i ? t('Clock-only','定时规划') : t('Step-wise','逐步规划')} <small>${t('every '+steps+' steps','每 '+steps+' 步')}</small></span>
            <span class="study-outcome"></span><span class="study-time"></span>
          </div>`).join('')}
        </details>`;
      chart.querySelectorAll('.method-name').forEach((cell,i) => {
        const reference = labels[i].querySelector('.citation');
        if (reference) cell.append(reference.cloneNode(true));
        else {
          const link = document.createElement('a');
          link.href = '#method';
          link.textContent = i === 3 ? t('Full-duplex control','全双工控制') : t('Start when step 1 is ready', '第一步通过检查就动');
          cell.append(link);
        }
      });
      const picker = chart.querySelector('select');
      const update = () => {
        matchedTask = Number(picker.value);
        const average = matchedTask < 0;
        const result = (ok,total,solved) => average
          ? Math.round(solved/total*100)+'% <small>'+solved+'/'+total+'</small>'
          : outcome(ok);
        chart.querySelectorAll('.outcome-label').forEach(el=>{
          el.textContent = average ? t('Success rate','完成率') : t('Outcome','结果');
        });
        chart.querySelector('.wall-label').textContent = average ? t('Mean wall time','平均总用时') : t('Wall time','总用时');
        chart.querySelectorAll('.time-row').forEach((row,i) => {
          const [duration, ok, calls] = average ? [parseFloat(rows[i][3]),1,Number(rows[i][4])] : matched[i][matchedTask];
          row.querySelector('.calls').textContent = t(calls + (calls === 1 ? ' call' : ' calls'), calls + ' 次调用');
          const bar = row.querySelector('i');
          bar.classList.toggle('miss', !ok);
          bar.style.width = duration / 70 * 100 + '%';
          row.querySelector('.time-value').textContent = seconds(duration, average ? 2 : 1);
          row.querySelector('.outcome').innerHTML = result(ok, matched[i].length, matched[i].filter(r=>r[1]).length);
        });
        chart.querySelectorAll('.study-row:not(.study-labels)').forEach((row,i)=>{
          const {mean,runs}=flash[i];
          const [duration,ok] = average ? [mean,null] : runs[matchedTask];
          row.querySelector('.study-outcome').innerHTML = result(ok, runs.length, runs.filter(r=>r[1]).length);
          row.querySelector('.study-time').textContent = seconds(duration);
        });
        chart.querySelector('.trial-note').textContent = average
          ? t('Each average covers all ten runs.', '每组平均用时按全部 10 次运行计算。')
          : description(matchedTask);
      };
      picker.value = String(matchedTask);
      picker.onchange = update;
      update();
      return;
    }

    const ids = trials.slice(0,10).map((_,i) => '<span>'+i+'</span>').join('');
    chart.innerHTML = `
      <div class="plot-heading">
        <span>${t('Circle area shows elapsed time. Select a circle to inspect a task.', '圆的面积表示用时。点选圆点查看任务详情。')}</span>
        <div class="plot-key">
          <span><i></i>${outcome(true)}</span>
          <span><i class="miss"></i>${outcome(false)}</span>
        </div>
      </div>
      <div class="task-axis" aria-hidden="true">
        <span>${t('Task ID','任务编号')}</span>${ids}<span>${t('Solved','完成率')}</span>
      </div>
      <div class="task-grid" role="group" aria-label="${t('Trial details. Use arrow keys to move between tasks.', '逐项结果。可按方向键切换任务。')}"></div>
      <div class="trial-readout">
        <div class="trial-meta"></div>
        <p></p>
      </div>`;
    const grid = chart.querySelector('.task-grid');
    const meta = chart.querySelector('.trial-meta');
    const detail = chart.querySelector('.trial-readout p');
    // Equal area per second across all suites, including failed attempts.
    const longest = Math.max(...trials.map(trial => trial[0]));
    const info = index => {
      const [duration, turns, ok] = trials[index];
      return [
        rows[Math.floor(index/10)][0], taskLabel(index%10), outcome(ok),
        seconds(duration), turns + t(turns === 1 ? ' model turn' : ' model turns',' 轮规划')
      ];
    };
    const cells = [];
    function activate(index) {
      const old = cells[selectedTrial];
      if (index === selectedTrial && old.tabIndex === 0) return;
      old.tabIndex = -1;
      old.setAttribute('aria-pressed','false');
      selectedTrial = index;
      cells[index].tabIndex = 0;
      cells[index].setAttribute('aria-pressed','true');
      meta.innerHTML = info(index).map(label => '<span>'+label+'</span>').join('');
      detail.textContent = description(index);
    }
    rows.slice(0,4).forEach(([suite, , rate],i) => {
      const row = document.createElement('div');
      row.className = 'task-row';
      row.innerHTML = '<b>'+suite+'</b><span class="solve-rate">'+rate+'</span>';
      for (let j=0; j<10; j++) {
        const index = i*10+j;
        const [duration, , ok] = trials[index];
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.setAttribute('aria-label', [...info(index),description(index)].join(t(', ','，')));
        cell.setAttribute('aria-pressed','false');
        cell.tabIndex = -1;
        const circle = document.createElement('i');
        if (!ok) circle.className = 'miss';
        circle.style.setProperty('--diameter',Math.sqrt(duration/longest));
        cell.append(circle);
        cell.onpointerenter = e => {
          if (e.pointerType === 'mouse' && !grid.querySelector(':focus-visible')) activate(index);
        };
        cell.onclick = cell.onfocus = () => activate(index);
        cell.onkeydown = e => {
          const keys = {
            ArrowRight:index+1, ArrowLeft:index-1,
            ArrowUp:index-10, ArrowDown:index+10,
            Home:index-j, End:index-j+9
          };
          if (typeof keys[e.key] !== 'number') return;
          e.preventDefault();
          const next = keys[e.key];
          if (cells[next]) {
            activate(next);
            cells[next].focus();
          }
        };
        cells.push(cell);
        row.append(cell);
      }
      grid.append(row);
    });
    activate(selectedTrial);
  };
})();
