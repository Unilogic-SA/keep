(() => {
  // tools/check.ts
  var opts = (() => {
    try {
      return JSON.parse(window.name);
    } catch {
      return {};
    }
  })();
  var set = opts.set ?? "demo";
  var mem = new Map(Object.entries(opts.ls ?? {}).map(([k, v]) => [`keep.${k}`, JSON.stringify(v)]));
  if (opts.dark)
    mem.set("keep.theme", "dark");
  document.documentElement.classList.toggle("dark", Boolean(opts.dark));
  Storage.prototype.getItem = function(k) {
    return mem.get(k) ?? null;
  };
  Storage.prototype.setItem = function(k, v) {
    mem.set(k, String(v));
  };
  Storage.prototype.removeItem = function(k) {
    mem.delete(k);
  };
  if (opts.first)
    mem.set("keep.first-visit", "1");
  if (opts.safe) {
    document.documentElement.style.setProperty("--sa-bottom", "34px");
    if (innerWidth > innerHeight)
      for (const s of ["left", "right"])
        document.documentElement.style.setProperty("--sa-" + s, "59px");
  }
  var startedAt = performance.now();
  Date.now = () => 179838e7 + performance.now() - startedAt;
  var realMedia = window.matchMedia.bind(window);
  window.matchMedia = (q) => realMedia(q.replace("(pointer: coarse)", "(max-width: 1023px)"));
  if (opts.kb) {
    const vv = new EventTarget();
    Object.assign(vv, { height: innerHeight, width: innerWidth, offsetTop: 0, offsetLeft: 0, pageTop: 0, pageLeft: 0, scale: 1 });
    Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
    const field = (el) => Boolean(el && /^(INPUT|TEXTAREA)$/.test(el.tagName) && !/checkbox|radio|color|file/.test(el.type));
    let was = false;
    setInterval(() => {
      const up = field(document.activeElement) || was && document.activeElement === document.body;
      if (up === was)
        return;
      was = up;
      vv.height = innerHeight - (up ? opts.kb : 0);
      vv.dispatchEvent(new Event("resize"));
      parent.postMessage({ kb: up, name: window.name }, "*");
    }, 60);
  }
  if (opts.cam) {
    Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: async () => {
      const c = document.createElement("canvas");
      c.width = 1280;
      c.height = 720;
      const x = c.getContext("2d");
      const draw = () => {
        const g = x.createLinearGradient(0, 0, 1280, 720);
        g.addColorStop(0, "#6b5b4b");
        g.addColorStop(1, "#2b2b33");
        x.fillStyle = g;
        x.fillRect(0, 0, 1280, 720);
        x.fillStyle = "#ddd";
        x.fillRect(540, 260, 200, 200);
        requestAnimationFrame(draw);
      };
      draw();
      return c.captureStream(10);
    } } });
  }
  if (innerWidth < 1024) {
    const st = document.createElement("style");
    st.textContent = "*{scrollbar-width:none!important}";
    document.head.append(st);
  }
  var real = window.fetch.bind(window);
  var data;
  var file = (n) => real(`/check/${n}.json`).then((r) => r.json());
  var load = () => data ??= set === "out" ? file("demo") : file(set);
  var reply = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
  window.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), location.origin);
    if (!url.pathname.startsWith("/api/"))
      return real(input, init);
    if (opts.slow)
      await new Promise((r) => setTimeout(r, opts.slow));
    if (opts.off)
      throw new TypeError("offline");
    const path = url.pathname.slice(4), all = await load();
    if ((init?.method ?? "GET") === "GET") {
      if (path === "/me" && set === "out")
        return reply({ error: "Sign in" }, 401);
      if (path in all)
        return reply(all[path]);
      const demo = await file("demo");
      return path in demo && /^\/(public|auth)/.test(path) ? reply(demo[path]) : reply({ error: "That doesn't exist, or it was deleted." }, 404);
    }
    if (path.startsWith("/equipment/conflicts"))
      return reply([]);
    if (/^\/public\/tag\/.*\/requests/.test(path))
      return reply({ number: 7, trackToken: "TRACK" }, 201);
    if (path === "/auth/forgot")
      return reply({ emailEnabled: false });
    if (/\/(invite|reset-link)$/.test(path))
      return reply({ url: `${location.origin}/invite/3f9c1d7a5b2e4860a1c3d5e7f9b1d3f5`, emailed: false });
    if (path === "/auth/login")
      return reply({ error: "That email and password don't match. Check them and try again." }, 401);
    if (path === "/equipment")
      return reply({ ids: [(await load())["/equipment"][0]?.id ?? "x"] });
    return reply({ ok: true, id: "x", number: 9 });
  };
  window.__me = /^\/(login|signup|forgot|reset|r)(\/|$)/i.test(location.pathname) ? void 0 : window.fetch("/api/me");
  var swap = () => {
    for (const i of document.querySelectorAll('img[src^="/api/"]'))
      i.src = `/check/photo${i.getAttribute("src").match(/photo(\d)/)?.[1] ?? "1"}.svg`;
  };
  new MutationObserver(swap).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["src"] });
})();
