const photos = [
  "1469474968028-56623f02e42e.jpg",
  "1470770841072-f978cf4d019e.jpg",
  "1476514525535-07fb3b4ae5f1.jpg",
  "1490806843957-31f4c9a91c65.jpg",
  "1493976040374-85c8e12f0c0e.jpg",
  "1513407030348-c983a97b98d8.jpg",
  "night.jpg",
];
const $ = (id) => document.getElementById(id),
  dlg = document.querySelector("dialog"),
  art = $("art"),
  icons = () => window.lucide?.createIcons(),
  I = (n) => '<u data-lucide="' + n + '"></u>';
document
  .querySelectorAll("[data-i]")
  .forEach((b) => b.prepend(document.createElement("u")));
document
  .querySelectorAll("[data-i]")
  .forEach((b) => b.firstChild.setAttribute("data-lucide", b.dataset.i));
const formats = [
    "小红书 · 1080 × 1440",
    "方形 · 1080 × 1080",
    "故事 · 1080 × 1920",
    "横版 · 1920 × 1080",
  ],
  sizes = [
    [1080, 1440],
    [1080, 1080],
    [1080, 1920],
    [1920, 1080],
  ],
  styles = [
    "旅行特刊",
    "留白画报",
    "复古胶片",
    "大字封面",
    "艺术画框",
    "暗调杂志",
    "明信片",
    "极简海报",
  ];
const page = (title, sub, img, style = 0) => ({
  title,
  sub,
  img,
  style,
  x: 0,
  y: 0,
  px: 0,
  py: 0,
  size: 100,
  scale: 100,
  shade: 52,
  font: "serif",
  align: "left",
  color: "",
  extra: [],
});
let s = {
  name: "日本旅行 · 夏日特刊",
  brand: "漫游志   /   ROAM",
  accent: "#ed503c",
  ratio: 0,
  pos: 0,
  pages: [
    page("富士山下", "山与湖之间，遇见日本的春天", 3),
    page("京都日和", "走过清晨的石板路", 4, 1),
    page("东京暮色", "在城市亮灯之前", 5, 2),
    page("山野来信", "循着微光，走进自然", 0, 3),
  ],
};
let tab = 0,
  z = 1,
  layer = -1,
  undo = [],
  redo = [],
  timer,
  db,
  hit = [],
  cache = new Map(),
  templates = true;
const cur = () => s.pages[s.pos],
  copy = structuredClone,
  snap = () => {
    undo.push({
      ...s,
      pages: s.pages.map((p) => ({
        ...p,
        extra: p.extra.map((q) => ({ ...q })),
      })),
    });
    if (undo.length > 40) undo.shift();
    redo = [];
  };
function toast(msg) {
  $("toast").textContent = msg;
  $("toast").style.display = "block";
  clearTimeout(timer);
  timer = setTimeout(() => ($("toast").style.display = "none"), 2600);
}
let pendingSave,
  dirty = false,
  ready = false;
function save() {
  if (!db || !ready) return;
  dirty = true;
  clearTimeout(pendingSave);
  $("status").textContent = "正在保存…";
  pendingSave = setTimeout(flushSave, 240);
}
function flushSave() {
  if (!db || !dirty) return;
  dirty = false;
  const fail = () => {
    $("status").textContent = "保存失败，请下载工程";
  };
  try {
    const tx = db.transaction("data", "readwrite");
    tx.oncomplete = () => {
      if (!dirty) $("status").textContent = "✓ 已保存至本机";
    };
    tx.onabort = fail;
    tx.objectStore("data").put(s, "current");
  } catch {
    fail();
  }
}
addEventListener("pagehide", flushSave);
addEventListener("beforeunload", flushSave);
document.addEventListener("visibilitychange", () => {
  if (document.hidden) flushSave();
});
const offline = location.protocol === "file:",
  originalJobs = new Map();
async function original(i) {
  if (!Number.isInteger(i)) return;
  if (!originalJobs.has(i)) {
    const task = (async () => {
      if (offline) await vendor("local-images.js?v=032");
      let im = new Image();
      im.src = offline ? window.localImages[i] : photos[i];
      await im.decode();
      cache.set(photos[i], im);
    })();
    originalJobs.set(i, task);
    task.catch(() => originalJobs.delete(i));
  }
  return originalJobs.get(i);
}
let showing = -1;
function sharpen() {
  let id = cur().img;
  if (!Number.isInteger(id) || cur().plain || showing === id) return;
  showing = id;
  original(id)
    .then(() => {
      if (id === cur().img && !drag) paint(false);
    })
    .catch(() => {
      showing = -1;
      toast("原图加载失败，暂用预览图");
    });
}
function load(src) {
  if (!cache.has(src)) {
    let im = new Image();
    im.src = src;
    cache.set(src, im);
  }
  return cache.get(src);
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function draw(c, p, index, r = s.ratio, width = 0, boxes = []) {
  let [W, H] = sizes[r],
    h = (1080 * H) / W,
    w = 1080,
    t = p.style,
    dark = [0, 2, 3, 5].includes(t),
    fg = p.color || (dark ? "#fff" : "#22231f"),
    m = t === 2 ? 48 : t === 4 ? 85 : t === 6 ? 42 : 0,
    top = [1, 7].includes(t) ? h * 0.37 : t === 4 ? h * 0.12 : m,
    bottom = t === 6 ? h * 0.68 : t === 4 ? h * 0.69 : h - m;
  let cw = width || W,
    ch = Math.round((cw * H) / W);
  if (c.width !== cw) c.width = cw;
  if (c.height !== ch) c.height = ch;
  c.getContext("2d").setTransform(1, 0, 0, 1, 0, 0);
  let a = c.getContext("2d"),
    issues = [];
  a.scale(c.width / w, c.width / w);
  const rect = (x, y, b, l, color) => {
    a.fillStyle = color;
    a.fillRect(x, y, b, l);
  };
  rect(
    0,
    0,
    w,
    h,
    t === 2 ? "#1b1c19" : t === 7 ? p.accent || s.accent : "#faf6ec",
  );
  let im = load(photos[p.img] || p.img),
    iw = w - 2 * m,
    ih = bottom - top,
    k = (Math.max(iw / im.width, ih / im.height) * p.scale) / 100,
    dx = im.width * k,
    dy = im.height * k;
  a.save();
  a.beginPath();
  a.rect(m, top, iw, ih);
  a.clip();
  a.drawImage(
    im,
    m + (iw - dx) * (0.5 - p.px / 200),
    top + (ih - dy) * (0.5 - p.py / 200),
    dx,
    dy,
  );
  if ((Number.isInteger(p.img) ? 1400 : im.width) < ((dx * W) / 1080) * 0.72)
    issues.push("原图放大较多，建议换高清图");
  let g = a.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, "rgba(4,14,29," + (dark ? 0.24 : 0.04) + ")");
  g.addColorStop(0.45, "transparent");
  g.addColorStop(1, "rgba(4,14,29," + p.shade / 100 + ")");
  rect(m, top, iw, ih, g);
  if (t === 0 || t === 2) {
    let shadow = a.createLinearGradient(0, h * 0.52, 0, h);
    shadow.addColorStop(0, "transparent");
    shadow.addColorStop(0.58, "rgba(0,14,38," + p.shade / 155 + ")");
    shadow.addColorStop(1, "transparent");
    rect(m, top, iw, ih, shadow);
  }
  if (t === 5) rect(0, 0, w, h, "#10192066");
  a.restore();
  if (p.plain) {
    issues.length = 0;
    rect(0, 0, w, h, p.plain);
    if (!p.title && !p.sub) {
      p.extra.forEach((q, i) => drawLayer(a, p, q, i, h, boxes, issues));
      return [...new Set(issues)];
    }
  }
  function txt(
    str,
    x,
    y,
    size,
    color,
    align = "left",
    font = "sans-serif",
    weight = "500",
    limit = 930,
  ) {
    a.fillStyle = color;
    a.textAlign = align;
    a.textBaseline = "middle";
    a.font = weight + " " + size + "px " + font;
    a.fillText(str, x, y, limit);
  }
  let compact = h < 800,
    edge = t === 2 ? 92 : 70,
    by = compact ? 53 : t === 2 ? 121 : 82;
  if (t === 2 && compact) by = 85;
  if (compact && [1, 7, 4, 6].includes(t)) by = 32;
  if (!p.minimal) {
    a.fillStyle = t === 7 ? "#fff" : p.accent || s.accent;
    a.beginPath();
    a.arc(edge + 14, by, 14, 0, 7);
    a.fill();
    txt(
      s.brand,
      edge + 46,
      by,
      compact ? 22 : 29,
      fg,
      "left",
      "sans-serif",
      "bold",
      660,
    );
    txt(
      String(index + 1).padStart(2, "0") +
        "   /   " +
        String(s.pages.length).padStart(2, "0"),
      1080 - edge,
      by,
      26,
      fg,
      "right",
    );
  }
  let y =
      ([1, 7].includes(t)
        ? 0.205
        : t === 3
          ? 0.29
          : t === 5
            ? 0.51
            : t === 4
              ? 0.807
              : t === 6
                ? 0.797
                : 0.759) *
        h +
      (p.y * h) / 100,
    x =
      (p.align === "left" ? edge : p.align === "right" ? 1080 - edge : 540) +
      p.x * 10.8;
  let max = 1080 - edge * 2,
    fs =
      ((compact ? 76 : t === 3 ? 192 : t === 4 || t === 6 ? 120 : 155) *
        p.size) /
      100;
  function lines(str, size, font, weight, lim) {
    a.font = weight + " " + size + "px " + font;
    let rows = [""];
    for (let ch of str) {
      if (ch === "\n" || a.measureText(rows.at(-1) + ch).width > lim)
        rows.push(ch === "\n" ? "" : ch);
      else rows[rows.length - 1] += ch;
    }
    return rows;
  }
  if (compact && [1, 7, 4, 6].includes(t)) fs *= 0.64;
  let leading = (p.leading ?? 116) / 100,
    weight = String(p.weight ?? 700);
  a.letterSpacing = (p.spacing ?? 0) + "px";
  let rows = lines(p.title, fs, p.font, weight, max);
  a.letterSpacing = "0px";
  let small = compact ? 20 : 36,
    subs = lines(p.sub, small, "sans-serif", "400", max),
    start = y - ((rows.length - 1) * fs * leading) / 2,
    end = start + (rows.length - 1) * fs * leading + fs * 0.76 + small * 0.6;
  if (p.title && [0, 2, 5].includes(t) && !compact) {
    let yy = start - fs * 0.85;
    rect(
      x - (p.align === "left" ? 0 : p.align === "center" ? 47 : 94),
      yy,
      94,
      9,
      p.accent || s.accent,
    );
  }
  a.save();
  typography(a, p);
  rows.forEach((v, i) =>
    txt(v, x, start + i * fs * leading, fs, fg, p.align, p.font, weight, max),
  );
  a.restore();
  subs.forEach((v, i) =>
    txt(
      v,
      x,
      end + i * small * 1.45,
      small,
      fg,
      p.align,
      "sans-serif",
      "400",
      max,
    ),
  );
  if (!p.minimal && !compact && [0, 2, 3, 5].includes(t)) {
    let yy = h - edge - 10;
    rect(edge, yy - 40, max, 1.5, "#ffffff99");
    txt("F I E L D    N O T E S", edge, yy, 21, fg);
    txt(
      "VOL.   " + String(index + 1).padStart(2, "0"),
      1080 - edge,
      yy,
      22,
      fg,
      "right",
    );
  }
  function check(l, u, b, v, id) {
    boxes.push({ l, u, b, v, id });
    if (l < 0 || u < 0 || b > w || v > h) issues.push("文字超出画布");
  }
  let left =
    x - (p.align === "left" ? 0 : p.align === "center" ? max / 2 : max);
  check(
    left,
    start - fs * 0.55,
    left + max,
    end + (subs.length - 0.5) * small * 1.45,
    -1,
  );
  if (
    start - fs * 0.55 < by + 20 ||
    (!compact &&
      dark &&
      end + (subs.length - 0.5) * small * 1.45 > h - edge - 50)
  )
    issues.push("正文可能与页眉或页脚重叠");
  p.extra.forEach((q, i) => drawLayer(a, p, q, i, h, boxes, issues));
  return [...new Set(issues)];
}
function fit() {
  let [w, h] = sizes[s.ratio],
    v =
      Math.min(
        ($("stage").clientWidth - 52) / w,
        ($("stage").clientHeight - 48) / h,
      ) * z;
  art.style.width = w * v + "px";
  art.style.height = h * v + "px";
  $("zoom").textContent = Math.round(v * 100) + "%";
}
let frame;
function scheduleDrag() {
  if (!frame)
    frame = requestAnimationFrame(() => {
      frame = null;
      if (drag) paint(false);
    });
}
function paint(persist = true) {
  hit = [];
  if (!drag) fit();
  const w = Math.min(
    sizes[s.ratio][0],
    Math.max(
      320,
      Math.round(
        parseFloat(art.style.width || 640) *
          (drag ? 1 : Math.min(2, devicePixelRatio || 1)),
      ),
    ),
  );
  let issues = draw(art, cur(), s.pos, s.ratio, w, hit);
  outline();
  $("quality").textContent = issues.join(" · ") || "✓ 文字在画布内";
  if (!drag) draw($("thumb" + s.pos), cur(), s.pos, s.ratio, 154);
  if (persist) save();
  if (!drag) sharpen();
  $("undo").disabled = !undo.length;
  $("redo").disabled = !redo.length;
}
function bind(id, obj, key, num = false, cb = paint) {
  let e = $(id);
  e.value = obj[key];
  e.onfocus = () => {
    e.fresh = true;
  };
  e.oninput = () => {
    if (e.fresh !== false) {
      snap();
      e.fresh = false;
    }
    obj[key] = num ? +e.value : e.value;
    if ($(id + "Val")) $(id + "Val").textContent = e.value;
    cb();
  };
  e.onchange = () => {
    e.fresh = true;
    flushSave();
  };
}
const range = (id, title, min, max, val) =>
  "<label>" +
  title +
  '　<span id="' +
  id +
  'Val">' +
  val +
  '</span></label><input type="range" id="' +
  id +
  '" min="' +
  min +
  '" max="' +
  max +
  '">';
function props() {
  let p = cur(),
    q = p.extra[layer];
  $("props").innerHTML =
    '<div class="row"><h3>页面设置</h3><em></em><small>第 ' +
    (s.pos + 1) +
    ' 页</small></div><div class="row"><button id="dup">复制页</button><button id="del">删除页</button></div><hr><select id="layer"><option value="-1">标题与副标题</option>' +
    p.extra
      .map(
        (item, i) =>
          '<option value="' +
          i +
          '">' +
          layerName(item) +
          " " +
          (i + 1) +
          "</option>",
      )
      .join("") +
    "</select>" +
    (q
      ? '<label>文字内容</label><textarea id="text" rows="2"></textarea><button class="wide" id="remove">删除此图层</button>'
      : '<label>主标题</label><textarea id="title" rows="2"></textarea><label>副标题</label><textarea id="sub" rows="2"></textarea>') +
    '<label>字体与颜色</label><div class="row"><select id="font"><option value="serif">宋体 · Serif</option><option value="sans-serif">黑体 · Sans</option><option value="monospace">等宽体</option></select><input type="color" id="color"></div>' +
    range("size", q ? "字号" : "标题大小 %", 24, 180, (q || p).size) +
    (q
      ? ""
      : '<div class="row">' +
        ["left", "center", "right"]
          .map(
            (v) =>
              '<button aria-label="' +
              v +
              '" id="' +
              v +
              '" class="' +
              (p.align === v ? "on" : "") +
              '">' +
              I("align-" + v) +
              "</button>",
          )
          .join("") +
        "</div>") +
    '<button class="wide" id="newtext">＋ 添加文字图层</button><hr><h4>图片调整</h4>' +
    range("scale", "缩放 %", 100, 260, p.scale) +
    range("shade", "暗角渐变 %", 0, 100, p.shade) +
    '<button class="wide" id="reset">重置位置和缩放</button><small id="quality"></small>';
  $("layer").value = layer;
  $("layer").onchange = (e) => {
    selectLayer(+e.target.value);
  };
  if (q) {
    bind("text", q, "text");
    $("remove").onclick = () => change(() => p.extra.splice(layer, 1));
  } else {
    bind("title", p, "title");
    bind("sub", p, "sub");
    for (let v of ["left", "center", "right"])
      $(v).onclick = () =>
        change(() => {
          p.align = v;
          p.x = 0;
        });
  }
  bind("font", q || p, "font");
  if (q && !q.font) $("font").value = p.font;
  bind("color", q || p, "color");
  if (!q && !p.color)
    $("color").value = [0, 2, 3, 5].includes(p.style) ? "#ffffff" : "#22231f";
  for (let k of ["size", "scale", "shade"])
    bind(k, k === "size" ? q || p : p, k, true);
  if (p.plain) {
    $("reset").insertAdjacentHTML(
      "beforebegin",
      '<label>纯色背景</label><input id="plain" type="color">',
    );
    bind("plain", p, "plain");
  }
  $("reset").onclick = () =>
    change(() => Object.assign(p, { x: 0, y: 0, px: 0, py: 0, scale: 100 }));
  $("newtext").onclick = () => {
    snap();
    p.extra.push({
      text: "双击修改文字",
      size: 48,
      x: 50,
      y: 46,
      color: "#ffffff",
    });
    selectLayer(p.extra.length - 1);
    $("text").select();
  };
  advanced(p, q);
  $("dup").onclick = () => change(() => s.pages.splice(++s.pos, 0, copy(p)));
  $("del").disabled = s.pages.length === 1;
  $("del").onclick = () =>
    change(() => {
      s.pages.splice(s.pos, 1);
      s.pos = Math.min(s.pos, s.pages.length - 1);
    });
  icons();
}
const tabs = ["模板", "图片", "品牌", "页面", "工程", "创作"],
  syms = [
    "layout-template",
    "image",
    "palette",
    "layers",
    "folder-open",
    "sparkles",
  ];
function tools() {
  let el = $("tools"),
    nav = document.querySelector("nav");
  nav.innerHTML = tabs
    .map(
      (v, i) =>
        '<button class="' +
        (i === tab ? "on" : "") +
        '">' +
        I(syms[i]) +
        v +
        "</button>",
    )
    .join("");
  [...nav.children].forEach(
    (b, i) =>
      (b.onclick = () => {
        tab = i;
        tools();
      }),
  );
  if (tab === 6) {
    workbench(el);
  } else if (tab === 5) {
    studio(el);
  } else if (tab === 0) {
    el.innerHTML =
      '<button id="launch" class="wide on">自由图层 · 智能复刻</button><button id="quick" class="wide">工具箱 · 抠图 · OCR</button><h3>精选模板</h3><p>点击套用版式，保留当前文案</p><div class="grid"></div><button class="wide" id="all">将当前版式应用到全部</button>';
    quickStart();
    $("quick").onclick = openBench;
    $("launch").onclick = () => {
      tab = 5;
      tools();
    };
    styles.forEach((v, i) => {
      let box = document.createElement("div");
      box.innerHTML =
        '<button class="tile ' +
        (cur().style === i ? "selected" : "") +
        '"><canvas></canvas></button><div class="caption">' +
        v +
        "</div>";
      el.querySelector(".grid").append(box);
      draw(
        box.querySelector("canvas"),
        page(
          [
            "富士山下",
            "湖畔散记",
            "东京暮色",
            "山野来信",
            "古都漫游",
            "远山近水",
            "假日小记",
            "去看世界",
          ][i],
          "旅行手记   /   SUMMER",
          [3, 1, 5, 0, 4, 2, 1, 0][i],
          i,
        ),
        0,
        0,
        240,
      );
      box.firstChild.onclick = () =>
        change(() =>
          Object.assign(cur(), {
            style: i,
            plain: null,
            color: "",
            x: 0,
            y: 0,
            size: 100,
          }),
        );
    });
    $("all").onclick = () =>
      change(() =>
        s.pages.forEach((p) => {
          for (let key of [
            "style",
            "font",
            "align",
            "color",
            "size",
            "shade",
            "spacing",
            "leading",
            "weight",
            "shadow",
            "x",
            "y",
          ])
            p[key] = cur()[key];
        }),
      );
  } else if (tab === 1) {
    el.innerHTML =
      '<h3>照片素材</h3><button id="upload" class="wide">上传本地图片</button><input type="file" accept="image/*" id="file" hidden><p>点击替换背景，拖动画面调整裁切</p><div class="grid"></div>';
    photos.forEach((src, i) => {
      let b = document.createElement("button");
      b.className = "tile";
      b.innerHTML = '<img src="' + (window.previews?.[i] || src) + '">';
      b.onclick = () =>
        change(() => Object.assign(cur(), { img: i, plain: null }));
      el.lastChild.append(b);
    });
    $("upload").onclick = () => $("file").click();
    $("file").onchange = async (e) => {
      try {
        let f = e.target.files[0],
          im = await createImageBitmap(f),
          c = document.createElement("canvas"),
          k = Math.min(1, 2600 / Math.max(im.width, im.height));
        c.width = im.width * k;
        c.height = im.height * k;
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
        let src = c.toDataURL("image/jpeg", 0.92);
        await load(src).decode();
        change(() => Object.assign(cur(), { img: src, plain: null }));
      } catch {
        toast("无法读取图片");
      }
    };
  } else if (tab === 2) {
    el.innerHTML =
      '<h3>品牌设置</h3><p>同步更新所有页面的页眉与强调色</p><label>品牌名称</label><input id="brand"><label>强调色</label><input type="color" id="accent"><div class="row" style="margin-top:12px"></div>';
    for (let k of ["brand", "accent"])
      bind(k, s, k, false, () => {
        paint();
        thumbs();
      });
    for (let v of ["#ed503c", "#e9b63d", "#428672", "#305be3", "#171725"]) {
      let b = document.createElement("button");
      b.className = "swatch";
      b.style.background = v;
      b.onclick = () => change(() => (s.accent = v));
      el.lastChild.append(b);
    }
  } else if (tab === 3) {
    el.innerHTML = "<h3>页面顺序</h3>";
    s.pages.forEach((p, i) => {
      let d = document.createElement("div");
      d.className = "row";
      d.innerHTML =
        '<button style="overflow:hidden;justify-content:start;flex:4" class="' +
        (s.pos === i ? "on" : "") +
        '"></button><button>↑</button><button>↓</button>';
      let [b, u, v] = d.children;
      b.textContent = i + 1 + " " + p.title;
      b.onclick = () => go(i);
      u.disabled = !i;
      v.disabled = i === s.pages.length - 1;
      for (let [btn, n] of [
        [u, -1],
        [v, 1],
      ])
        btn.onclick = () =>
          change(() => {
            s.pages.splice(i, 1);
            s.pages.splice(i + n, 0, p);
            s.pos = i + n;
          });
      el.append(d);
    });
  } else {
    el.innerHTML =
      '<h3>工程管理</h3><p>当前工程自动保存在此浏览器。换设备或清理浏览数据前，请下载备份。</p><button class="wide" id="backup">下载工程 JSON</button><button class="wide" id="restore">打开工程 JSON</button><input id="json" type="file" accept=".json" hidden><button class="wide" id="fresh">新建工程</button><p>在画布上拖动文字或背景，双击文字开始编辑。Ctrl / ⌘ + Z 撤销。</p>';
    $("backup").onclick = () =>
      download(new Blob([JSON.stringify(s)]), s.name + ".json");
    $("restore").onclick = () => $("json").click();
    $("json").onchange = async (e) => {
      try {
        let obj = JSON.parse(await e.target.files[0].text());
        validate(obj);
        await preload(obj);
        change(() => (s = obj));
      } catch {
        toast("工程文件无效");
      }
    };
    $("fresh").onclick = () => {
      if (confirm("新建将替换当前工程，是否继续？"))
        change(() => {
          s.name = "未命名工程";
          s.pages = [page("你的标题", "在这里写下副标题", 1)];
          s.pos = 0;
        });
    };
  }
  icons();
}
function validate(o) {
  if (
    !o ||
    !Array.isArray(o.pages) ||
    !o.pages.length ||
    !Number.isInteger(o.pos) ||
    !o.pages[o.pos] ||
    !Number.isInteger(o.ratio) ||
    !sizes[o.ratio] ||
    ![o.brand, o.name, o.accent].every((x) => typeof x === "string")
  )
    throw Error();
  for (let p of o.pages) {
    if (
      !(
        (Number.isInteger(p.img) && photos[p.img]) ||
        (typeof p.img === "string" &&
          /^data:image\/(png|jpeg);base64,/.test(p.img))
      ) ||
      !Number.isInteger(p.style) ||
      !styles[p.style] ||
      !Array.isArray(p.extra)
    )
      throw Error();
    for (let k in page("", "", 0))
      if (
        !["img", "extra"].includes(k) &&
        typeof p[k] !== typeof page("", "", 0)[k]
      )
        throw Error();
    for (let q of [p, ...p.extra])
      for (let k of [
        "leading",
        "spacing",
        "weight",
        "shadow",
        "rotation",
        "alpha",
        "aspect",
      ])
        if (q[k] != null && !Number.isFinite(q[k])) throw Error();
    for (let q of p.extra)
      if (
        q.size <= 0 ||
        q.size > 1600 ||
        (q.aspect != null && q.aspect <= 0) ||
        (q.kind === "image" &&
          (typeof q.src !== "string" ||
            !/^data:image\/(png|jpeg);base64,/.test(q.src))) ||
        ![q.size, q.x, q.y].every(Number.isFinite) ||
        typeof q.text !== "string" ||
        typeof q.color !== "string"
      )
        throw Error();
  }
}
function thumbs() {
  s.pages.forEach((p, i) => draw($("thumb" + i), p, i, s.ratio, 154));
}
function render() {
  layer = -1;
  $("ratio").value = s.ratio;
  bind("name", s, "name");
  $("pages").innerHTML = s.pages
    .map(
      (p, i) =>
        '<button class="' +
        (i === s.pos ? "selected" : "") +
        '"><canvas id="thumb' +
        i +
        '"></canvas><span>' +
        (i + 1) +
        "</span></button>",
    )
    .join("");
  [...$("pages").children].forEach((b, i) => (b.onclick = () => go(i)));
  thumbs();
  props();
  tools();
  paint();
  flushSave();
  $("thumb" + s.pos).scrollIntoView({ block: "nearest", inline: "nearest" });
}
function go(i) {
  if (i === s.pos) return;
  $("thumb" + s.pos).parentNode.classList.remove("selected");
  s.pos = i;
  layer = -1;
  $("thumb" + i).parentNode.classList.add("selected");
  props();
  if (tab === 0) {
    document
      .querySelectorAll("#tools .tile")
      .forEach((b, j) => b.classList.toggle("selected", j === cur().style));
  } else if (tab !== 1) tools();
  paint();
}
function change(f) {
  snap();
  f();
  render();
}
$("undo").onclick = () => {
  if (undo.length) {
    redo.push(s);
    s = undo.pop();
    render();
  }
};
$("redo").onclick = () => {
  if (redo.length) {
    undo.push(s);
    s = redo.pop();
    render();
  }
};
onkeydown = (e) => {
  if (
    !dlg.open &&
    (e.ctrlKey || e.metaKey) &&
    e.key.toLowerCase() === "z" &&
    !/INPUT|TEXTAREA/.test(e.target.tagName)
  ) {
    e.preventDefault();
    $(e.shiftKey ? "redo" : "undo").click();
  }
};
$("ratio").innerHTML = formats
  .map((f, i) => '<option value="' + i + '">' + f + "</option>")
  .join("");
$("ratio").onchange = () => change(() => (s.ratio = +$("ratio").value));
$("add").onclick = () =>
  change(() =>
    s.pages.splice(
      ++s.pos,
      0,
      page("新的篇章", "输入副标题", s.pos % 6, s.pages[s.pos - 1].style),
    ),
  );
$("minus").onclick = () => {
  z = Math.max(0.4, z - 0.2);
  if (ready) paint(false);
};
$("plus").onclick = () => {
  z = Math.min(4, z + 0.2);
  if (ready) paint(false);
};
$("fit").onclick = () => {
  z = 1;
  if (ready) paint(false);
};
onresize = () => {
  if (ready) paint(false);
};
let drag;
art.onpointerdown = (e) => {
  let r = art.getBoundingClientRect(),
    x = ((e.clientX - r.left) / r.width) * 1080,
    y = ((e.clientY - r.top) / r.width) * 1080,
    b = [...hit]
      .reverse()
      .find((t) =>
        t.contains
          ? t.contains(x, y)
          : x >= t.l && x <= t.b && y >= t.u && y <= t.v,
      );
  let active = hit.find((t) => t.id === layer),
    handle = active?.handles?.find(
      (v) => Math.hypot(x - v.x, y - v.y) < (12 * 1080) / r.width,
    );
  if (handle) {
    drag = {
      mode: handle.mode,
      r,
      b: active,
      q: cur().extra[layer],
      x: e.clientX,
      y: e.clientY,
      initial: cur().extra[layer].size,
      radius: Math.max(1, Math.hypot(x - active.x, y - active.y)),
    };
    art.setPointerCapture(e.pointerId);
    return;
  }
  layer = b?.id ?? -1;
  if (tab === 5) tools();
  let q = cur().extra[layer] || cur();
  if (q.locked) {
    props();
    paint(false);
    return;
  }
  drag = {
    r,
    q,
    b,
    x: e.clientX,
    y: e.clientY,
    a: b ? q.x : q.px,
    d: b ? q.y : q.py,
  };
  art.setPointerCapture(e.pointerId);
  props();
  paint(false);
};
art.onpointermove = (e) => {
  if (!drag) return;
  let { r, q, b, x, y, a, d } = drag;
  if (!drag.moved) {
    if (Math.hypot(e.clientX - drag.x, e.clientY - drag.y) < 3) return;
    snap();
    drag.moved = true;
  }
  if (drag.mode) return handleDrag(e, drag);
  let dx = ((e.clientX - x) / r.width) * 100,
    dy = ((e.clientY - y) / r.height) * 100;
  if (b) {
    q.x = a + dx;
    q.y = d + dy;
    if (layer >= 0 && !e.altKey) {
      for (let k of ["x", "y"]) if (Math.abs(q[k] - 50) < 1.2) q[k] = 50;
    }
  } else {
    q.px = clamp(a + dx * 3, -100, 100);
    q.py = clamp(d + dy * 3, -100, 100);
  }
  scheduleDrag();
};
art.onpointerup =
  art.onpointercancel =
  art.onlostpointercapture =
    () => {
      if (!drag) return;
      const moved = drag.moved;
      drag = null;
      cancelAnimationFrame(frame);
      frame = null;
      paint(moved === true);
      flushSave();
    };
art.ondblclick = () => $(layer < 0 ? "title" : "text")?.select();
dlg.addEventListener("close", () => {
  if ($("key")) $("key").value = "";
});
function modal(title, html, ok) {
  dlg.innerHTML =
    '<div class="row"><h3>' +
    title +
    '</h3><em></em><button id="close">✕</button></div>' +
    html +
    '<p id="msg"></p><button id="ok" class="wide red">' +
    ok +
    "</button>";
  $("close").onclick = () => dlg.close();
  dlg.showModal();
}
$("batch").onclick = () => {
  modal(
    "批量创作",
    '<label>每行一页，标题与副标题用 | 分隔</label><textarea id="rows" rows="6" placeholder="清晨漫步 | 沿着河畔走向老城&#10;午后小憩 | 找一家街角咖啡馆"></textarea><select id="mode"><option>轮换照片与模板</option><option>复用当前页设计</option></select><details><summary style="margin:16px 0;cursor:pointer">可选 · AI 起草文案</summary><p>仅使用你信任且允许浏览器跨域的 OpenAI 兼容接口。主题和临时密钥将发送给下方地址，可能产生费用。密钥不会保存。</p><input id="url" placeholder="https://…/v1/chat/completions"><input id="model" placeholder="模型名称"><input id="key" type="password" autocomplete="off" placeholder="临时 API Key"><input id="topic" placeholder="主题和内容要求"><button class="wide" id="ai">生成草稿</button></details>',
    "追加到当前工程",
  );
  const readKey = aiSettings.bindForm("chat", "url", "model", "key");
  $("ai").onclick = async (e) => {
    let btn = e.currentTarget;
    btn.disabled = true;
    try {
      let url = new URL($("url").value);
      if (url.protocol !== "https:" || !$("topic").value || !$("model").value)
        throw Error();
      let key = readKey();
      if (!key) throw Error();
      $("key").value = "";
      let res = await fetch(url, {
        method: "POST",
        redirect: "error",
        credentials: "omit",
        signal: AbortSignal.timeout(45000),
        headers: {
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: $("model").value,
          messages: [
            {
              role: "user",
              content:
                "写5页中文图文，每行仅输出六字以内标题|十五字以内副标题。主题：" +
                $("topic").value,
            },
          ],
        }),
      });
      await checkService(res);
      if (btn.isConnected)
        $("rows").value = (await res.json()).choices[0].message.content;
    } catch (e) {
      if (btn.isConnected)
        $("msg").textContent = serviceMessage(
          e,
          "生成失败，请检查 HTTPS 接口、模型、密钥和跨域支持",
        );
    } finally {
      btn.disabled = false;
    }
  };
  $("ok").onclick = () => {
    let list = $("rows")
      .value.trim()
      .split("\n")
      .filter((v) => v.trim());
    if (!list.length || list.length > 50)
      return ($("msg").textContent = "请输入 1 至 50 行");
    let base = cur();
    change(() => {
      s.pos = s.pages.length;
      list.forEach((v, i) => {
        let [title, sub = ""] = v.split(/[|｜]/).map((x) => x.trim());
        s.pages.push(
          $("mode").selectedIndex
            ? { ...copy(base), title, sub }
            : page(title, sub, [3, 4, 5, 0, 1, 2][i % 6], i % 8),
        );
      });
    });
    dlg.close();
  };
};
function download(blob, name) {
  let a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
$("export").onclick = () => {
  modal(
    "导出作品",
    '<select id="scope"><option>当前页 PNG</option><option>全部页面 ZIP</option><option>全部页面 × 四种尺寸 ZIP</option><option>全部页面 · PDF 画册</option><option>当前页 · SVG 混合矢量</option><option>当前页 · PSD 分层</option></select><p id="check"></p>',
    "下载",
  );
  let scan = () => {
    let m = $("scope").selectedIndex,
      arr = [],
      warnings = [],
      c = document.createElement("canvas");
    for (let r of m === 2 ? [0, 1, 2, 3] : [s.ratio])
      s.pages.forEach((p, i) => {
        if ((!m || m > 3) && i !== s.pos) return;
        arr.push([p, i, r]);
        let w = draw(c, p, i, r, 160);
        if (w.length)
          warnings.push(
            "第 " + (i + 1) + " 页 " + sizes[r].join("×") + " " + w.join("、"),
          );
      });
    $("check").textContent =
      "共 " +
      arr.length +
      " 张。" +
      (warnings.length
        ? warnings.join("；")
        : "未发现文字越界或图片清晰度问题。");
    return arr;
  };
  $("scope").onchange = scan;
  scan();
  $("ok").onclick = async () => {
    let format = $("scope").selectedIndex;
    $("scope").disabled = true;
    let items = scan(),
      zip,
      c = document.createElement("canvas"),
      n = 0;
    $("ok").disabled = true;
    $("close").disabled = true;
    dlg.oncancel = (e) => e.preventDefault();
    try {
      $("msg").textContent = "正在准备高清图片…";
      try {
        await Promise.all(
          [...new Set(items.filter(([p]) => !p.plain).map(([p]) => p.img))].map(
            original,
          ),
        );
      } catch {
        $("msg").textContent = "原图加载失败，请检查网络或完整解压文件后重试";
        return;
      }
      if (format === 1 || format === 2) {
        await vendor("jszip.min.js");
        zip = new JSZip();
      }
      if (format >= 3) {
        await exportDesign(format);
        dlg.close();
        return;
      }
      for (let [p, i, r] of items) {
        $("msg").textContent = "处理中 " + ++n + " / " + items.length;
        draw(c, p, i, r);
        let data = await new Promise((f) => c.toBlob(f));
        if (!data) throw Error();
        let file =
          sizes[r].join("x") + "-" + String(i + 1).padStart(2, "0") + ".png";
        if ($("scope").selectedIndex === 0) download(data, file);
        else zip.file(file, data);
      }
      if ($("scope").selectedIndex !== 0)
        download(await zip.generateAsync({ type: "blob" }), s.name + ".zip");
      dlg.close();
    } catch {
      $("msg").textContent = "导出失败，请减少页数后重试";
    } finally {
      $("scope").disabled = false;
      $("close").disabled = $("ok").disabled = false;
      dlg.oncancel = null;
    }
  };
};
async function preload(o) {
  await Promise.all(
    [
      ...new Set([
        ...o.pages.flatMap((p) =>
          p.extra.filter((q) => q.kind === "image").map((q) => q.src),
        ),
        ...o.pages.filter((p) => !Number.isInteger(p.img)).map((p) => p.img),
      ]),
    ].map((v) => load(v).decode()),
  );
}
async function start() {
  await Promise.all(
    photos.map(async (src, i) => {
      let im = new Image();
      im.src = window.previews?.[i] || src;
      try {
        await im.decode();
      } catch {
        im.src = src;
        await im.decode();
      }
      cache.set(src, im);
    }),
  );
  try {
    let req = indexedDB.open("folio-studio", 1);
    req.onupgradeneeded = () => req.result.createObjectStore("data");
    let old = await new Promise((resolve, reject) => {
      let timedOut = false;
      const deadline = setTimeout(() => {
        timedOut = true;
        reject(Error("数据库响应超时"));
      }, 5000);
      req.onblocked = req.onerror = () => {
        clearTimeout(deadline);
        timedOut = true;
        reject(Error("数据库不可用"));
      };
      req.onsuccess = () => {
        if (timedOut) {
          req.result.close();
          return;
        }
        clearTimeout(deadline);
        db = req.result;
        let q = db.transaction("data").objectStore("data").get("current");
        q.onsuccess = () => resolve(q.result);
        q.onerror = reject;
      };
    });
    if (old) {
      validate(old);
      await preload(old);
      s = old;
    }
  } catch {
    db = null;
    $("status").textContent = "请手动备份";
  }
  $("starting")?.remove();
  render();
  ready = true;
}
start().catch((e) => {
  console.error(e);
  toast("加载失败，请确认所有文件已解压");
});
