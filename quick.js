// Keep the fast template path local. Never send a brief just because the user typed.
let lastBrief = "";
function quickStart() {
  const host = $("tools");
  host.insertAdjacentHTML(
    "afterbegin",
    '<div class="composer"><h3>今天想做什么？</h3><textarea id="idea" rows="3" maxlength="240" placeholder="输入主题，例如：挑灯夜战，给备考的自己打气"></textarea><div class="examples"><button>挑灯夜战</button><button>周末徒步</button><button>京都</button></div><button class="wide" id="collabStart">ChatGPT 协同创作 ↗</button><button id="instant" class="wide red">本地套版做海报</button><small>不调用 AI · 需要生成新图请点下方 AI 生图</small><div class="row"><button id="onlinePic">AI 生图</button><button id="onlineSet">整套图文</button></div></div>',
  );
  const idea = $("idea");
  $("collabStart").onclick = () => collaborate(idea.value);
  idea.value = lastBrief;
  idea.oninput = () => (lastBrief = idea.value);
  const add = () => {
    if (!idea.value.trim()) {
      idea.focus();
      toast("请输入主题，或点一个示例");
      return;
    }
    const p = makeDraft(idea.value);
    change(() => s.pages.splice(++s.pos, 0, p));
    $("props").scrollTop = 0;
    if (innerWidth <= 850) $("stage").scrollIntoView({ block: "center" });
    toast("已新增海报，双击标题可编辑");
  };
  $("instant").onclick = add;
  idea.onkeydown = (e) => {
    if (e.key === "Enter" && !e.isComposing && !e.shiftKey) {
      e.preventDefault();
      add();
    }
  };
  host.querySelectorAll(".examples button").forEach(
    (b) =>
      (b.onclick = () => {
        idea.value = lastBrief = b.textContent;
        add();
      }),
  );
  $("onlinePic").onclick = () => createDialog("picture", idea.value);
  $("onlineSet").onclick = () => createDialog("series", idea.value);
}
function makeDraft(input, i = 0) {
  const text =
    input
      .trim()
      .replace(
        /^(随便|请|帮我|给我|做一?张|来一?张|来个|一个|生成|制作|关于|一套|一幅|一张|画个|做个|画一张|主题是|主题为|一?个)+/u,
        "",
      )
      .replace(/(的)?(海报|图文|图片|封面|插画|壁纸|设计)?[。！!]*$/u, "") ||
    input.trim();
  const [first, ...rest] = text.split(/[，,｜|\n]/);
  let title = Array.from(first).slice(0, 12).join(""),
    sub = Array.from(first).slice(12).join("") + rest.join("，");
  let config = [
    [
      /挑灯|夜读|夜战|读书|学习|考试|备考|熬夜|赶稿|加班|自习/,
      6,
      "把今晚的坚持，写进明天的答案",
      "留一盏灯",
      "先攻克最难的一题，再给自己十分钟休息",
      "合上书本",
      "记下明早的第一件事，安心睡个好觉",
    ],
    [
      /京都|古城|老街/,
      4,
      "穿过石板路，听见古城的清晨",
      "晨光里的小巷",
      "沿着屋檐的影子，慢慢走到街角",
      "日落之前",
      "在灯笼亮起时，拍下最后一张照片",
    ],
    [
      /徒步|登山|露营|山野|户外/,
      0,
      "背上轻装，到山里走走",
      "出发前",
      "查好天气、备足饮水，把路线告诉朋友",
      "平安回来",
      "天黑前下山，带走随身垃圾",
    ],
    [
      /富士|樱花|日本/,
      3,
      "等一场风，吹过山脚的樱花",
      "清晨出发",
      "赶在云雾升起之前，找好湖边的机位",
      "把春天带回家",
      "挑一张最喜欢的照片，写下今天的心情",
    ],
    [
      /湖|旅行|周末|假期|远方/,
      2,
      "暂时放下日程表，去水边吹吹风",
      "沿岸散步",
      "跟着湖面上的倒影，找一处安静角落",
      "傍晚返程",
      "太阳落下前，留一点时间看晚霞",
    ],
    [
      /夜|城市|东京/,
      5,
      "城市的灯火，照亮归途",
      "灯火初上",
      "在路口停一停，看看城市换上夜色",
      "最后一班车",
      "带着今天的故事，慢慢回家",
    ],
  ].find((v) => v[0].test(text));
  const photo = config?.[1] ?? [1, 0, 5][i];
  if (!i) sub = sub || config?.[2] || "";
  else {
    title = config?.[i * 2 + 1] || title;
    sub =
      config?.[i * 2 + 2] ||
      rest[i - 1] ||
      ["", "第一步 · 在这里写下你的想法", "下一步 · 在这里补充行动建议"][i];
  }
  let p = page(
    title,
    Array.from(sub).slice(0, 60).join(""),
    photo,
    config?.[1] === 6 ? 0 : [0, 1, 2][i],
  );
  return Object.assign(p, {
    minimal: true,
    accent: "#ffbd54",
    shade: 70,
    size: Math.min(92, Math.floor(545 / Math.max(1, Array.from(title).length))),
    y: photo === 6 && s.ratio !== 3 ? 4 : 0,
  });
}
function createDialog(mode, initial = lastBrief) {
  const isPic = mode === "picture";
  if (aiSettings.enabled(isPic ? "image" : "chat")) {
    if (isPic) {
      imageDialog();
      $("prompt").value = initial;
    } else {
      seriesDialog();
      $("brief").value = initial;
    }
    return;
  }
  modal(
    isPic ? "从一句话到海报" : "整套图文",
    '<textarea id="topicDraft" rows="3" maxlength="400" placeholder="描述你想做的内容，例如：挑灯夜战"></textarea><label>创作方式</label><select id="method"><option value="cloud">Puter 在线 AI · 免 API Key</option><option value="local">本机套版 · 无需账号</option><option value="custom">高级 · 自带 API Key</option></select><p id="explain"></p><div id="proof"></div><button class="wide" id="tryLocal">直接用本机素材做一张</button>',
    "继续",
  );
  const text = $("topicDraft"),
    method = $("method"),
    ok = $("ok"),
    status = $("msg"),
    local = $("tryLocal");
  text.value = initial;
  local.textContent = isPic ? "直接用本机素材做一张" : "直接用本机模板做三页";
  function reset() {
    if (ok.disabled) return;
    const cloud = method.value === "cloud";
    $("explain").textContent = cloud
      ? "将打开 Puter 授权页，需登录，可能消耗账号额度或产生费用。确认后将主题发送给 Puter 及其模型服务商。"
      : method.value === "local"
        ? "使用本机已有图片和预设文案，不调用 AI。"
        : "使用自己的兼容接口和密钥。";
    local.hidden = !cloud;
    ok.textContent = cloud
      ? "打开 Puter 授权页"
      : method.value === "local"
        ? "预览套版"
        : "配置接口";
    $("proof").replaceChildren();
    status.textContent = "";
    ok.onclick = run;
  }
  function preview(pages) {
    const area = $("proof");
    area.replaceChildren();
    for (let [j, p] of pages.entries()) {
      let c = surface(1, 1);
      draw(c, p, s.pages.length + j, s.ratio, 320);
      area.append(c);
    }
    status.textContent = "可继续编辑，原页面将保留。";
    ok.textContent = "添加到工程";
    ok.onclick = () => {
      appendPages(pages);
      $("props").scrollTop = 0;
      if (innerWidth <= 850) $("stage").scrollIntoView({ block: "center" });
    };
  }
  async function run() {
    let value = text.value.trim();
    if (method.value === "custom") {
      dlg.close();
      setTimeout(() => {
        if (isPic) {
          imageDialog();
          $("prompt").value = value;
        } else {
          seriesDialog();
          $("brief").value = value;
        }
      }, 0);
      return;
    }
    if (!value) {
      status.textContent = "请先输入一个主题";
      text.focus();
      return;
    }
    lastBrief = value;
    if (method.value === "local") {
      let pages = [makeDraft(value)];
      if (!isPic) pages.push(makeDraft(value, 1), makeDraft(value, 2));
      preview(pages);
      return;
    }
    ok.disabled = text.disabled = method.disabled = local.disabled = true;
    try {
      status.textContent =
        "请在新窗口登录并确认生成。若未弹出，请允许本站打开新窗口。";
      const result = await cloudJob(mode, value);
      if (!ok.isConnected || !dlg.open) return;
      if (isPic) {
        if (!(result instanceof Blob)) throw Error();
        let img = await raster(result);
        if (!ok.isConnected || !dlg.open) return;
        let p = makeDraft(value);
        p.img = img;
        p.style = 0;
        p.y = 0;
        p.sub = "";
        preview([p]);
      } else {
        let raw = String(result),
          list = JSON.parse(
            raw.slice(raw.indexOf("["), raw.lastIndexOf("]") + 1),
          );
        if (!Array.isArray(list) || !list.length || list.length > 8)
          throw Error();
        const items = list.map((v, i) => {
          if (typeof v.title !== "string" || typeof v.sub !== "string")
            throw Error();
          let p = makeDraft(value, i % 3);
          p.title = v.title.slice(0, 16);
          p.sub = v.sub.slice(0, 60);
          p.size = Math.min(90, Math.floor(510 / Math.max(1, p.title.length)));
          return p;
        });
        preview(items);
      }
    } catch (e) {
      status.textContent =
        e.message === "offline"
          ? "在线 AI 请从 GitHub Pages 网站打开。本地文件可直接套版。"
          : "没有收到结果。请检查弹窗、登录状态和额度，重试前先核对用量。也可以直接使用本机套版。";
    } finally {
      ok.disabled = text.disabled = method.disabled = local.disabled = false;
    }
  }
  method.onchange = text.oninput = reset;
  local.onclick = () => {
    method.value = "local";
    reset();
    run();
  };
  reset();
}
function cloudJob(mode, brief) {
  return new Promise((resolve, reject) => {
    if (offline) {
      reject(Error("offline"));
      return;
    }
    const token = crypto.randomUUID(),
      channel = new BroadcastChannel("folio-" + token);
    let sent = false,
      timer;
    function finish(value) {
      clearTimeout(timer);
      channel.close();
      dlg.removeEventListener("close", cancel);
      if (value) resolve(value);
      else reject(Error());
    }
    function cancel() {
      finish(null);
    }
    dlg.addEventListener("close", cancel);
    channel.onmessage = (e) => {
      if (e.data === "ready" && !sent) {
        sent = true;
        clearTimeout(timer);
        timer = setTimeout(cancel, 300000);
        channel.postMessage({ mode, brief });
      } else if (sent && e.data?.done) finish(e.data.result);
    };
    timer = setTimeout(cancel, 18000);
    window.open("provider.html#" + token, "_blank", "noopener,noreferrer");
  });
}
