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
      if (
        /^(key_|proj_|org-)/.test(token.value.trim()) ||
        /…|\.{3}|\*{3}/.test(token.value)
      )
        throw Error(
          "请输入创建时保存的完整 Secret key。Tracking ID 和带省略号的掩码不能用于调用。",
        );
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
        await checkService(r);
        let { data } = await r.json();
        if (!Array.isArray(data)) throw Error();
        let missing = [cfg.chat, cfg.image].filter(
          (m) => m && !data.some((d) => d.id === m),
        );
        msg.textContent = missing.length
          ? "已连接，列表中未找到 " + missing.join("、") + "。请核对模型名。"
          : "已连接，模型列表可访问。请点「本次使用」启用。尚未验证余额或生成权限。";
      } catch (e) {
        msg.textContent = serviceMessage(
          e,
          "无法读取模型列表，请检查网络、跨域支持或接口地址。",
        );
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

// Only display known diagnostic categories. Provider messages may echo credentials.
class ServiceError extends Error {}
async function checkService(res) {
  if (res.ok) return;
  const e = await res
    .json()
    .then((v) => v?.error || {})
    .catch(() => ({}));
  const code = [e.code, e.type, e.message].join(" ").toLowerCase();
  const s = res.status;
  let reason;
  if (
    /insufficient_quota|billing_hard_limit|billing_not_active|exceeded your current quota|credit balance|out of credits/.test(
      code,
    )
  )
    reason =
      "API 额度不足或账单受限。请检查当前 API 项目的 Billing 余额及 Limits，ChatGPT 订阅不包含 API 额度。";
  else if (s === 401)
    reason =
      "身份验证失败。请使用创建时保存的完整 Secret key，并检查是否已过期。";
  else if (/organization.*verif|verify your organization/.test(code))
    reason = "该模型需要组织验证，请在服务商的组织设置中核实。";
  else if (/model_not_found/.test(code))
    reason = "模型不存在或项目无权访问。请核对模型名及访问权限。";
  else if (/content_policy|moderation_blocked/.test(code))
    reason = "服务商未接受本次生成内容，请调整提示词。";
  else if (s === 429)
    reason = /rate_limit/.test(code)
      ? "请求触发速率限制，请稍后重试。"
      : "请求受限，请检查 API 额度及请求频率。";
  else if (s === 403)
    reason = "服务拒绝访问，请检查项目权限、模型权限及服务可用地区。";
  else if (s === 404) reason = "未找到接口或模型，请核对基础地址和模型名。";
  else if (s >= 500) reason = "服务商暂时不可用，请稍后重试。";
  else reason = "服务商未接受请求，请核对模型支持的参数和接口类型。";
  throw new ServiceError("HTTP " + s + " · " + reason);
}
function serviceMessage(err, fallback) {
  if (err instanceof ServiceError) return err.message;
  if (err.name === "TimeoutError")
    return "请求超时。请先核对服务商的用量记录，再决定是否重试。";
  if (
    err instanceof TypeError &&
    /fetch|network|load failed/i.test(err.message)
  )
    return "浏览器未收到服务响应，请检查网络、接口地址和跨域支持。";
  return fallback;
}
