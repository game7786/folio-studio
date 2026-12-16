// API credentials deliberately live outside project state, undo snapshots and storage.
const aiSettings = (() => {
  const providers = {
    openai: ["https://api.openai.com/v1", "gpt-4o-mini", "gpt-image-1"],
    deepseek: ["https://api.deepseek.com", "deepseek-v4-flash", ""],
    custom: ["", "", ""],
  };
  const connections = new Map();
  const path = { chat: "/chat/completions", image: "/images/generations" };
  const button = document.getElementById("aiSettings");
  const enabled = (type) => connections.has(type);
  function update() {
    button.textContent = connections.size ? "AI 设置 ✓" : "AI 设置";
  }
  function show() {
    modal(
      "AI 设置",
      '<p id="activeAI"></p><label>服务商</label><select id="provider"><option value="openai">OpenAI · GPT</option><option value="deepseek">DeepSeek · 文案</option><option value="custom">其他 OpenAI 兼容服务</option></select><label>接口基础地址 Base URL</label><input id="baseAI" placeholder="https://example.com/v1" autocomplete="off"><label>API Key</label><input id="tokenAI" type="password" placeholder="粘贴临时限额密钥" autocomplete="off"><label>文案模型</label><input id="modelChat" placeholder="留空则不更改文案设置"><label>生图模型</label><input id="modelImage" placeholder="留空则不更改生图设置"><p>刷新后清除。仅向你信任的 HTTPS 服务发送密钥。接口需支持跨域，生成可能收费。测试只查询模型列表，不生成内容。</p><div class="row"><button id="probe">测试连接</button><button id="clearAI">清除全部配置</button></div>',
      "本次使用",
    );
    const provider = $("provider"),
      base = $("baseAI"),
      token = $("tokenAI"),
      chat = $("modelChat"),
      image = $("modelImage"),
      msg = $("msg"),
      probe = $("probe");
    function reset() {
      [base.value, chat.value, image.value] = providers[provider.value];
      base.readOnly = provider.value !== "custom";
      image.disabled = provider.value === "deepseek";
      token.value = "";
      msg.textContent = "";
    }
    function summary() {
      $("activeAI").textContent =
        [...connections]
          .map(
            ([k, c]) =>
              (k === "chat" ? "文案" : "生图") +
              " · " +
              c.model +
              " · " +
              new URL(c.url).host,
          )
          .join(" ｜ ") || "尚未配置。ChatGPT 订阅和 API 分开计费。";
      $("clearAI").disabled = !connections.size;
    }
    reset();
    summary();
    provider.onchange = reset;
    base.oninput = () => {
      token.value = "";
      msg.textContent = "地址已改变，请重新输入对应密钥。";
    };
    dlg.addEventListener(
      "close",
      () => {
        token.value = "";
      },
      { once: true },
    );
    function read() {
      let url;
      try {
        url = new URL(base.value.trim());
      } catch {
        throw Error("请填写完整的 HTTPS 基础地址");
      }
      if (
        url.protocol !== "https:" ||
        url.username ||
        url.password ||
        url.search ||
        url.hash
      )
        throw Error("地址必须为 HTTPS，不能包含账号或查询参数");
      const prefix = url.href
        .replace(/\/+$/, "")
        .replace(/\/(chat\/completions|images\/generations|models)$/, "");
      if (!token.value.trim() || /\s/.test(token.value.trim()))
        throw Error("请填写有效的 API Key");
      if (!chat.value.trim() && !image.value.trim())
        throw Error("请至少填写一个模型名");
      return {
        prefix,
        key: token.value.trim(),
        chat: chat.value.trim(),
        image: image.value.trim(),
      };
    }
    $("clearAI").onclick = () => {
      connections.clear();
      reset();
      summary();
      update();
      msg.textContent = "已清除本页的接口设置和密钥";
    };
    probe.onclick = async () => {
      let cfg;
      try {
        cfg = read();
      } catch (e) {
        msg.textContent = e.message;
        return;
      }
      probe.disabled = true;
      msg.textContent = "正在查询模型列表…";
      try {
        let r = await fetch(cfg.prefix + "/models", {
          credentials: "omit",
          referrerPolicy: "no-referrer",
          redirect: "error",
          headers: { Authorization: "Bearer " + cfg.key },
          signal: AbortSignal.timeout(15000),
        });
        if (!r.ok) {
          msg.textContent =
            {
              401: "密钥无效或已过期",
              403: "没有访问权限，请检查账号权限",
              404: "接口未提供模型列表，请检查地址",
              429: "请求过多或额度不足",
            }[r.status] || "服务返回 HTTP " + r.status;
          return;
        }
        let { data } = await r.json();
        if (!Array.isArray(data)) throw Error();
        let missing = [cfg.chat, cfg.image].filter(
          (m) => m && !data.some((d) => d.id === m),
        );
        msg.textContent = missing.length
          ? "已连接，列表中未找到 " + missing.join("、") + "。请核对模型名。"
          : "已连接，已找到所选模型。实际生成权限以服务商为准。";
      } catch {
        msg.textContent = "无法读取模型列表，请检查网络、跨域支持或接口地址。";
      } finally {
        probe.disabled = false;
      }
    };
    $("ok").onclick = () => {
      try {
        let cfg = read();
        for (let k of ["chat", "image"])
          if (cfg[k])
            connections.set(k, {
              url: cfg.prefix + path[k],
              model: cfg[k],
              key: cfg.key,
            });
        token.value = "";
        update();
        dlg.close();
        toast("已配置。点击「整套图文」或「AI 生图」使用。");
      } catch (e) {
        msg.textContent = e.message;
      }
    };
  }
  // Never reuse a credential after an endpoint edit.
  function bindForm(type, urlId, modelId, keyId) {
    const address = $(urlId),
      field = $(keyId),
      model = $(modelId);
    const config = connections.get(type);
    if (config) {
      address.value = config.url;
      model.value = config.model;
      address.readOnly = true;
      field.hidden = true;
      if (field.previousElementSibling?.tagName === "LABEL")
        field.previousElementSibling.hidden = true;
      const note = document.createElement("small");
      note.textContent =
        "使用当前标签页已配置的密钥。更换服务请打开「AI 设置」。";
      field.after(note);
    }
    return () =>
      config
        ? connections.get(type) === config && address.value === config.url
          ? config.key
          : ""
        : field.value.trim();
  }
  button.onclick = show;
  addEventListener("pagehide", () => {
    connections.clear();
    update();
  });
  return { enabled, bindForm };
})();
