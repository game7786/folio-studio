function openBench() {
  tab = 6;
  tools();
}
document.getElementById("bench").onclick = openBench;
function workbench(el) {
  el.innerHTML =
    '<h3>创作工具箱</h3><p>批量制作</p><button class="wide red" id="series">✦ 一句话生成整套图文</button><button class="wide" id="products">商品海报 · 批量套版</button><hr><p>图片处理 · 本机运行</p><button class="wide" id="ocr">识别图片文字 OCR</button><button class="wide" id="cut">抠图与自动拆层</button><hr><h4>模板与素材库</h4><button class="wide" id="gallery">模板广场 · 分享与导入</button><div class="row"><button id="collect">收藏本页</button><button id="uploadLib">存入图片</button></div><input hidden id="assets" type="file" multiple accept="image/*"><div id="library"></div><button class="wide" id="backStudio">返回图层工具</button>';
  $("gallery").onclick = gallery;
  $("series").onclick = () => createDialog("series");
  $("products").onclick = productDialog;
  $("ocr").onclick = ocrDialog;
  $("cut").onclick = cutDialog;
  $("backStudio").onclick = () => {
    tab = 5;
    tools();
  };
  library();
}
function appendPages(list) {
  change(() => {
    s.pos = s.pages.length;
    s.pages.push(...list);
  });
  dlg.close();
}
function viewPages(list) {
  let wrap = $("proof");
  wrap.replaceChildren();
  list.forEach((p, i) => {
    let c = surface(1, 1);
    draw(c, p, s.pages.length + i, s.ratio, 220);
    wrap.append(c);
  });
}
function seriesDialog() {
  modal(
    "一句话生成整套图文",
    '<textarea id="brief" rows="3" placeholder="例如：为初学者制作一套周末徒步指南，语气轻松"></textarea><div class="row"><select id="count">' +
      [3, 4, 5, 6, 8, 10]
        .map((n) => '<option value="' + n + '">' + n + " 页</option>")
        .join("") +
      '</select><select id="seriesStyle"><option>自动匹配内置照片</option><option>沿用当前页面设计</option></select></div><label>兼容 Chat Completions 的 HTTPS 接口</label><input id="chatUrl" value="https://api.openai.com/v1/chat/completions"><input id="chatModel" value="gpt-4o-mini"><input id="chatKey" type="password" autocomplete="off" placeholder="临时 API Key"><p>向上方服务商发送主题和生成要求，可能收费。使用现有配图，不会上传工程。</p><div id="proof"></div>',
    "生成并预览",
  );
  $("count").value = "5";
  const readKey = aiSettings.bindForm(
    "chat",
    "chatUrl",
    "chatModel",
    "chatKey",
  );
  const key = $("chatKey"),
    ok = $("ok"),
    ctrl = new AbortController();
  dlg.addEventListener(
    "close",
    () => {
      key.value = "";
      ctrl.abort();
    },
    { once: true },
  );
  ok.onclick = async () => {
    try {
      let n = +$("count").value,
        url = new URL($("chatUrl").value),
        model = $("chatModel").value.trim(),
        brief = $("brief").value.trim(),
        token = readKey(),
        same = $("seriesStyle").selectedIndex;
      if (
        !model ||
        !brief ||
        !token ||
        url.protocol !== "https:" ||
        url.username ||
        url.password
      )
        return ($("msg").textContent =
          "请填写主题、HTTPS 地址、模型和临时密钥");
      key.value = "";
      ok.disabled = true;
      $("msg").textContent = "正在策划封面、正文和结尾…";
      let res = await fetch(url, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        redirect: "error",
        credentials: "omit",
        referrerPolicy: "no-referrer",
        signal: AbortSignal.any([ctrl.signal, AbortSignal.timeout(90000)]),
        body: JSON.stringify({
          model,
          messages: [
            {
              role: "system",
              content:
                "为主题创作" +
                n +
                '页中文图文，封面、要点、总结。只返回 JSON 数组，每项形如 {"title":"6字以内","sub":"24字以内","photo":1,"style":0}。photo 0山野1湖畔2船3富士山4古城5都市；style 0旅行1留白2胶片3大字4艺术5暗调6明信片7极简。',
            },
            { role: "user", content: brief },
          ],
        }),
      });
      if (!res.ok) throw Error(String(res.status));
      let raw = (await res.json()).choices[0].message.content,
        list = JSON.parse(
          raw.slice(raw.indexOf("["), raw.lastIndexOf("]") + 1),
        );
      if (!ok.isConnected || ctrl.signal.aborted) return;
      if (!Array.isArray(list) || list.length !== n) throw Error();
      let drafts = list.map(({ title, sub, photo, style }, i) => {
        if (
          typeof title !== "string" ||
          !title.trim() ||
          typeof sub !== "string"
        )
          throw Error();
        let item = same
          ? { ...copy(cur()), title, sub }
          : page(
              title,
              sub,
              Number.isInteger(photo) && photos[photo] ? photo : i % 6,
              Number.isInteger(style) && styles[style] ? style : i % 8,
            );
        if (!same && title.length > 6)
          item.size = Math.max(48, Math.round(500 / title.length));
        return item;
      });
      viewPages(drafts);
      $("msg").textContent = "确认后将追加 " + n + " 页，可逐页编辑。";
      ok.textContent = "添加到工程";
      ok.onclick = () => appendPages(drafts);
    } catch (e) {
      if (ok.isConnected)
        $("msg").textContent =
          "生成失败 " +
          (/^\d{3}$/.test(e.message) ? e.message : "") +
          "，请检查接口、跨域、模型和返回页数。";
    } finally {
      ok.disabled = false;
    }
  };
}
function productDialog() {
  modal(
    "批量商品海报",
    '<p>每行一个商品，按顺序匹配图片。商品名、价格、卖点用 | 或制表符分隔。可从表格直接粘贴，最多 30 行。</p><textarea id="goods" rows="5" placeholder="手冲咖啡 | ¥39 | 新鲜烘焙&#10;冰拿铁 | ¥26 | 燕麦奶"></textarea><label>商品图（可选，选一张共用或按文件名排序逐一匹配）</label><input id="goodsPhotos" type="file" accept="image/*" multiple><select id="goodsMode"><option>替换背景图</option><option>作为商品图层叠加</option></select><div id="proof"></div>',
    "套用当前页并预览",
  );
  const ok = $("ok");
  let drafts,
    revision = 0;
  for (let id of ["goods", "goodsPhotos", "goodsMode"])
    $(id).oninput = () => {
      revision++;
      drafts = null;
      $("proof").replaceChildren();
      ok.textContent = "重新预览";
    };
  ok.onclick = async () => {
    if (drafts) return appendPages(drafts);
    let rows = $("goods")
        .value.trim()
        .split("\n")
        .filter((x) => x.trim())
        .map((v) => v.split(/[|｜\t]/).map((x) => x.trim())),
      files = [...$("goodsPhotos").files].sort((a, b) =>
        a.name.localeCompare(b.name, "zh", { numeric: true }),
      ),
      overlay = $("goodsMode").selectedIndex;
    if (
      rows.length > 30 ||
      rows.some((r) => !r[0] || !r[1]) ||
      (files.length > 1 && files.length !== rows.length)
    )
      return ($("msg").textContent = "请检查商品名、价格和图片数量。");
    try {
      ok.disabled = true;
      const start = revision;
      let imgs = [];
      for (let f of files) imgs.push(await raster(f, !!overlay));
      if (!ok.isConnected || start !== revision) return;
      drafts = rows.map(([title, price, sub = ""], i) => {
        let p = { ...copy(cur()), title, sub },
          src = imgs[i] || imgs[0];
        if (src && !overlay)
          Object.assign(p, { img: src, plain: null, scale: 100, px: 0, py: 0 });
        if (src && overlay)
          p.extra.push({
            kind: "image",
            src,
            x: 50,
            y: 46,
            size: 480,
            text: "",
            color: "#ffffff",
          });
        p.extra.push(
          {
            kind: "rect",
            size: 295,
            aspect: 34,
            x: 78,
            y: 16,
            text: "",
            color: s.accent,
          },
          {
            text: price,
            x: 78,
            y: 16,
            size: Math.max(24, Math.min(58, Math.round(375 / price.length))),
            color: "#ffffff",
            font: "sans-serif",
          },
        );
        return p;
      });
      viewPages(drafts);
      $("msg").textContent =
        "共 " + drafts.length + " 张，可继续调整商品信息。";
      ok.textContent = "添加到工程";
    } catch {
      drafts = null;
      if (ok.isConnected) $("msg").textContent = "图片读取失败";
    } finally {
      ok.disabled = false;
    }
  };
}
function ocrDialog() {
  modal(
    "识别图片文字",
    '<p>导入截图或照片，识别后可校对并创建文字图层。模型在本机运行。</p><input id="scanFile" type="file" accept="image/*"><select id="language"><option value="chi_sim+eng">简体中文 + English</option><option value="eng">English</option><option value="chi_sim">简体中文</option></select><img id="scanImg" hidden><button hidden id="clean">清理汉字间空格</button><textarea hidden id="recognized" rows="5"></textarea><select hidden id="placeText"><option>添加为多行文字图层</option><option>首行作为标题，其余作为副标题</option><option>逐行拆成文字图层</option></select>',
    "开始识别",
  );
  const ok = $("ok"),
    file = $("scanFile"),
    out = $("recognized"),
    status = $("msg"),
    choice = $("placeText");
  let worker,
    done = false,
    cancel = false;
  dlg.addEventListener(
    "close",
    () => {
      cancel = true;
      worker?.terminate();
    },
    { once: true },
  );
  $("clean").onclick = () =>
    (out.value = out.value.replace(
      /(\p{Script=Han})[ \t]+(?=\p{Script=Han})/gu,
      "$1",
    ));
  file.onchange = $("language").onchange = () => {
    $("clean").hidden = out.hidden = choice.hidden = true;
    ok.textContent = "开始识别";
    done = false;
  };
  ok.onclick = async () => {
    if (done) {
      let rows = out.value
        .trim()
        .split("\n")
        .map((t) => t.trim())
        .filter(Boolean);
      if (!rows.length) return (status.textContent = "请先校对文字");
      if (choice.selectedIndex === 1)
        change(() => {
          cur().title = rows[0];
          cur().sub = rows.slice(1).join("\n");
        });
      else {
        let size = Math.max(
          24,
          Math.min(
            60,
            Math.floor(940 / Math.max(...rows.map((t) => t.length))),
            Math.floor(800 / rows.length),
          ),
        );
        let list = choice.selectedIndex === 2 ? rows : [rows.join("\n")];
        snap();
        list.forEach((text, i) =>
          cur().extra.push({
            text,
            size,
            x: 50,
            y: 50 + (i - (list.length - 1) / 2) * Math.min(8, 75 / list.length),
            color: "#ffffff",
            shadow: 10,
          }),
        );
        selectLayer(cur().extra.length - 1);
      }
      dlg.close();
      return;
    }
    if (!file.files.length) return (status.textContent = "请选择图片");
    try {
      const lang = $("language");
      ok.disabled = file.disabled = lang.disabled = true;
      status.textContent = "准备本地识别模型…";
      const src = await raster(file.files[0], true);
      if (cancel) return;
      $("scanImg").src = src;
      $("scanImg").hidden = false;
      await vendor("tesseract.min.js");
      if (cancel) return;
      const url = offline
        ? await offlineOCR()
        : (x) => new URL(x, document.baseURI).href;
      worker = await Tesseract.createWorker(lang.value, 1, {
        workerPath: url("worker.min.js"),
        corePath: url("tesseract-core-lstm.wasm.js"),
        langPath: url("."),
        workerBlobURL: false,
        logger: (m) => {
          if (m.status === "recognizing text")
            status.textContent =
              "文字识别 " + Math.round(m.progress * 100) + "%";
        },
        errorHandler: () => {
          status.textContent = "模型不可用，请通过 HTTP 访问并检查模型文件";
          ok.disabled = file.disabled = lang.disabled = false;
        },
      });
      if (cancel) return;
      const { data } = await worker.recognize(src);
      out.value = data.text.trim();
      $("clean").hidden = out.hidden = choice.hidden = false;
      done = true;
      ok.textContent = "应用校对结果";
      status.textContent = out.value
        ? "请校对识别结果，尤其是价格和数字。"
        : "未检测到清晰文字，可手动填写或更换图片。";
    } catch {
      status.textContent = "无法完成识别，请检查模型和图片。";
    } finally {
      worker?.terminate();
      worker = null;
      ok.disabled = file.disabled = false;
      if (!cancel) $("language").disabled = false;
    }
  };
}
function foreground(im, tolerance, split) {
  const scale = Math.min(1, 1500 / Math.max(im.width, im.height)),
    w = Math.max(1, Math.round(im.width * scale)),
    h = Math.max(1, Math.round(im.height * scale)),
    c = surface(w, h),
    a = c.getContext("2d");
  a.drawImage(im, 0, 0, w, h);
  const img = a.getImageData(0, 0, w, h),
    d = img.data,
    n = w * h,
    mark = new Uint8Array(n),
    queue = new Int32Array(n);
  const colors = [0, w - 1, n - w, n - 1]
    .filter((i) => d[i * 4 + 3] > 100)
    .map((i) => d.slice(i * 4, i * 4 + 3));
  let head = 0,
    end = 0;
  function visit(i) {
    if (mark[i]) return;
    let j = i * 4;
    if (
      d[j + 3] < 20 ||
      colors.some(
        (v) =>
          (d[j] - v[0]) ** 2 +
            (d[j + 1] - v[1]) ** 2 +
            (d[j + 2] - v[2]) ** 2 <=
          tolerance * tolerance,
      )
    ) {
      mark[i] = 1;
      d[j + 3] = 0;
      queue[end++] = i;
    }
  }
  function around(i, f) {
    if (i % w) f(i - 1);
    if (i % w < w - 1) f(i + 1);
    if (i >= w) f(i - w);
    if (i < n - w) f(i + w);
  }
  for (let x = 0; x < w; x++) {
    visit(x);
    visit(n - 1 - x);
  }
  for (let y = 0; y < h; y++) {
    visit(y * w);
    visit(y * w + w - 1);
  }
  while (head < end) around(queue[head++], visit);
  a.putImageData(img, 0, 0);
  if (end === n) throw Error("empty");
  if (!split) return { c, parts: [{ image: c, x: 0, y: 0 }] };
  let parts = [];
  function add(i) {
    if (!mark[i] && d[4 * i + 3] > 15) {
      mark[i] = 2;
      queue[end++] = i;
    }
  }
  for (let i = 0; i < n; i++) {
    if (mark[i] || d[4 * i + 3] <= 15) continue;
    head = end = 0;
    add(i);
    let l = w,
      r = 0,
      t = h,
      b = 0;
    while (head < end) {
      let j = queue[head++],
        x = j % w,
        y = Math.floor(j / w);
      l = Math.min(l, x);
      r = Math.max(r, x);
      t = Math.min(t, y);
      b = Math.max(b, y);
      around(j, add);
    }
    if (end < Math.max(15, n * 0.001)) continue;
    parts.push({
      x: l,
      y: t,
      w: r - l + 1,
      h: b - t + 1,
      indices: queue.slice(0, end),
    });
  }
  parts.sort((a, b) => b.indices.length - a.indices.length);
  parts = parts.slice(0, 12);
  for (let part of parts) {
    let cc = surface(part.w, part.h),
      ctx = cc.getContext("2d"),
      buf = ctx.createImageData(part.w, part.h);
    for (let i of part.indices) {
      let k = ((Math.floor(i / w) - part.y) * part.w + (i % w) - part.x) * 4;
      for (let j = 0; j < 4; j++) buf.data[k + j] = d[4 * i + j];
    }
    ctx.putImageData(buf, 0, 0);
    part.image = cc;
  }
  if (!parts.length) throw Error("empty");
  a.clearRect(0, 0, w, h);
  parts.forEach((v) => a.drawImage(v.image, v.x, v.y));
  return { c, parts };
}
function cutDialog() {
  modal(
    "抠图与自动拆层",
    '<p>适合背景干净、边角无遮挡的商品图。根据四角颜色去除连通背景，可分离最多 12 个独立物体。</p><input id="cutFile" type="file" accept="image/*"><select id="split"><option>抠出整体</option><option>自动拆成独立图层</option></select>' +
      range("tolerance", "背景容差", 0, 220, 55) +
      '<div id="mask"></div><select id="backdrop"><option>叠加到当前页面</option><option>新建页面并使用纯色背景</option><option>下载透明 PNG</option></select><input id="bg" type="color" value="#f3ede4">',
    "应用结果",
  );
  let im,
    result,
    version = 0;
  const ok = $("ok"),
    status = $("msg");
  ok.disabled = true;
  $("tolerance").value = 55;
  function update() {
    result = null;
    ok.disabled = true;
    $("mask").replaceChildren();
    $("toleranceVal").textContent = $("tolerance").value;
    if (!im) return;
    try {
      result = foreground(im, +$("tolerance").value, $("split").selectedIndex);
      $("mask").append(result.c);
      status.textContent = "已提取 " + result.parts.length + " 个图层";
      ok.disabled = false;
    } catch {
      status.textContent = "未提取到主体，请降低容差或更换图片";
    }
  }
  $("cutFile").onchange = async (e) => {
    let v = ++version;
    im = null;
    update();
    try {
      let src = await raster(e.target.files[0], true);
      if (v === version && ok.isConnected) {
        im = load(src);
        update();
      }
    } catch {
      status.textContent = "无法读取图片";
    }
  };
  $("tolerance").oninput = $("split").onchange = update;
  ok.onclick = async () => {
    const { c, parts } = result,
      mode = $("backdrop").selectedIndex;
    if (mode === 2) {
      c.toBlob((b) => download(b, "cutout.png"));
      return;
    }
    ok.disabled = true;
    try {
      const h = (1080 * sizes[s.ratio][1]) / sizes[s.ratio][0],
        k = Math.min(950 / c.width, (h * 0.82) / c.height);
      let layers = await Promise.all(
        parts.map(async ({ x, y, image }) => {
          const src = image.toDataURL();
          await load(src).decode();
          return {
            kind: "image",
            src,
            size: image.width * k,
            text: "",
            color: "#ffffff",
            x: 50 + ((x + image.width / 2 - c.width / 2) * k) / 10.8,
            y: 50 + ((y + image.height / 2 - c.height / 2) * k * 100) / h,
          };
        }),
      );
      if (!ok.isConnected || !dlg.open) return;
      if (mode === 1) {
        let p = page("", "", 0);
        p.plain = $("bg").value;
        p.extra = layers;
        appendPages([p]);
      } else {
        snap();
        cur().extra.push(...layers);
        selectLayer(cur().extra.length - 1);
        dlg.close();
      }
    } catch {
      status.textContent = "无法写入图层";
    } finally {
      ok.disabled = false;
    }
  };
}
async function library() {
  const host = $("library");
  if (!db) {
    host.textContent = "浏览器数据库不可用";
    return;
  }
  const store = (mode) => db.transaction("data", mode).objectStore("data");
  function refresh() {
    const request = store("readonly").openCursor(
      IDBKeyRange.bound("asset:", "asset;"),
    );
    host.replaceChildren();
    request.onsuccess = async () => {
      const cursor = request.result;
      if (!cursor || !host.isConnected) return;
      const record = cursor.value,
        key = cursor.key;
      cursor.continue();
      const tile = document.createElement("div"),
        pick = document.createElement("button"),
        remove = document.createElement("button");
      tile.className = "row";
      pick.className = "libPick";
      remove.textContent = "删除";
      tile.append(pick, remove);
      host.prepend(tile);
      try {
        if (record.page) {
          let p = record.page;
          await preload({ pages: [p] });
          let c = surface(1, 1);
          draw(c, p, 0, s.ratio, 150);
          pick.append(c, "插入模板");
          pick.onclick = () =>
            change(() => s.pages.splice(++s.pos, 0, copy(p)));
        } else {
          let im = load(record.src);
          await im.decode();
          pick.append(im.cloneNode(), "添加图片");
          pick.onclick = () =>
            insertLayer({ kind: "image", src: record.src, size: 450 });
        }
      } catch {
        pick.textContent = "无法读取";
      }
      remove.onclick = () => {
        if (confirm("从本机素材库中删除？"))
          store("readwrite").delete(key).onsuccess = () => tile.remove();
      };
    };
  }
  function saveAsset(record) {
    return new Promise((resolve, reject) => {
      let r = store("readwrite").put(
        record,
        "asset:" + Date.now() + Math.random(),
      );
      r.onsuccess = resolve;
      r.onerror = reject;
    });
  }
  $("collect").onclick = async () => {
    try {
      await saveAsset({ page: copy(cur()) });
      refresh();
    } catch {
      toast("收藏失败，请检查可用空间");
    }
  };
  $("uploadLib").onclick = () => $("assets").click();
  $("assets").onchange = async (e) => {
    try {
      for (let f of e.target.files)
        await saveAsset({ src: await raster(f, true) });
    } catch {
      toast("部分素材保存失败");
    } finally {
      refresh();
    }
  };
  refresh();
}
function gallery() {
  const sets = [
    [
      "城市周末",
      "在街角找一家老店",
      "日落前走上天桥",
      "留一张夜色明信片",
      [4, 5, 4],
      [2, 1, 5],
      "#ee6149",
    ],
    [
      "户外指南",
      "轻装出发",
      "补给要点",
      "带走所有垃圾",
      [0, 2, 1],
      [3, 4, 0],
      "#e6bd5b",
    ],
    [
      "今日上新",
      "春日限定",
      "细节近看",
      "本周特惠",
      [3, 1, 0],
      [7, 6, 2],
      "#ea846c",
    ],
    [
      "读书笔记",
      "一句摘录",
      "我的理解",
      "试着做一件事",
      [1, 0, 2],
      [1, 4, 6],
      "#56816c",
    ],
  ];
  modal(
    "模板广场",
    '<p>选择三页套系插入工程。也可以分享本页，或导入他人分享的模板文件。</p><div class="row"><button id="share">导出本页模板</button><button id="receive">导入模板</button></div><input type="file" id="pack" accept=".json" hidden><div id="sets"></div>',
    "完成",
  );
  $("ok").onclick = () => dlg.close();
  for (let [name, ...data] of sets) {
    const pages = data.slice(0, 3).map((t, i) => ({
      ...page(t, name + "　/　0" + (i + 1), data[3][i], data[4][i]),
      accent: data[5],
      size: t.length >= 6 ? 74 : 94,
    }));
    let block = document.createElement("div");
    block.innerHTML =
      '<div class="row"><h4>' +
      name +
      '</h4><em></em><button class="on">插入 3 页</button></div><div class="row"></div>';
    for (let [i, p] of pages.entries()) {
      let c = surface(1, 1);
      draw(c, p, i, 0, 204);
      block.lastChild.append(c);
    }
    block.querySelector("button").onclick = () => appendPages(pages);
    $("sets").append(block);
  }
  $("share").onclick = () =>
    download(
      new Blob([JSON.stringify({ folioTemplate: 1, page: cur() })], {
        type: "application/json",
      }),
      "folio-template.json",
    );
  $("receive").onclick = () => $("pack").click();
  $("pack").onchange = async (e) => {
    try {
      let file = e.target.files[0],
        item = JSON.parse(await file.text());
      if (item.folioTemplate !== 1) throw Error();
      let temp = { ...s, pos: 0, pages: [item.page] };
      validate(temp);
      await preload(temp);
      if (e.target.isConnected && dlg.open) appendPages(temp.pages);
    } catch {
      if (e.target.isConnected)
        $("msg").textContent = "模板无效或图片无法读取。";
    }
  };
}

let localWorkerPaths;
async function offlineOCR() {
  if (localWorkerPaths) return localWorkerPaths;
  await vendor("local-ocr.js");
  const bytes = (name) =>
    Uint8Array.from(atob(window.localOCR[name]), (v) => v.charCodeAt(0));
  const blob = (...parts) =>
    URL.createObjectURL(new Blob(parts, { type: "text/javascript" }));
  const langs = {};
  for (let key of ["eng.traineddata.gz", "chi_sim.traineddata.gz"])
    langs[key] = URL.createObjectURL(new Blob([bytes(key)]));
  const worker = blob(
    "const files=" +
      JSON.stringify(langs) +
      ';const originalFetch=self.fetch.bind(self);self.fetch=(url,...args)=>originalFetch(files[String(url).split("/").pop()]||url,...args);\n',
    bytes("worker.min.js"),
  );
  const core = blob(bytes("tesseract-core-lstm.wasm.js")) + "#core.js";
  localWorkerPaths = (name) =>
    name === "worker.min.js"
      ? worker
      : name === "."
        ? new URL(".", document.baseURI).href
        : core;
  return localWorkerPaths;
}
