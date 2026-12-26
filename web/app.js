/* Olist Delivery Explorer. Reads window.OLIST (data.js), a summary of the project's Gold tables. */
(() => {
  "use strict";

  // ---------- Data ----------
  const load = ({ columns, rows }) => rows.map((row) => Object.fromEntries(columns.map((name, i) => [name, row[i]])));
  const data = Object.fromEntries(Object.entries(window.OLIST).map(([name, table]) => [name, load(table)]));

  const STATES = {
    AC: "Acre", AL: "Alagoas", AM: "Amazonas", AP: "Amapá", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal",
    ES: "Espírito Santo", GO: "Goiás", MA: "Maranhão", MG: "Minas Gerais", MS: "Mato Grosso do Sul", MT: "Mato Grosso",
    PA: "Pará", PB: "Paraíba", PE: "Pernambuco", PI: "Piauí", PR: "Paraná", RJ: "Rio de Janeiro", RN: "Rio Grande do Norte",
    RO: "Rondônia", RR: "Roraima", RS: "Rio Grande do Sul", SC: "Santa Catarina", SE: "Sergipe", SP: "São Paulo", TO: "Tocantins",
  };
  // Display names for spellings in the source data. The Gold tables keep the original names.
  const CATEGORY_NAMES = {
    fashio_female_clothing: "Fashion female clothing",
    costruction_tools_garden: "Construction tools garden",
    costruction_tools_tools: "Construction tools",
    home_confort: "Home comfort",
    portateis_cozinha_e_preparadores_de_alimentos: "Portable kitchen appliances",
    cds_dvds_musicals: "CDs, DVDs, musicals", dvds_blu_ray: "DVDs, Blu-ray", pc_gamer: "PC gamer",
  };
  const categoryName = (key) => CATEGORY_NAMES[key] || (key[0].toUpperCase() + key.slice(1)).replaceAll("_", " ");

  const MONTHS = [...new Set(data.stateMonths.map((r) => r.month))].sort();
  const MIN_REVIEWS = 30; // Below this, an average says little

  /** Add up counts first and divide afterwards, so averages stay correct for any selection. */
  function measure(rows) {
    const t = { orders: 0, sales: 0, delivered: 0, late: 0, reviewed: 0, review_sum: 0, low: 0 };
    for (const row of rows) for (const key in t) t[key] += row[key] || 0;
    t.aov = t.sales / t.orders;
    t.lateRate = t.late / t.delivered;
    t.review = t.review_sum / t.reviewed;
    t.lowRate = t.low / t.reviewed;
    return t;
  }
  const inMonth = (rows, month) => (month ? rows.filter((r) => r.month === month) : rows);
  const byMonth = (rows) => MONTHS.map((m) => measure(rows.filter((r) => r.month === m)));
  const group = (rows, key) => rows.reduce((map, r) => map.set(r[key], [...(map.get(r[key]) || []), r]), new Map());

  const stateRows = group(data.stateMonths, "state");
  const categoryRows = group(data.categoryMonths, "category");
  const stateRank = [...stateRows.keys()].sort((a, b) => measure(stateRows.get(b)).sales - measure(stateRows.get(a)).sales);
  const brazil = measure(data.stateMonths);

  // ---------- Formatting ----------
  const known = (value, text) => (Number.isFinite(value) ? text(value) : "–");
  const int = (v) => Math.round(v).toLocaleString("en-US");
  const money = (v) => known(v, () => (v >= 1e6 ? `R$${(v / 1e6).toFixed(2)}M` : v >= 1e4 ? `R$${int(v / 1e3)}k` : `R$${int(v)}`));
  const pct = (v) => known(v, () => `${(v * 100).toFixed(1)}%`);
  const score = (v) => known(v, () => v.toFixed(2));
  const NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  const monthName = (m) => `${NAMES[m.slice(5) - 1]} ${m.slice(0, 4)}`;
  const monthShort = (m) => `${NAMES[m.slice(5) - 1].slice(0, 3)} ${m.slice(0, 4)}`;
  const periodName = () => (month ? monthName(month) : "January 2017 to August 2018");

  // ---------- Page state ----------
  const main = document.getElementById("main");
  const tip = document.getElementById("tip");
  const $ = (selector, root = main) => root.querySelector(selector);
  let month = null; // null means all months
  let refresh = () => {}; // Redraws the parts of the page that depend on the month
  let redraw = []; // Charts to draw again when the window changes size

  function showTip(event, html) {
    tip.innerHTML = html;
    tip.hidden = false;
    const { width, height } = tip.getBoundingClientRect();
    const left = event.clientX + 16 + width > innerWidth ? event.clientX - width - 16 : event.clientX + 16;
    tip.style.left = `${Math.max(8, left)}px`;
    tip.style.top = `${Math.max(8, event.clientY - height - 12)}px`;
  }
  const hideTip = () => { tip.hidden = true; };

  function chart(element, draw) {
    const run = () => { if (element.isConnected) draw(element, element.clientWidth); };
    redraw.push(run);
    run();
  }

  // ---------- Building blocks ----------
  const kpi = (value, label) => `<div><strong class="big">${value}</strong><span>${label}</span></div>`;
  const spark = (values) => {
    const max = Math.max(...values);
    return `<span class="spark ${month ? "" : "all"}" aria-hidden="true">${values.map((v, i) => `<i class="${MONTHS[i] === month ? "on" : ""}" style="height:${(100 * v) / max}%"></i>`).join("")}</span>`;
  };
  const tableView = (head, rows) => `<details><summary>View as table</summary><div class="scroll"><table><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table></div></details>`;

  function stateCard(code, rank) {
    const rows = stateRows.get(code);
    const t = measure(inMonth(rows, month));
    return `<a class="state" href="#/states/${code}" aria-label="${STATES[code]}: ${money(t.sales)} in sales, ${pct(t.lateRate)} late, average review ${score(t.review)}">
      <b>${rank}</b><span><strong>${STATES[code]}</strong><small>${int(t.orders)} orders</small></span>
      ${spark(byMonth(rows).map((m) => m.sales))}
      <span class="right"><strong>${money(t.sales)}</strong><small>${pct(t.lateRate)} late</small></span>
      <span class="more" aria-hidden="true"><span>${STATES[code]}</span>
        <span><em>Orders</em>${int(t.orders)}</span><span><em>Average</em>${money(t.aov)}</span>
        <span><em>Late</em>${pct(t.lateRate)}</span><span><em>Review</em>${score(t.review)}</span></span></a>`;
  }

  /** Line chart over the 20 months. Clicking a month selects it when `pick` is set. */
  function monthChart(element, { series, format, label, height = 260, notes = [], area = false, pick = false, min = 0 }) {
    chart(element, (el, width) => {
      const pad = { l: 58, r: series.length > 1 && width >= 560 ? 130 : 22, t: 34, b: 28 };
      const w = width - pad.l - pad.r;
      const h = height - pad.t - pad.b;
      const top = Math.max(...series.flatMap((s) => s.values.filter(Number.isFinite)));
      const step = niceStep((top - min) / 4);
      const max = Math.ceil(top / step) * step;
      const x = (i) => pad.l + (i * w) / (MONTHS.length - 1);
      const y = (v) => pad.t + h - ((v - min) / (max - min)) * h;
      let svg = "";
      for (let v = min; v <= max + step / 2; v += step) svg += `<line class="grid" x1="${pad.l}" x2="${pad.l + w}" y1="${y(v)}" y2="${y(v)}"/><text x="${pad.l - 10}" y="${y(v) + 4}" text-anchor="end">${format(v)}</text>`;
      const every = w < 300 ? 9 : w < 480 ? 6 : 3;
      MONTHS.forEach((m, i) => { if (i % every === 0) svg += `<text x="${x(i)}" y="${height - 6}" text-anchor="middle">${monthShort(m)}</text>`; });
      if (month && pick) svg += `<rect class="band" style="opacity:.2" x="${x(MONTHS.indexOf(month)) - w / 40}" y="${pad.t}" width="${w / 20}" height="${h}"/>`;
      series.forEach((s) => {
        // A month without a value leaves a gap, because drawing it as zero would be wrong
        let line = "";
        s.values.forEach((v, i) => {
          if (!Number.isFinite(v)) return;
          const joined = Number.isFinite(s.values[i - 1]);
          line += `${joined ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
          if (!joined && !Number.isFinite(s.values[i + 1])) svg += `<circle cx="${x(i)}" cy="${y(v)}" r="2.5" style="fill:${s.color}"/>`;
          s.end = [x(i), y(v)];
        });
        if (area) svg += `<path d="${line}L${x(MONTHS.length - 1)},${y(min)}L${x(0)},${y(min)}Z" style="fill:${s.color}" opacity=".13"/>`;
        svg += `<path d="${line}" fill="none" style="stroke:${s.color}" stroke-width="2.2" stroke-linejoin="round"/>`;
      });
      if (series.length > 1 && width >= 560) {
        // Move the end labels apart when the lines finish close together
        const sorted = [...series].sort((a, b) => a.end[1] - b.end[1]);
        const gap = Math.max(0, 18 - (sorted[1].end[1] - sorted[0].end[1])) / 2;
        sorted.forEach((s, i) => { svg += `<circle cx="${s.end[0]}" cy="${s.end[1]}" r="4" style="fill:${s.color}"/><text class="strong" x="${s.end[0] + 10}" y="${s.end[1] + 5 + (i ? gap : -gap)}">${s.name}</text>`; });
      }
      notes.forEach((n) => {
        const i = MONTHS.indexOf(n.month);
        const py = y(series[0].values[i]);
        const side = i > 14 ? "end" : "start";
        svg += `<circle cx="${x(i)}" cy="${py}" r="5" style="fill:${series[0].color};stroke:var(--card)" stroke-width="2"/><text class="strong" x="${x(i) + (side === "end" ? -12 : 12)}" y="${py - 6}" text-anchor="${side}">${n.text}</text>`;
      });
      svg += `<rect class="band" data-hover x="-99" y="${pad.t}" width="${w / 20}" height="${h}" visibility="hidden"/>`;
      const legend = series.length > 1 && width < 560 ? `<div class="legend">${series.map((s) => `<span><b style="background:${s.color}"></b>${s.name}</span>`).join("")}</div>` : "";
      el.innerHTML = `${legend}<svg height="${height}" role="img" aria-label="${label}" ${pick ? 'style="cursor:pointer"' : ""}>${svg}</svg>`;

      const hover = el.querySelector("[data-hover]");
      const at = (event) => Math.max(0, Math.min(MONTHS.length - 1, Math.round(((event.clientX - el.getBoundingClientRect().left - pad.l) / w) * (MONTHS.length - 1))));
      el.onpointermove = (event) => {
        const i = at(event);
        hover.setAttribute("x", x(i) - w / 40);
        hover.setAttribute("visibility", "visible");
        showTip(event, `${monthName(MONTHS[i])}${series.map((s) => `<b>${series.length > 1 ? `${s.name}: ` : ""}${format(s.values[i])}</b>`).join("")}`);
      };
      el.onpointerleave = () => { hover.setAttribute("visibility", "hidden"); hideTip(); };
      el.onclick = pick ? (event) => { const m = MONTHS[at(event)]; setMonth(m === month ? null : m); } : null;
    });
  }
  function niceStep(raw) {
    const power = 10 ** Math.floor(Math.log10(raw));
    return [1, 2, 2.5, 5, 10].find((n) => n * power >= raw) * power;
  }

  /** Dot map of Brazil: one dot per quarter-degree square, larger where there are more orders. */
  function dotMap(element, { colour = () => "", hover } = {}) {
    const project = (c) => [(c.lon + 74) * 0.97 * 10, (5.5 - c.lat) * 10];
    const cells = data.map.filter((c) => c.lon < -34); // A few zip codes point into the ocean
    const paths = [...group(cells, "state")].map(([state, list]) => {
      const d = list.map((c) => {
        const [x, y] = project(c);
        const r = Math.min(2.6, 0.75 + Math.log10(c.orders) * 0.62);
        return `M${(x - r).toFixed(2)},${y.toFixed(2)}a${r.toFixed(2)},${r.toFixed(2)} 0 1 0 ${(2 * r).toFixed(2)},0a${r.toFixed(2)},${r.toFixed(2)} 0 1 0 ${(-2 * r).toFixed(2)},0`;
      }).join("");
      return `<path data-state="${state}" class="${colour(state)}" style="--n:${stateRank.indexOf(state)}" d="${d}"/>`;
    });
    element.innerHTML = `<svg viewBox="0 0 390 396" role="img" aria-label="Map of Brazil made of dots, one for each area with orders">${paths.join("")}</svg>`;
    if (!hover) return;
    const svg = $("svg", element);
    const nearest = (event) => {
      const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM().inverse());
      let best = null;
      let distance = 14;
      for (const c of cells) {
        const [x, y] = project(c);
        const d = Math.hypot(x - p.x, y - p.y);
        if (d < distance) { distance = d; best = c.state; }
      }
      return best;
    };
    const highlight = (state) => svg.querySelectorAll("path").forEach((p) => p.classList.toggle("dim", Boolean(state) && p.dataset.state !== state));
    svg.onpointermove = (event) => { const s = nearest(event); highlight(s); if (s) showTip(event, hover(s)); else hideTip(); };
    svg.onpointerleave = () => { highlight(null); hideTip(); };
    svg.onclick = (event) => { const s = nearest(event); if (s) location.hash = `#/states/${s}`; };
  }

  // ---------- Month picker ----------
  const monthPicker = () => {
    const sales = byMonth(data.stateMonths).map((m) => m.sales);
    return `<div class="months"><div><strong id="period"></strong><small>Drag to change the month</small></div>
      <div class="strip" role="slider" tabindex="0" aria-label="Month" aria-valuemin="0" aria-valuemax="${MONTHS.length}">${sales.map((v) => `<i style="height:${(100 * v) / Math.max(...sales)}%"></i>`).join("")}</div>
      <button class="plain" id="all" type="button">All months</button></div>`;
  };
  function bindMonthPicker() {
    const strip = $(".strip");
    const pick = (event) => {
      const box = strip.getBoundingClientRect();
      setMonth(MONTHS[Math.max(0, Math.min(MONTHS.length - 1, Math.floor(((event.clientX - box.left) / box.width) * MONTHS.length)))]);
    };
    strip.onpointerdown = (event) => { strip.setPointerCapture(event.pointerId); pick(event); };
    strip.onpointermove = (event) => { if (strip.hasPointerCapture(event.pointerId)) pick(event); };
    strip.onkeydown = (event) => {
      const i = MONTHS.indexOf(month); // -1 means all months
      const next = { ArrowLeft: i - 1, ArrowDown: i - 1, ArrowRight: i + 1, ArrowUp: i + 1, Home: 0, End: MONTHS.length - 1, Escape: -1 }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      setMonth(MONTHS[Math.min(next, MONTHS.length - 1)] || null);
    };
    $("#all").onclick = () => setMonth(null);
  }
  function setMonth(next) {
    if (next === month) return;
    month = next;
    paintMonth();
    refresh();
  }
  function paintMonth() {
    const strip = $(".strip");
    if (!strip) return;
    $("#period").textContent = month ? monthName(month) : "All 20 months";
    strip.classList.toggle("all", !month);
    [...strip.children].forEach((bar, i) => bar.classList.toggle("on", MONTHS[i] === month));
    strip.setAttribute("aria-valuenow", MONTHS.indexOf(month) + 1);
    strip.setAttribute("aria-valuetext", periodName());
    $("#all").disabled = !month;
  }

  // ---------- Late delivery story ----------
  const STEPS = [
    { title: "On time or early", from: -30, to: 0, colour: "var(--main)", test: (d) => d <= 0, text: "Arriving well ahead of the estimate adds little: scores stay above 4 all the way up to the estimated day." },
    { title: "Up to a week late", from: 1, to: 7, colour: "var(--late)", test: (d) => d >= 1 && d <= 7, text: "This is where the score collapses. One day late still averages 3.7. By day five it is down to 2.2." },
    { title: "More than a week late", from: 8, to: 30, colour: "var(--late)", test: (d) => d >= 8, text: "Past the first week there is little left to lose. Most of these customers gave one or two stars." },
  ];
  const inStep = (step, rows) => measure(rows.filter((r) => step.test(r.day)));

  function drawStory(index) {
    const step = STEPS[index];
    const t = inStep(step, data.delays);
    main.querySelectorAll(".steps button").forEach((b, i) => b.setAttribute("aria-pressed", i === index));
    $(".answer").innerHTML = `<strong class="big">${score(t.review)}</strong><span class="soft">average review out of 5</span>
      <p><strong>${pct(t.lowRate)}</strong> averaged two stars or less, across ${int(t.reviewed)} reviewed orders.</p><p class="soft">${step.text}</p>`;
    const days = [];
    for (let d = -30; d <= 30; d++) days.push({ day: d, ...measure(data.delays.filter((r) => r.day === d)) });
    const dayName = (d) => (d === 0 ? "On the estimated day" : `${Math.abs(d)} day${Math.abs(d) === 1 ? "" : "s"} ${d < 0 ? "early" : "late"}`);
    redraw = redraw.filter((f) => !f.story);
    const el = $("#curve");
    const run = () => {
      const width = el.clientWidth;
      const height = 380;
      const pad = { l: 34, r: 14, t: 26, b: 46 };
      const x = (d) => pad.l + ((d + 30) / 60) * (width - pad.l - pad.r);
      const y = (v) => pad.t + ((5 - v) / 4) * (height - pad.t - pad.b);
      let svg = `<rect class="band" style="fill:${step.colour}" x="${x(step.from) - (index ? 5 : 0)}" y="${y(5)}" width="${x(step.to) - x(step.from) + 5}" height="${y(1) - y(5)}"/>`;
      for (let v = 1; v <= 5; v++) svg += `<line class="grid" x1="${pad.l}" x2="${width - pad.r}" y1="${y(v)}" y2="${y(v)}"/><text x="${pad.l - 12}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
      svg += `<line x1="${x(0)}" x2="${x(0)}" y1="${y(5) - 6}" y2="${y(1)}" style="stroke:var(--soft)"/><text class="strong" x="${x(0) - 8}" y="${y(5) - 10}" text-anchor="end">Estimated day</text>`;
      for (const d of width < 520 ? [-30, 0, 30] : [-30, -20, -10, 0, 10, 20, 30]) svg += `<text x="${x(d)}" y="${y(1) + 20}" text-anchor="${d === 30 ? "end" : d === -30 ? "start" : "middle"}">${d === 0 ? "0" : `${Math.abs(d)} days ${d < 0 ? "early" : "late"}`}</text>`;
      STEPS.forEach((s, i) => {
        const part = days.filter((d) => d.day >= s.from - (i ? 1 : 0) && d.day <= s.to);
        svg += `<path d="${part.map((d, n) => `${n ? "L" : "M"}${x(d.day)},${y(d.review)}`).join("")}" fill="none" stroke-width="3" stroke-linejoin="round" style="stroke:${s.colour}" opacity="${i === index ? 1 : 0.3}"/>`;
      });
      days.filter((d) => step.test(d.day)).forEach((d) => { svg += `<circle cx="${x(d.day)}" cy="${y(d.review)}" r="4" style="fill:${step.colour};stroke:var(--card)" stroke-width="1.5"/>`; });
      svg += `<circle data-dot r="6" style="fill:var(--ink);stroke:var(--card)" stroke-width="2" visibility="hidden"/>`;
      el.innerHTML = `<svg height="${height}" role="img" aria-label="Average review score by days early or late. Scores stay above 4 until the estimated day, then fall to about 1.9 at seven days late.">${svg}</svg>`;
      const dot = $("[data-dot]", el);
      el.onpointermove = (event) => {
        const raw = Math.round(((event.clientX - el.getBoundingClientRect().left - pad.l) / (width - pad.l - pad.r)) * 60 - 30);
        const d = days[Math.max(0, Math.min(60, raw + 30))];
        dot.setAttribute("cx", x(d.day)); dot.setAttribute("cy", y(d.review)); dot.setAttribute("visibility", "visible");
        showTip(event, `${dayName(d.day)}<b>${score(d.review)} average review</b>${int(d.reviewed)} reviewed orders`);
      };
      el.onpointerleave = () => { dot.setAttribute("visibility", "hidden"); hideTip(); };
    };
    run.story = true;
    redraw.push(run);
    run();
    $("#curve-table").innerHTML = tableView(["Delivery", "Average review", "Reviewed orders"], days.map((d) => [dayName(d.day), score(d.review), int(d.reviewed)]));
  }

  // ---------- Pages ----------
  function overview() {
    main.innerHTML = `
      <div class="hero"><div class="stage"><div class="dots"></div>
        <div class="words"><h1>One in fifteen orders arrived late, and the reviews show it</h1>
          <p>Explore 20 months of Brazilian online shopping: what sold, where it went, and what happened when the parcel didn't arrive on time.</p>
          <div class="buttons"><button class="button first" type="button">See the reviews</button><a class="button" href="#/pipeline">How it was built</a></div></div></div>
        <div class="kpis"></div></div>
      ${monthPicker()}
      <section class="two"><div class="card"><div class="head"><h2>Sales by month</h2><span class="soft">Item prices, without shipping</span></div><div class="chart" id="sales"></div><div id="sales-table"></div></div>
        <div class="card"><div class="head"><h2>Late deliveries by month</h2><span class="soft">Share of delivered orders</span></div><div class="chart" id="late"></div><div id="late-table"></div></div></section>
      <section id="story"><div class="head"><h2>How reviews fall when orders are late</h2><span class="soft">All 20 months</span></div>
        <div class="card story"><div><div class="steps">${STEPS.map((s, i) => `<button type="button"><b>${i + 1}</b>${s.title}</button>`).join("")}</div><div class="answer" aria-live="polite"></div></div>
          <div><h3>Average review by days early or late</h3><div class="chart" id="curve"></div><div id="curve-table"></div></div></div>
        <p class="lead" style="font-size:.95rem">This shows a strong pattern, not proof of cause: late orders can differ from others in more ways than timing. Orders more than 30 days early or late count in the averages but are not drawn.</p></section>
      <section><div class="head"><h2>Top states by sales</h2><a href="#/states">See all 27 on the map</a></div><div class="cards" id="top"></div></section>`;
    dotMap($(".dots"));
    bindMonthPicker();
    $(".hero button").onclick = () => $("#story").scrollIntoView();
    main.querySelectorAll(".steps button").forEach((b, i) => { b.onclick = () => drawStory(i); });
    const months = byMonth(data.stateMonths);
    refresh = () => {
      redraw = redraw.filter((f) => f.story);
      const t = measure(inMonth(data.stateMonths, month));
      $(".kpis").innerHTML = kpi(money(t.sales), "Sales") + kpi(int(t.orders), "Orders") + kpi(`R$${t.aov.toFixed(2)}`, "Average order") + kpi(pct(t.lateRate), "Delivered late") + kpi(score(t.review), "Average review out of 5");
      monthChart($("#sales"), { series: [{ values: months.map((m) => m.sales), color: "var(--main)" }], format: money, area: true, pick: true, label: "Sales by month, peaking in November 2017", notes: [{ month: "2017-11", text: "Black Friday" }] });
      monthChart($("#late"), { series: [{ values: months.map((m) => m.lateRate), color: "var(--late)" }], format: (v) => `${Number((v * 100).toFixed(1))}%`, area: true, pick: true, label: "Share of orders delivered late by month, peaking in March 2018", notes: [{ month: "2018-03", text: "19% late" }] });
      const top = [...stateRows.keys()].map((s) => [s, measure(inMonth(stateRows.get(s), month)).sales]).sort((a, b) => b[1] - a[1]).slice(0, 8);
      $("#top").innerHTML = top.map(([s], i) => stateCard(s, i + 1)).join("");
    };
    drawStory(1);
    $("#sales-table").innerHTML = tableView(["Month", "Sales", "Orders"], months.map((m, i) => [monthName(MONTHS[i]), money(m.sales), int(m.orders)]));
    $("#late-table").innerHTML = tableView(["Month", "Late", "Delivered orders"], months.map((m, i) => [monthName(MONTHS[i]), pct(m.lateRate), int(m.delivered)]));
  }

  const RATES = [[0.05, "Under 5%"], [0.08, "5 to 8%"], [0.11, "8 to 11%"], [0.15, "11 to 15%"], [Infinity, "15% or more"]];
  function states() {
    main.innerHTML = `<h1>Where parcels arrive late</h1><p class="lead">Each dot is an area with orders, and larger dots mean more of them. The colour shows how often deliveries to that state were late.</p>
      ${monthPicker()}
      <div class="atlas"><div class="card"><div class="legend">${RATES.map((r, i) => `<span><b style="background:var(--r${i + 1})"></b>${r[1]}</span>`).join("")}</div><div class="map"></div></div>
      <div><div class="head"><h2 id="list-title"></h2><select id="sort" aria-label="Sort states" style="width:auto;padding:8px"><option value="sales">Most sales</option><option value="lateRate">Most often late</option><option value="review">Lowest reviews</option></select></div><div class="cards" id="list" style="max-height:640px;overflow:auto"></div></div></div>
      <p class="lead" style="font-size:.95rem">Small states have few orders, especially in a single month, so their rates move a lot. States under ${MIN_REVIEWS} deliveries are grey on the map and go last when sorting by rate or review.</p>`;
    bindMonthPicker();
    refresh = () => {
      const t = Object.fromEntries([...stateRows].map(([s, rows]) => [s, measure(inMonth(rows, month))]));
      dotMap($(".map"), {
        colour: (s) => (t[s].delivered < MIN_REVIEWS ? "r0" : `r${RATES.findIndex((r) => t[s].lateRate < r[0]) + 1}`),
        hover: (s) => `${STATES[s]}<b>${pct(t[s].lateRate)} late</b>${int(t[s].orders)} orders, ${money(t[s].sales)}<br>Average review ${score(t[s].review)}`,
      });
      const key = $("#sort").value;
      const small = (s) => (key !== "sales" && t[s].delivered < MIN_REVIEWS ? 1 : 0);
      const order = Object.keys(t).filter((s) => t[s].orders).sort((a, b) => small(a) - small(b) || (key === "review" ? t[a].review - t[b].review : t[b][key] - t[a][key]));
      $("#list-title").textContent = `${order.length} states`;
      $("#list").innerHTML = order.map((s, i) => stateCard(s, i + 1)).join("");
    };
    $("#sort").onchange = () => refresh();
  }

  function statePage(code) {
    const rows = stateRows.get(code);
    const t = measure(rows);
    const rank = stateRank.indexOf(code);
    const delays = data.delays.filter((r) => r.state === code);
    const top = data.categoryStates.filter((r) => r.state === code).sort((a, b) => b.sales - a.sales).slice(0, 6);
    const versus = (value, base, text) => `${text}, Brazil ${base}`;
    const previous = stateRank.at(rank - 1);
    const next = stateRank[(rank + 1) % stateRank.length];
    main.innerHTML = `<p class="crumbs"><a href="#/states">States</a> / ${STATES[code]}</p>
      <div class="hero"><div class="dots"></div><div class="words"><h1>${STATES[code]}</h1><p>Number ${rank + 1} of 27 by sales, with ${pct(t.sales / brazil.sales)} of the total. ${pct(t.lateRate)} of deliveries were late, compared with ${pct(brazil.lateRate)} across Brazil.</p>
        <div class="buttons"><a class="button first" href="#/compare/${code}/${code === "SP" ? "RJ" : "SP"}">Compare with another state</a></div></div></div>
      <div class="kpis stats">${kpi(money(t.sales), "Sales")}${kpi(int(t.orders), "Orders")}${kpi(`R$${t.aov.toFixed(2)}`, versus(0, `R$${brazil.aov.toFixed(2)}`, "Average order"))}${kpi(pct(t.lateRate), versus(0, pct(brazil.lateRate), "Late"))}${kpi(score(t.review), versus(0, score(brazil.review), "Average review"))}</div>
      <section class="card"><div class="head"><h2>Sales by month</h2><span class="soft">Item prices, without shipping</span></div><div class="chart" id="sales"></div></section>
      <section class="two"><div class="card"><div class="head"><h2>Reviews by delivery</h2><span class="soft">Average out of 5</span></div><div class="bars">${STEPS.map((s, i) => {
        const m = inStep(s, delays);
        const enough = m.reviewed >= MIN_REVIEWS;
        return `<div class="row"><span>${s.title}</span><strong class="num">${enough ? score(m.review) : "Too few orders"}</strong><div class="bar">${enough ? `<i class="${i ? "hot" : ""}" style="width:${(m.review / 5) * 100}%"></i>` : ""}</div><small class="soft">${int(m.reviewed)} reviewed orders, Brazil ${score(inStep(s, data.delays).review)}</small></div>`;
      }).join("")}</div></div>
      <div class="card"><div class="head"><h2>Top categories</h2><span class="soft">Sales</span></div><div class="bars">${top.map((r) => `<div class="row"><span>${categoryName(r.category)}</span><strong class="num">${money(r.sales)}</strong><div class="bar"><i style="width:${(100 * r.sales) / top[0].sales}%"></i></div></div>`).join("")}</div></div></section>
      <section class="pager"><a href="#/states/${previous}"><small>Previous</small><strong>${STATES[previous]}</strong></a><a href="#/states"><small>All states</small><strong>Back to the map</strong></a><a href="#/states/${next}"><small>Next</small><strong>${STATES[next]}</strong></a></section>`;
    dotMap($(".dots"), { colour: (s) => (s === code ? "hot" : "dim") });
    monthChart($("#sales"), { series: [{ values: byMonth(rows).map((m) => m.sales), color: "var(--main)" }], format: money, area: true, label: `Sales by month in ${STATES[code]}` });
  }

  function compare(a, b) {
    const options = (selected) => Object.keys(STATES).sort((x, y) => STATES[x].localeCompare(STATES[y])).map((s) => `<option value="${s}" ${s === selected ? "selected" : ""}>${STATES[s]}</option>`).join("");
    const [ta, tb] = [a, b].map((s) => measure(stateRows.get(s)));
    const [da, db] = [a, b].map((s) => inStep({ test: (d) => d >= 1 }, data.delays.filter((r) => r.state === s)));
    const lateReview = (m) => (m.reviewed >= MIN_REVIEWS ? score(m.review) : "Too few orders");
    const best = (s) => categoryName(data.categoryStates.filter((r) => r.state === s).sort((x, y) => y.sales - x.sales)[0].category);
    const lines = [["Sales", money(ta.sales), money(tb.sales)], ["Orders", int(ta.orders), int(tb.orders)], ["Average order", `R$${ta.aov.toFixed(2)}`, `R$${tb.aov.toFixed(2)}`], ["Delivered late", pct(ta.lateRate), pct(tb.lateRate)], ["Average review", score(ta.review), score(tb.review)], ["Average review when late", lateReview(da), lateReview(db)], ["Top category", best(a), best(b)]];
    main.innerHTML = `<h1>Compare two states</h1><div class="pick"><label>First state<select id="a">${options(a)}</select></label><label>Second state<select id="b">${options(b)}</select></label></div>
      <div class="sides"><div><h2>${STATES[a]}</h2>Number ${stateRank.indexOf(a) + 1} by sales</div><div><h2>${STATES[b]}</h2>Number ${stateRank.indexOf(b) + 1} by sales</div></div>
      <div class="card scroll" style="margin-top:8px"><table class="versus"><tbody>${lines.map((l) => `<tr><td>${l[1]}</td><td>${l[0]}</td><td>${l[2]}</td></tr>`).join("")}</tbody></table></div>
      <section class="card"><div class="head"><h2>Late deliveries by month</h2><span class="soft">Share of delivered orders</span></div><div class="chart" id="lines"></div></section>
      <section class="card"><div class="head"><h2>Sales by month</h2><span class="soft">Item prices, without shipping</span></div><div class="chart" id="sales"></div></section>`;
    const series = (key) => [{ name: STATES[a], values: byMonth(stateRows.get(a)).map((m) => m[key]), color: "var(--main)" }, { name: STATES[b], values: byMonth(stateRows.get(b)).map((m) => m[key]), color: "var(--ink)" }];
    monthChart($("#lines"), { series: series("lateRate"), format: (v) => known(v, () => `${Math.round(v * 100)}%`), label: "Late deliveries by month in both states" });
    monthChart($("#sales"), { series: series("sales"), format: money, label: "Sales by month in both states" });
    for (const id of ["a", "b"]) $(`#${id}`).onchange = () => { location.hash = `#/compare/${$("#a").value}/${$("#b").value}`; };
  }

  function categories(open) {
    let sort = "sales";
    let down = true;
    const expanded = new Set(open && categoryRows.has(open) ? [open] : []);
    main.innerHTML = `<h1>What people bought</h1><p class="lead">All ${categoryRows.size} product categories. Open one to see its largest states.</p>${monthPicker()}
      <section class="card" style="margin-top:20px"><div class="head"><h2 id="count"></h2><input class="filter" type="search" placeholder="Filter categories" aria-label="Filter categories"></div>
      <div class="scroll"><table class="wide"><thead><tr></tr></thead><tbody></tbody></table></div>
      <p class="soft" style="margin-top:14px;font-size:.92rem">An order with items from two categories counts once in each. Categories under ${MIN_REVIEWS} orders are marked "few" because their rates are unreliable.</p></section>`;
    bindMonthPicker();
    const columns = [["name", "Category"], ["", "Sales by month"], ["sales", "Sales"], ["orders", "Orders"], ["lateRate", "Late"], ["review", "Review"]];
    refresh = () => {
      const query = $(".filter").value.trim().toLowerCase();
      const list = [...categoryRows].map(([key, rows]) => ({ key, name: categoryName(key), rows, ...measure(inMonth(rows, month)) }))
        .filter((c) => c.orders && c.name.toLowerCase().includes(query))
        .sort((x, y) => (sort === "name" ? x.name.localeCompare(y.name) : (x[sort] || 0) - (y[sort] || 0)) * (down ? -1 : 1));
      $("#count").textContent = `${list.length} ${list.length === 1 ? "category" : "categories"}`;
      $("thead tr").innerHTML = columns.map(([key, label]) => `<th scope="col" ${key === sort ? `aria-sort="${down ? "descending" : "ascending"}"` : ""}>${key ? `<button type="button" data-sort="${key}">${label}${key === sort ? (down ? " ↓" : " ↑") : ""}</button>` : label}</th>`).join("");
      $("tbody").innerHTML = list.map((c) => {
        const few = c.orders < MIN_REVIEWS ? ' <small class="soft">few</small>' : "";
        const row = `<tr><td><button class="plus" type="button" data-key="${c.key}" aria-expanded="${expanded.has(c.key)}">${c.name}${few}</button></td><td>${spark(byMonth(c.rows).map((m) => m.sales))}</td><td>${money(c.sales)}</td><td>${int(c.orders)}</td><td>${pct(c.lateRate)}</td><td>${score(c.review)}</td></tr>`;
        if (!expanded.has(c.key)) return row;
        return row + data.categoryStates.filter((r) => r.category === c.key).sort((x, y) => y.sales - x.sales).slice(0, 5).map((r) => {
          const m = measure([r]);
          return `<tr class="sub"><td><a href="#/states/${r.state}">${STATES[r.state]}</a></td><td>all months</td><td>${money(m.sales)}</td><td>${int(m.orders)}</td><td>${pct(m.lateRate)}</td><td>${score(m.review)}</td></tr>`;
        }).join("");
      }).join("");
    };
    $(".filter").oninput = () => refresh();
    $("table").onclick = (event) => {
      const button = event.target.closest("button");
      if (!button) return;
      const { sort: column, key } = button.dataset;
      if (column) { down = column === sort ? !down : column !== "name"; sort = column; }
      if (key && !expanded.delete(key)) expanded.add(key);
      refresh();
      $(column ? `[data-sort="${column}"]` : `[data-key="${key}"]`).focus();
    };
  }

  function pipeline() {
    main.innerHTML = `<h1>From nine CSV files to this page</h1><p class="lead">A Databricks lakehouse loads, cleans and models the raw data. Everything is defined as code and deployed from one Git repository.</p>
      <a class="diagram" href="assets/architecture.svg"><img src="assets/architecture.svg" alt="Architecture: Olist CSV files are loaded into Bronze with Auto Loader, cleaned in Silver and modelled in Gold, then used by an AI/BI dashboard and this web app"></a>
      <section class="facts">
        <div><h3>Bronze keeps the source as it is</h3><p>Auto Loader picks up only new files, so running the job again adds nothing twice. Every column stays text, which keeps values like the zip code 01310 intact.</p></div>
        <div><h3>Silver decides what to trust</h3><p>Rows without a key are dropped, questionable values are counted, and a repeated key stops the run. About a million location rows become 19,015, one per zip code prefix.</p></div>
        <div><h3>Gold answers questions</h3><p>Two fact tables, two dimensions and three summaries. The run fails unless five totals match exactly between the layers.</p></div>
        <div><h3>The business rules are tested</h3><p>What counts as a sale or a late delivery is defined in plain functions, with seven tests that run on a laptop without Databricks.</p></div>
        <div><h3>This page is a snapshot</h3><p>The dataset is historical and doesn't change. A script exports summaries from Gold, compares the totals and only then writes the file this page reads. No single orders are included.</p></div>
        <div><h3>What the data can't say</h3><p>Nearly every order here has a review, which is unusual. The findings describe these orders, not online shoppers in general.</p></div>
      </section>`;
  }

  // ---------- Routing ----------
  function route(event) {
    const [page = "", a, b] = location.hash.replace(/^#\/?/, "").split("/");
    if (location.hash === "#main") return;
    refresh = () => {};
    redraw = [];
    hideTip();
    if (page === "states" && STATES[a]) statePage(a);
    else if (page === "states") states();
    else if (page === "compare") compare(STATES[a] ? a : "SP", STATES[b] ? b : "RJ");
    else if (page === "categories") categories(a);
    else if (page === "pipeline") pipeline();
    else overview();
    paintMonth();
    refresh();
    document.querySelectorAll("nav a").forEach((link) => {
      const current = link.getAttribute("href") === `#/${["states", "compare", "categories", "pipeline"].includes(page) ? page : ""}`;
      if (current) link.setAttribute("aria-current", "page"); else link.removeAttribute("aria-current");
    });
    document.title = `${page === "states" && STATES[a] ? `${STATES[a]} – ` : ""}Olist Delivery Explorer`;
    if (event) { scrollTo({ top: 0, behavior: "instant" }); if (page !== "compare" || !a) main.focus({ preventScroll: true }); }
  }

  // ---------- Search and theme ----------
  const search = document.getElementById("search");
  const results = document.getElementById("results");
  const plain = (text) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); // So "Sao" finds "São"
  const places = [...Object.entries(STATES).map(([code, name]) => ({ name, kind: code, href: `#/states/${code}` })), ...[...categoryRows.keys()].map((key) => ({ name: categoryName(key), kind: "category", href: `#/categories/${key}` }))];
  const closeSearch = () => { results.hidden = true; };
  search.oninput = () => {
    const query = plain(search.value.trim());
    const found = places.filter((p) => plain(p.name).includes(query) || p.kind.toLowerCase() === query).slice(0, 7);
    results.innerHTML = found.map((p) => `<li><a href="${p.href}">${p.name}<span class="soft">${p.kind}</span></a></li>`).join("") || '<li class="none">No state or category matches</li>';
    results.hidden = !query;
  };
  search.onkeydown = (event) => {
    if (event.key === "Enter") $("a", results)?.click();
    if (event.key === "Escape") closeSearch();
  };
  results.onclick = (event) => { if (event.target.closest("a")) { search.value = ""; closeSearch(); } };
  document.addEventListener("click", (event) => { if (!event.target.closest(".search")) closeSearch(); });

  const root = document.documentElement;
  const saved = (() => { try { return localStorage.getItem("theme"); } catch { return null; } })();
  root.dataset.theme = saved || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  document.getElementById("theme").onclick = () => {
    root.dataset.theme = root.dataset.theme === "dark" ? "light" : "dark";
    try { localStorage.setItem("theme", root.dataset.theme); } catch { /* The choice just isn't remembered */ }
  };

  let timer;
  addEventListener("resize", () => { clearTimeout(timer); timer = setTimeout(() => redraw.forEach((f) => f()), 120); });
  addEventListener("hashchange", route);
  route();
})();
