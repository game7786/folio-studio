const modules = new Map();
function vendor(url) {
  if (!modules.has(url))
    modules.set(
      url,
      new Promise((resolve, reject) => {
        let script = document.createElement("script");
        script.src = url;
        script.onload = resolve;
        script.onerror = () => {
          modules.delete(url);
          reject(Error("加载失败"));
        };
        document.head.append(script);
      }),
    );
  return modules.get(url);
}
function surface(w, h) {
  let c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}
async function exportDesign(format) {
  const [width, height] = sizes[s.ratio],
    p = cur(),
    filename = s.name + "-" + (s.pos + 1);
  let base = surface(width, height);
  if (format === 3) {
    await vendor("pdf-lib.min.js");
    const doc = await PDFLib.PDFDocument.create();
    for (let i = 0; i < s.pages.length; i++) {
      $("msg").textContent = "正在编排 " + (i + 1) + " / " + s.pages.length;
      draw(base, s.pages[i], i);
      const blob = await new Promise((r) => base.toBlob(r, "image/jpeg", 0.96));
      const photo = await doc.embedJpg(await blob.arrayBuffer());
      doc
        .addPage([width * 0.75, height * 0.75])
        .drawImage(photo, { width: width * 0.75, height: height * 0.75 });
    }
    download(
      new Blob([await doc.save()], { type: "application/pdf" }),
      s.name + ".pdf",
    );
    return;
  }
  draw(base, { ...p, extra: [] }, s.pos);
  if (format === 4) {
    return svgFile(p, base, filename);
  }
  await vendor("ag-psd.min.js");
  const composite = surface(width, height);
  draw(composite, p, s.pos);
  const children = [{ name: "模板与底图", canvas: base }];
  for (let [id, q] of p.extra.entries()) {
    const canvas = surface(width, height),
      ctx = canvas.getContext("2d");
    ctx.scale(width / 1080, width / 1080);
    drawLayer(
      ctx,
      p,
      { ...q, hidden: false, alpha: 100 },
      id,
      (1080 * height) / width,
      [],
      [],
    );
    children.push({
      name: layerName(q) + " " + (id + 1),
      canvas,
      hidden: !!q.hidden,
      opacity: (q.alpha ?? 100) / 100,
    });
  }
  const data = agPsd.writePsd(
    { width, height, children, canvas: composite },
    { trimImageData: true },
  );
  download(
    new Blob([data], { type: "image/vnd.adobe.photoshop" }),
    filename + ".psd",
  );
}
function svgFile(p, base, name) {
  const ns = "http://www.w3.org/2000/svg",
    h = (1080 * base.height) / base.width;
  function node(parent, tag, attrs) {
    let el = document.createElementNS(ns, tag);
    for (let [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    parent?.append(el);
    return el;
  }
  let root = node(null, "svg", {
    width: base.width,
    height: base.height,
    viewBox: "0 0 1080 " + h,
  });
  node(root, "image", { width: 1080, height: h, href: base.toDataURL() });
  for (let q of p.extra) {
    const group = node(root, "g", {
      transform:
        "translate(" +
        q.x * 10.8 +
        " " +
        (q.y * h) / 100 +
        ") rotate(" +
        (q.rotation || 0) +
        ")",
      opacity: (q.alpha ?? 100) / 100,
      display: q.hidden ? "none" : "inline",
      fill: /^#[a-f0-9]{3,8}$/i.test(q.color) ? q.color : "#000",
    });
    const w = q.size,
      H = (w * (q.aspect ?? 100)) / 100;
    if (q.kind === "rect")
      node(group, "rect", { width: w, height: H, x: -w / 2, y: -H / 2 });
    else if (q.kind === "circle")
      node(group, "ellipse", { rx: w / 2, ry: H / 2 });
    else if (q.kind === "image") {
      let im = load(q.src),
        hh = (w * im.height) / im.width;
      node(group, "image", {
        width: w,
        height: hh,
        x: -w / 2,
        y: -hh / 2,
        href: q.src,
      });
    } else {
      let rows = q.text.split("\n"),
        ctx = surface(1, 1).getContext("2d");
      ctx.font = (q.weight ?? 700) + " " + w + "px " + (q.font || p.font);
      ctx.letterSpacing = (q.spacing || 0) + "px";
      const widths = rows.map((v) => ctx.measureText(v).width),
        max = Math.min(1020, Math.max(...widths));
      rows.forEach((v, i) => {
        let el = node(group, "text", {
          "font-family": q.font || p.font,
          "font-size": w,
          "font-weight": q.weight ?? 700,
          "letter-spacing": q.spacing || 0,
          "text-anchor":
            q.align === "left"
              ? "start"
              : q.align === "right"
                ? "end"
                : "middle",
          "dominant-baseline": "central",
          x: q.align === "left" ? -max / 2 : q.align === "right" ? max / 2 : 0,
          y: ((i - (rows.length - 1) / 2) * w * (q.leading ?? 116)) / 100,
        });
        if (widths[i] > 1020) {
          el.setAttribute("textLength", 1020);
          el.setAttribute("lengthAdjust", "spacingAndGlyphs");
        }
        el.textContent = v;
      });
    }
  }
  download(
    new Blob([new XMLSerializer().serializeToString(root)], {
      type: "image/svg+xml",
    }),
    name + ".svg",
  );
}
