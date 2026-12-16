function layerName(q) {
  return q.kind === "image"
    ? "图片"
    : q.kind === "rect"
      ? "矩形"
      : q.kind === "circle"
        ? "椭圆"
        : "文字";
}
function typography(ctx, q) {
  ctx.letterSpacing = (q.spacing ?? 0) + "px";
  ctx.shadowBlur = (q.shadow || 0) * ctx.getTransform().a;
  ctx.shadowColor = "#000a";
}
function drawLayer(a, p, q, id, h, boxes, issues) {
  if (q.hidden) return;
  const x = q.x * 10.8,
    y = (q.y * h) / 100,
    r = ((q.rotation || 0) * Math.PI) / 180,
    C = Math.cos(r),
    S = Math.sin(r);
  a.save();
  a.translate(x, y);
  a.rotate(r);
  a.globalAlpha = (q.alpha ?? 100) / 100;
  a.fillStyle = q.color;
  let w = q.size,
    H = (w * (q.aspect ?? 100)) / 100;
  if (q.kind === "image") {
    let im = load(q.src);
    H = (w * im.height) / im.width;
    a.drawImage(im, -w / 2, -H / 2, w, H);
  } else if (q.kind === "rect") a.fillRect(-w / 2, -H / 2, w, H);
  else if (q.kind === "circle") {
    a.beginPath();
    a.ellipse(0, 0, w / 2, H / 2, 0, 0, Math.PI * 2);
    a.fill();
  } else {
    typography(a, q);
    a.shadowBlur =
      (q.shadow || 0) * Math.hypot(a.getTransform().a, a.getTransform().b);
    a.font = (q.weight ?? 700) + " " + q.size + "px " + (q.font || p.font);
    let rows = q.text.split("\n"),
      step = (q.size * (q.leading ?? 116)) / 100;
    w = Math.min(
      1020,
      Math.max(16, ...rows.map((t) => a.measureText(t).width)),
    );
    H = q.size + (rows.length - 1) * step;
    a.textBaseline = "middle";
    a.textAlign = q.align || "center";
    rows.forEach((v, i) =>
      a.fillText(
        v,
        q.align === "left" ? -w / 2 : q.align === "right" ? w / 2 : 0,
        (i - (rows.length - 1) / 2) * step,
        1020,
      ),
    );
  }
  a.restore();
  const dx = (Math.abs(C * w) + Math.abs(S * H)) / 2,
    dy = (Math.abs(S * w) + Math.abs(C * H)) / 2;
  if (x - dx < 0 || x + dx > 1080 || y - dy < 0 || y + dy > h)
    issues.push("图层 " + (id + 1) + " 超出画布");
  boxes.push({
    id,
    x,
    y,
    r,
    w,
    H,
    contains: (u, v) =>
      Math.abs((u - x) * C + (v - y) * S) <= w / 2 &&
      Math.abs((v - y) * C - (u - x) * S) <= H / 2,
  });
}
function selectLayer(n) {
  layer = n;
  props();
  paint();
  flushSave();
  if (tab === 5) tools();
}
function insertLayer(opts) {
  snap();
  cur().extra.push({
    x: 50,
    y: 50,
    size: 350,
    color: s.accent,
    text: "",
    ...opts,
  });
  selectLayer(cur().extra.length - 1);
}
function advanced(p, q) {
  const item = q || p,
    shape = q && ["image", "circle", "rect"].includes(q.kind);
  let panel = document.createElement("div");
  $("newtext").before(panel);
  function slider(k, title, min, max, def) {
    let d = document.createElement("div");
    d.innerHTML = range(k, title, min, max, item[k] ?? def);
    panel.append(d);
    bind(k, item, k, true);
    $(k).value = item[k] ?? def;
  }
  if (shape) {
    $("text").previousElementSibling.remove();
    $("text").hidden = true;
    $("font").parentNode.previousElementSibling.textContent =
      q.kind === "image" ? "图片图层" : "填充色";
    $("font").hidden = true;
    $("color").hidden = q.kind === "image";
    $("size").previousElementSibling.firstChild.textContent = "宽度　";
    $("size").max = 1600;
    $("size").value = q.size;
    if (q.kind !== "image") slider("aspect", "高度 / 宽度 %", 5, 260, 100);
  } else {
    if (q) {
      let align = document.createElement("select");
      align.id = "textAlign";
      align.innerHTML =
        '<option value="center">居中</option><option value="left">左对齐</option><option value="right">右对齐</option>';
      panel.append(align);
      bind("textAlign", q, "align");
      align.value = q.align || "center";
    }
    slider("spacing", "字距", -5, 36, 0);
    slider("leading", "行距 %", 80, 220, 116);
    slider("weight", "字重", 300, 900, 700);
    $("weight").step = 100;
    slider("shadow", "文字阴影", 0, 48, 0);
  }
  if (q) {
    slider("rotation", "旋转 °", -180, 180, 0);
    slider("alpha", "不透明度 %", 0, 100, 100);
    let d = document.createElement("div");
    d.className = "row";
    d.innerHTML =
      '<button id="centerLayer">居中</button><button id="cloneLayer">复制</button><button id="lockLayer">' +
      (q.locked ? "解除锁定" : "锁定位置") +
      "</button>";
    panel.append(d);
    $("centerLayer").onclick = () => {
      if (q.locked) return toast("请先解除锁定");
      snap();
      q.x = q.y = 50;
      paint();
    };
    $("cloneLayer").onclick = () =>
      insertLayer({ ...copy(q), x: q.x + 3, y: q.y + 3 });
    $("lockLayer").onclick = () => {
      snap();
      q.locked = !q.locked;
      selectLayer(layer);
    };
  }
}
async function raster(file, transparent = false) {
  const im = await createImageBitmap(file),
    c = document.createElement("canvas"),
    k = Math.min(1, 2400 / Math.max(im.width, im.height));
  c.width = Math.max(1, Math.round(im.width * k));
  c.height = Math.max(1, Math.round(im.height * k));
  c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
  im.close();
  let src = c.toDataURL(transparent ? "image/png" : "image/jpeg", 0.93);
  await load(src).decode();
  return src;
}
function studio(el) {
  el.innerHTML =
    '<h3>创作工具</h3><button class="wide red" id="generate">✦ AI 生图</button><button class="wide" id="match">智能复刻版式</button><hr><h4>添加自由图层</h4><div class="row"><button id="type">文字</button><button id="photo">图片</button></div><div class="row"><button id="box">矩形</button><button id="oval">椭圆</button></div><input id="asset" type="file" accept="image/*" hidden><hr><h4>图层顺序</h4><p>上方图层优先显示。拖动时自动吸附中心，按 Alt 关闭吸附。</p><div id="stack"></div><button id="base" class="wide">标题与背景</button>';
  $("generate").onclick = () => createDialog("picture");
  $("match").onclick = referenceDialog;
  $("type").onclick = () => {
    $("newtext").click();
    tools();
  };
  $("photo").onclick = () => $("asset").click();
  $("asset").onchange = async (e) => {
    try {
      let p = cur(),
        src = await raster(e.target.files[0], true);
      if (p === cur()) insertLayer({ kind: "image", src, size: 460 });
    } catch {
      toast("图片无法读取");
    }
  };
  $("box").onclick = () => insertLayer({ kind: "rect", aspect: 45 });
  $("oval").onclick = () => insertLayer({ kind: "circle" });
  $("base").onclick = () => selectLayer(-1);
  let list = cur().extra;
  list.forEach((q, i) => {
    let row = document.createElement("div");
    row.className = "row stack";
    row.innerHTML =
      "<button>" +
      layerName(q) +
      " " +
      (i + 1) +
      '</button><button title="显示或隐藏">' +
      (q.hidden ? "显" : "隐") +
      '</button><button title="上移">↑</button><button title="下移">↓</button>';
    let [pick, hide, up, down] = row.children;
    pick.classList.toggle("on", i === layer);
    pick.onclick = () => selectLayer(i);
    hide.onclick = () => {
      snap();
      q.hidden = !q.hidden;
      selectLayer(i);
    };
    up.disabled = i === list.length - 1;
    down.disabled = !i;
    for (let [btn, d] of [
      [up, 1],
      [down, -1],
    ])
      btn.onclick = () => {
        snap();
        list.splice(i, 1);
        list.splice(i + d, 0, q);
        selectLayer(i + d);
      };
    $("stack").prepend(row);
  });
}
// Compare edge density across horizontal bands, using the less busy margins for alignment.
function analyse(im) {
  const c = document.createElement("canvas");
  c.width = 96;
  c.height = 120;
  const a = c.getContext("2d");
  a.drawImage(im, 0, 0, 96, 120);
  const pixels = a.getImageData(0, 0, 96, 120).data,
    bins = new Map(),
    bands = [0, 0, 0],
    columns = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
  for (let y = 1; y < 120; y++)
    for (let x = 1; x < 96; x++) {
      let i = 4 * (y * 96 + x),
        rgb = [pixels[i], pixels[i + 1], pixels[i + 2]],
        key = rgb.map((v) => v >> 5).join("-"),
        b = Math.floor(y / 40),
        col = Math.floor(x / 32);
      let edge = rgb.reduce(
        (sum, v, j) =>
          sum +
          Math.abs(v - pixels[i + j - 4]) +
          Math.abs(v - pixels[i + j - 384]),
        0,
      );
      bands[b] += edge;
      columns[b][col] += edge;
      let bin = bins.get(key) || [0, 0, 0, 0];
      bin[3]++;
      rgb.forEach((v, k) => (bin[k] += v));
      bins.set(key, bin);
    }
  let colors = [...bins.values()]
      .sort((u, v) => v[3] - u[3])
      .map((v) => v.slice(0, 3).map((x) => Math.round(x / v[3]))),
    palette = [];
  for (let rgb of colors) {
    if (palette.every((v) => Math.hypot(...v.map((x, i) => x - rgb[i])) > 68))
      palette.push(rgb);
    if (palette.length === 5) break;
  }
  const band = bands.indexOf(Math.min(...bands)),
    [left, , right] = columns[band];
  return {
    style: band === 0 ? 1 : band === 1 ? 5 : 0,
    align:
      left < right * 0.8 ? "left" : right < left * 0.8 ? "right" : "center",
    palette: palette.map(
      (rgb) => "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join(""),
    ),
  };
}
function referenceDialog() {
  modal(
    "智能复刻版式",
    '<p>选择有权使用的参考图。本机分析主色与留白，用当前文案和照片新建一页。不会识别原文或分离主体。</p><input type="file" id="ref" accept="image/*"><div class="row compare"><img hidden id="sample"><canvas hidden id="draft"></canvas></div><div class="row" id="palette"></div><label>版式</label><select id="layout">' +
      styles
        .map((x, i) => '<option value="' + i + '">' + x + "</option>")
        .join("") +
      '</select><label>底图</label><select id="source"><option>当前照片</option><option>参考图原图（含原有文字）</option></select>',
    "插入新页",
  );
  let draft,
    src,
    version = 0;
  $("ok").disabled = true;
  function preview() {
    if (!draft) return;
    draft.style = +$("layout").value;
    draft.plain = null;
    draft.img = $("source").selectedIndex ? src : cur().img;
    draw($("draft"), draft, s.pos + 1);
    $("draft").hidden = false;
  }
  $("source").onchange = $("layout").onchange = preview;
  $("ref").onchange = async (e) => {
    const token = ++version,
      el = e.target;
    $("ok").disabled = true;
    try {
      const url = await raster(el.files[0]);
      if (!el.isConnected || !dlg.open || token !== version) return;
      src = url;
      let { style, align, palette } = analyse(load(src));
      draft = {
        ...copy(cur()),
        style,
        align,
        size: 100,
        x: 0,
        y: 0,
        px: 0,
        py: 0,
        scale: 100,
        color: "",
        accent: palette[1] || palette[0],
      };
      $("sample").src = src;
      $("sample").hidden = false;
      $("layout").value = style;
      $("palette").replaceChildren();
      for (let hex of palette) {
        let b = document.createElement("button");
        b.title = hex;
        b.className = "swatch";
        b.style.background = hex;
        b.onclick = () => {
          draft.accent = hex;
          preview();
          $("msg").textContent = "当前页强调色 " + hex;
        };
        $("palette").append(b);
      }
      $("msg").textContent =
        "已匹配 " + styles[style] + "，点击色块切换本页强调色。";
      preview();
      $("ok").disabled = false;
    } catch {
      if (el.isConnected) $("msg").textContent = "无法读取参考图";
    }
  };
  $("ok").onclick = () => {
    change(() => s.pages.splice(++s.pos, 0, draft));
    dlg.close();
  };
}
function imageDialog() {
  modal(
    "AI 生图",
    '<label>画面描述</label><textarea id="prompt" rows="3" placeholder="清晨的海边，胶片质感，下方留白，不要文字"></textarea><label>图片生成接口 · OpenAI 兼容</label><input id="endpoint" value="https://api.openai.com/v1/images/generations"><label>模型</label><input id="imageModel" value="gpt-image-1"><label>临时 API Key</label><input type="password" id="imageKey" autocomplete="off"><label>生成尺寸</label><select id="imageSize"><option>1024x1536</option><option>1024x1024</option><option>1536x1024</option></select><p>仅向上方 HTTPS 地址发送提示词、模型、尺寸和临时密钥。请核对域名，服务商可能收费。关闭窗口无法保证取消计费。</p><img id="result" hidden><select id="target"><option>替换当前背景</option><option>添加为自由图层</option><option>复制当前页并替换背景</option></select>',
    "生成 1 张图片",
  );
  $("imageSize").selectedIndex = [0, 1, 0, 2][s.ratio];
  const readKey = aiSettings.bindForm(
    "image",
    "endpoint",
    "imageModel",
    "imageKey",
  );
  const key = $("imageKey"),
    btn = $("ok"),
    controller = new AbortController();
  dlg.addEventListener(
    "close",
    () => {
      key.value = "";
      controller.abort();
    },
    { once: true },
  );
  btn.onclick = async () => {
    let signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(180000),
    ]);
    try {
      const url = new URL($("endpoint").value.trim()),
        prompt = $("prompt").value.trim(),
        model = $("imageModel").value.trim();
      if (
        url.protocol !== "https:" ||
        url.username ||
        url.password ||
        !prompt ||
        !model ||
        !readKey()
      )
        throw Error("form");
      let token = readKey();
      key.value = "";
      btn.disabled = true;
      $("msg").textContent = "正在生成，请稍候…";
      const res = await fetch(url, {
        method: "POST",
        mode: "cors",
        credentials: "omit",
        redirect: "error",
        referrerPolicy: "no-referrer",
        signal,
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          prompt,
          size: $("imageSize").value,
          n: 1,
        }),
      });
      if (!res.ok) throw Error("HTTP " + res.status);
      const item = (await res.json()).data?.[0];
      let blob;
      if (item?.b64_json) {
        const raw = atob(item.b64_json);
        blob = new Blob([Uint8Array.from(raw, (v) => v.charCodeAt(0))], {
          type: "image/png",
        });
      } else if (item?.url && new URL(item.url).protocol === "https:") {
        const pic = await fetch(item.url, {
          signal,
          credentials: "omit",
          referrerPolicy: "no-referrer",
          redirect: "error",
        });
        if (!pic.ok) throw Error();
        blob = await pic.blob();
      } else throw Error();
      let src = await raster(blob);
      if (!btn.isConnected || !dlg.open) return;
      $("result").src = src;
      $("result").hidden = false;
      btn.textContent = "应用图片";
      $("msg").textContent = "已生成，请确认使用方式。";
      btn.onclick = () => {
        let target = $("target").selectedIndex;
        if (target === 1) insertLayer({ kind: "image", src, size: 550 });
        else
          change(() => {
            if (target === 2) {
              let next = copy(cur());
              s.pages.splice(++s.pos, 0, next);
            }
            Object.assign(cur(), {
              img: src,
              plain: null,
              scale: 100,
              px: 0,
              py: 0,
            });
          });
        dlg.close();
      };
    } catch (e) {
      if (btn.isConnected)
        $("msg").textContent =
          e.message === "form"
            ? "请填写完整信息并使用 HTTPS 地址"
            : (/^(HTTP \d+)$/.test(e.message) ? e.message + " · " : "") +
              "生成失败，请检查接口、跨域、密钥或返回格式。重试前请查看服务商记录。";
    } finally {
      btn.disabled = false;
    }
  };
}
// Handles are drawn only on the interactive canvas after rendering the design.
function outline() {
  let b = hit.find((t) => t.id === layer),
    q = cur().extra[layer];
  if (!b || !q) return;
  const a = art.getContext("2d"),
    unit = 1080 / art.getBoundingClientRect().width;
  a.save();
  a.translate(b.x, b.y);
  a.rotate(b.r);
  a.lineWidth = unit * 1.5;
  a.strokeStyle = q.locked ? "#aaa" : "#2f75ff";
  a.fillStyle = "white";
  a.strokeRect(-b.w / 2, -b.H / 2, b.w, b.H);
  if (!q.locked) {
    b.handles = [];
    for (let [mode, u, v] of [
      ["size", b.w / 2, b.H / 2],
      ["rotation", 0, -b.H / 2 - unit * 21],
    ]) {
      if (mode === "rotation") {
        a.beginPath();
        a.moveTo(0, -b.H / 2);
        a.lineTo(u, v);
        a.stroke();
      }
      a.beginPath();
      a.arc(u, v, 5 * unit, 0, Math.PI * 2);
      a.fill();
      a.stroke();
      b.handles.push({
        mode,
        x: b.x + u * Math.cos(b.r) - v * Math.sin(b.r),
        y: b.y + v * Math.cos(b.r) + u * Math.sin(b.r),
      });
    }
  }
  a.restore();
}
function handleDrag(e, drag) {
  let { r, b, q, mode } = drag,
    x = ((e.clientX - r.left) * 1080) / r.width - b.x,
    y = ((e.clientY - r.top) * 1080) / r.width - b.y;
  if (mode === "size")
    q.size = clamp(
      Math.round((drag.initial * Math.hypot(x, y)) / drag.radius),
      24,
      +$("size").max,
    );
  else {
    let angle = (Math.atan2(y, x) * 180) / Math.PI + 90;
    q.rotation = Math.round(angle > 180 ? angle - 360 : angle);
    if (e.shiftKey) q.rotation = Math.round(q.rotation / 15) * 15;
  }
  $(mode).value = q[mode];
  $(mode + "Val").textContent = q[mode];
  scheduleDrag();
}
