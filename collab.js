// The handoff is manual. Only the prompt is copied, never the project or credentials.
function collaborate(initial = "", file) {
  const [w, h] = sizes[s.ratio];
  modal(
    "ChatGPT 协同创作",
    `
 <div id="collab">
 <p>使用你的 ChatGPT 账号和可用额度，无需 API Key。</p>
 <details id="briefPanel" open><summary>1　准备提示词</summary>
 <textarea id="wish" rows="2" maxlength="800" aria-label="画面需求" placeholder="例如：雨中漫步的女孩，东京街头，透明雨伞"></textarea>
 <div class="row"><select id="artStyle" aria-label="画面风格"><option>遵循原描述</option><option>电影感摄影，细腻光影</option><option>手绘插画，温暖纸张质感</option><option>极简商业摄影，干净背景</option><option>水彩画，柔和晕染</option></select><button id="useTitle">用当前标题</button></div>
 <label for="handoff">可编辑提示词 · ${w} × ${h}</label>
 <textarea id="handoff" rows="4"></textarea>
 <button id="sendPrompt" class="wide">复制提示词并打开 ChatGPT ↗</button>
 <small id="copyStatus" role="status">在新标签页粘贴并发送。生成后，复制图片或下载原图。</small>
 <div class="row"><button id="copyOnly">仅复制提示词</button><a href="https://chatgpt.com/" target="_blank" rel="noopener noreferrer">打开 ChatGPT ↗</a></div>
 </details>
 <h4>2　带回图片</h4>
 <button class="wide" id="dropImage">粘贴图片 Ctrl / ⌘ + V　或点击选图</button>
 <input id="incoming" hidden type="file" accept="image/png,image/jpeg,image/webp,image/avif">
 <div id="returned" hidden><canvas id="collabPreview"></canvas>
 <div><select id="placement" aria-label="应用方式"><option value="new">自动排版 · 新增一页</option><option value="replace">仅替换当前背景</option><option value="layer">插入独立图片图层</option></select>
 <div id="captions"><label>主标题</label><input id="returnTitle" maxlength="28" placeholder="可留空"><label>副标题</label><textarea id="returnSub" rows="2" maxlength="70"></textarea>
 <label>版式</label><select id="returnStyle"><option value="auto">自动匹配留白</option><option value="0">下方标题</option><option value="1">上方标题</option><option value="5">居中标题</option></select></div></div></div></div>`,
    "确认添加",
  );
  const ok = $("ok"),
    note = $("msg"),
    prompt = $("handoff"),
    wish = $("wish"),
    hint = $("copyStatus"),
    pick = $("incoming"),
    drop = $("dropImage"),
    panel = $("briefPanel"),
    placement = $("placement"),
    out = $("returned");
  const [title, sub, style] = [
    $("returnTitle"),
    $("returnSub"),
    $("returnStyle"),
  ];
  let source,
    analysis,
    draft,
    revision = 0;
  const active = () => dlg.open && ok.isConnected;
  ok.disabled = true;
  function compose() {
    const idea = wish.value.trim();
    prompt.value = idea
      ? [
          "请直接生成一张用于海报的图片。",
          "画面需求：" + idea,
          "画幅：" +
            ["竖版 3:4", "正方形 1:1", "竖版 9:16", "横版 16:9"][s.ratio] +
            "，目标尺寸 " +
            w +
            " × " +
            h +
            " 像素。",
          $("artStyle").selectedIndex
            ? "风格：" + $("artStyle").value + "。"
            : "",
          "主体清晰，避开画面边缘，下方约三分之一保留简洁、低对比度的背景，方便我稍后添加标题。请勿在图片上添加任何文字、标志或水印。",
        ]
          .filter(Boolean)
          .join("\n")
      : "";
    $("sendPrompt").disabled = $("copyOnly").disabled = !idea;
  }
  prompt.oninput = () => {
    $("sendPrompt").disabled = $("copyOnly").disabled = !prompt.value.trim();
  };
  wish.value = initial;
  wish.oninput = $("artStyle").onchange = compose;
  $("useTitle").onclick = () => {
    wish.value = [cur().title, cur().sub].filter(Boolean).join("，");
    compose();
  };
  compose();
  async function copyPrompt(open) {
    if (!prompt.value.trim()) {
      wish.focus();
      return;
    }
    prompt.focus();
    prompt.select();
    let copied = false;
    try {
      copied = document.execCommand("copy");
    } catch {}
    if (!copied) {
      try {
        await navigator.clipboard.writeText(prompt.value);
        copied = true;
      } catch {}
    }
    if (!active()) return;
    if (!copied) {
      hint.textContent =
        "浏览器限制自动复制。请手动复制选中的文字，再点下方链接。";
      return;
    }
    hint.textContent =
      "已复制。请在 ChatGPT 粘贴并发送，生成后把图片粘贴回这里。若新窗口未打开，请点下方链接。";
    drop.focus({ preventScroll: true });
    if (open)
      window.open("https://chatgpt.com/", "_blank", "noopener,noreferrer");
  }
  $("copyOnly").onclick = () => copyPrompt(false);
  $("sendPrompt").onclick = () => copyPrompt(true);
  function preview() {
    if (!source) return;
    const mode = placement.value,
      src = source;
    $("captions").hidden = mode !== "new";
    if (mode === "new") {
      const t = title.value.trim(),
        v = sub.value.trim();
      const layout = style.value === "auto" ? analysis.style : +style.value;
      draft = {
        ...page(t, v, src, layout),
        align: analysis.align,
        minimal: true,
        accent: analysis.palette[1] || s.accent,
        size: Math.min(
          96,
          Math.max(30, Math.floor(530 / Math.max(1, Array.from(t).length))),
        ),
        shade: 65,
      };
    } else {
      draft = copy(cur());
      if (mode === "replace")
        Object.assign(draft, {
          img: src,
          plain: null,
          px: 0,
          py: 0,
          scale: 100,
        });
      else {
        const im = load(src);
        draft.extra.push({
          kind: "image",
          src,
          x: 50,
          y: 50,
          size: Math.min(
            780,
            Math.max(24, Math.round((((860 * h) / w) * im.width) / im.height)),
          ),
          text: "",
          color: "#ffffff",
        });
      }
    }
    const warnings = draw(
      $("collabPreview"),
      draft,
      s.pos + (mode === "new" ? 1 : 0),
      s.ratio,
      360,
    );
    note.textContent = warnings.join(" · ") || "确认后可继续编辑，也可以撤销。";
    ok.textContent = {
      new: "添加为新页面",
      replace: "确认替换当前背景",
      layer: "添加为图片图层",
    }[mode];
    ok.disabled = false;
  }
  async function receive(blob) {
    if (!blob) return;
    const seq = ++revision;
    ok.disabled = true;
    source = null;
    out.hidden = true;
    note.textContent = "正在处理图片…";
    try {
      if (!/^image\/(png|jpeg|webp|avif)$/i.test(blob.type)) throw Error();
      const src = await raster(blob, true);
      if (!active() || seq !== revision) return;
      source = src;
      analysis = analyse(load(src));
      if (!title.value && !sub.value)
        title.value = wish.value
          .trim()
          .split(/[，,。\n]/)[0]
          .slice(0, 18);
      panel.open = false;
      out.hidden = false;
      drop.textContent = "重新选图或粘贴另一张图片";
      preview();
      dlg.scrollTop = 0;
    } catch {
      if (active() && seq === revision)
        note.textContent =
          "无法读取图片，请下载原图后选择 PNG、JPEG、WebP 或 AVIF 文件。";
    }
  }
  drop.onclick = () => pick.click();
  pick.onchange = () => {
    const f = pick.files[0];
    pick.value = "";
    receive(f);
  };
  drop.ondragover = (e) => e.preventDefault();
  drop.ondrop = (e) => {
    e.preventDefault();
    receive(e.dataTransfer.files[0]);
  };
  title.oninput = sub.oninput = style.onchange = placement.onchange = preview;
  dlg.addEventListener(
    "close",
    () => {
      revision++;
      if (ok.isConnected) dlg.replaceChildren();
    },
    { once: true },
  );
  ok.onclick = () => {
    if (!source || !draft || ok.disabled) return;
    ok.disabled = true;
    const mode = placement.value;
    if (mode === "layer") insertLayer(draft.extra.at(-1));
    else
      change(() => {
        if (mode === "new") s.pages.splice(++s.pos, 0, draft);
        else s.pages[s.pos] = draft;
      });
    dlg.close();
    $("props").scrollTop = 0;
    if (innerWidth <= 850) $("stage").scrollIntoView({ block: "center" });
    toast("图片已应用，可用撤销恢复");
  };
  pick.receiveImage = receive;
  if (file) receive(file);
}
document.addEventListener("paste", (e) => {
  if (!ready || e.defaultPrevented) return;
  const file = Array.from(e.clipboardData?.files || []).find((f) =>
    f.type.startsWith("image/"),
  );
  if (!file) return;
  if (dlg.open) {
    if (!$("collab")) return;
    e.preventDefault();
    $("incoming").receiveImage(file);
  } else {
    if (e.target.matches("input,textarea,[contenteditable]")) return;
    e.preventDefault();
    collaborate($("idea")?.value || "", file);
  }
});
