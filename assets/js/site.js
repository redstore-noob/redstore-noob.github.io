(function () {
  "use strict";

  var doc = document;
  var mq = function (q) { return !!(window.matchMedia && window.matchMedia(q).matches); };
  var reduce = mq("(prefers-reduced-motion: reduce)");
  var noHover = mq("(hover: none)");

  /* ---------- nav: scrolled state + mobile drawer ---------- */
  var nav = doc.querySelector(".nav");
  var toggle = doc.querySelector(".nav__toggle");

  if (nav && toggle) {
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    nav.querySelectorAll(".nav__drawer a").forEach(function (a) {
      a.addEventListener("click", function () {
        nav.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
      });
    });
  }

  /* ---------- 阅读进度条 ---------- */
  var progress = null;
  if (nav) {
    progress = doc.createElement("div");
    progress.className = "progress";
    progress.setAttribute("aria-hidden", "true");
    progress.appendChild(doc.createElement("i"));
    nav.appendChild(progress);
  }

  /* ---------- 回到顶部（吉祥物按钮） ---------- */
  var toTop = doc.createElement("button");
  toTop.type = "button";
  toTop.className = "totop";
  toTop.setAttribute("aria-label", "回到顶部");
  toTop.title = "回到顶部";
  var toTopImg = doc.createElement("img");
  toTopImg.src = "assets/img/mascot.webp";
  toTopImg.alt = "";
  toTopImg.width = 38;
  toTopImg.height = 38;
  toTop.appendChild(toTopImg);
  doc.body.appendChild(toTop);

  toTop.addEventListener("click", function () {
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    var r = toTop.getBoundingClientRect();
    burst(r.left + r.width / 2, r.top + r.height / 2, 14);
  });

  /* ---------- 滚动驱动：导航状态 / 进度条 / 首屏视差 / 回到顶部 ---------- */
  var hero = doc.querySelector(".hero, .pagehead");
  var ticking = false;

  var applyScroll = function () {
    ticking = false;
    var y = window.scrollY || window.pageYOffset || 0;

    if (nav) nav.classList.toggle("is-scrolled", y > 8);

    if (progress) {
      var max = doc.documentElement.scrollHeight - window.innerHeight;
      var p = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
      progress.style.setProperty("--p", p.toFixed(4));
    }

    if (hero && !reduce) hero.style.setProperty("--sy", Math.min(y, 900) + "px");

    toTop.classList.toggle("is-on", y > 520);
  };

  var onScroll = function () {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(applyScroll);
    }
  };

  applyScroll();
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);

  /* ---------- 页脚：错峰入场 + 像素地形 + 跳动爱心 ---------- */
  var footer = doc.querySelector(".footer");
  if (footer) {
    Array.prototype.slice.call(footer.querySelectorAll(".footer__grid > div")).forEach(function (el) {
      el.classList.add("reveal");
    });
    var footBottom = footer.querySelector(".footer__bottom");
    if (footBottom) {
      footBottom.classList.add("reveal");
      footBottom.style.setProperty("--d", "420ms");
    }

    if (!reduce) {
      var terrain = doc.createElement("div");
      terrain.className = "terrain";
      terrain.setAttribute("aria-hidden", "true");
      var heights = [0, 0, 1, 1, 2, 2, 2, 1, 1, 0, 0, 1, 2, 2, 1, 0, 0, 0, 1, 1, 2, 1, 1, 0, 0, 1, 2, 2];
      var accents = ["var(--blue-soft)", "var(--apricot-soft)", "var(--mint-soft)"];
      var count = Math.ceil((doc.documentElement.clientWidth || 1440) / 18) + 2;
      for (var i = 0; i < count; i++) {
        var b = doc.createElement("i");
        b.style.setProperty("--h", String(heights[i % heights.length]));
        b.style.setProperty("--d", (-Math.random() * 3.4).toFixed(2) + "s");
        if (i % 7 === 3) {
          b.className = "is-accent";
          b.style.setProperty("--accent", accents[Math.floor(i / 7) % accents.length]);
        }
        terrain.appendChild(b);
      }
      footer.insertBefore(terrain, footer.firstChild);
      footer.classList.add("has-terrain");
    }

    var heartHost = footer.querySelector(".footer__bottom span");
    if (heartHost && !heartHost.querySelector(".pixel-heart")) {
      var heart = doc.createElement("i");
      heart.className = "pixel-heart";
      heart.setAttribute("aria-hidden", "true");
      heartHost.appendChild(heart);
    }
  }

  /* ---------- reveal on scroll（同级元素自动错峰） ---------- */
  var STAGGER = ".bento, .arch, .dl-grid, .types, .grid-2, .log, .faq, .teaser, .footer__grid";
  doc.querySelectorAll(STAGGER).forEach(function (group) {
    Array.prototype.slice.call(group.querySelectorAll(":scope > .reveal")).forEach(function (el, i) {
      el.style.setProperty("--d", Math.min(i * 80, 480) + "ms");
    });
  });

  var reveals = Array.prototype.slice.call(doc.querySelectorAll(".reveal"));
  var settle = function (el) {
    var d = parseInt(el.style.getPropertyValue("--d") || "0", 10) || 0;
    window.setTimeout(function () { el.classList.add("is-done"); }, 900 + d);
  };

  if ("IntersectionObserver" in window && reveals.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-in");
          settle(entry.target);
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    reveals.forEach(function (el) { io.observe(el); });

    // 页脚贴着页面底部，上面的负边距会让它永远达不到阈值，单独兜底
    var footReveals = Array.prototype.slice.call(doc.querySelectorAll(".footer .reveal"));
    if (footReveals.length) {
      var fio = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-in");
            settle(entry.target);
            fio.unobserve(entry.target);
          }
        });
      }, { threshold: 0.01 });
      footReveals.forEach(function (el) { fio.observe(el); });
    }
  } else {
    reveals.forEach(function (el) {
      el.classList.add("is-in");
      el.classList.add("is-done");
    });
  }

  /* ---------- 数字滚动计数 ---------- */
  var statGrid = doc.querySelector(".stats__grid");
  if (statGrid) {
    // 先把目标值存进 data-count，再把显示清零（否则会从 0 数到 0）
    var items = Array.prototype.slice.call(statGrid.querySelectorAll("strong"))
      .map(function (n) {
        var target = parseInt(n.getAttribute("data-count") || n.textContent, 10);
        if (!isNaN(target)) n.setAttribute("data-count", String(target));
        return { el: n, target: target };
      })
      .filter(function (it) { return !isNaN(it.target); });

    var runCount = function () {
      items.forEach(function (it, idx) {
        if (reduce) {
          it.el.textContent = String(it.target);
          return;
        }
        var dur = 900 + idx * 130;
        var t0 = new Date().getTime();
        var step = function () {
          var t = Math.min(1, (new Date().getTime() - t0) / dur);
          it.el.textContent = String(Math.round(it.target * (1 - Math.pow(1 - t, 3))));
          if (t < 1) {
            window.setTimeout(step, 16);
          } else {
            it.el.textContent = String(it.target);
            it.el.classList.add("is-counted");
          }
        };
        step();
      });
    };

    if (!reduce) items.forEach(function (it) { it.el.textContent = "0"; });

    if ("IntersectionObserver" in window) {
      var sio = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            runCount();
            sio.disconnect();
          }
        });
      }, { threshold: 0.35 });
      sio.observe(statGrid);
    } else {
      runCount();
    }
  }

  /* ---------- tabs：滑块指示器 ---------- */
  var syncGliders = function () {
    doc.querySelectorAll(".tabs").forEach(function (tabsEl) {
      var glider = tabsEl.querySelector(".tabs__glider");
      var act = tabsEl.querySelector(".tab.is-active");
      if (!glider || !act) return;
      glider.style.width = act.offsetWidth + "px";
      glider.style.height = act.offsetHeight + "px";
      glider.style.transform = "translate(" + act.offsetLeft + "px," + act.offsetTop + "px)";
      if (!glider.classList.contains("is-ready")) {
        window.requestAnimationFrame(function () { glider.classList.add("is-ready"); });
      }
    });
  };

  var tabGroups = Array.prototype.slice.call(doc.querySelectorAll("[data-tabs]"));
  tabGroups.forEach(function (group) {
    var tabs = Array.prototype.slice.call(group.querySelectorAll("[data-tab]"));
    var panels = Array.prototype.slice.call(group.querySelectorAll("[data-panel]"));
    var tabsEl = group.querySelector(".tabs");

    if (tabsEl && !tabsEl.querySelector(".tabs__glider")) {
      var glider = doc.createElement("span");
      glider.className = "tabs__glider";
      glider.setAttribute("aria-hidden", "true");
      tabsEl.insertBefore(glider, tabsEl.firstChild);
    }

    var activate = function (name) {
      tabs.forEach(function (t) {
        var on = t.getAttribute("data-tab") === name;
        t.classList.toggle("is-active", on);
        t.setAttribute("aria-selected", on ? "true" : "false");
      });
      panels.forEach(function (p) {
        var on = p.getAttribute("data-panel") === name;
        p.classList.toggle("is-active", on);
        var video = p.querySelector("video");
        if (!video) return;
        if (on) {
          var play = video.play();
          if (play && typeof play.catch === "function") play.catch(function () {});
        } else {
          video.pause();
        }
      });
      syncGliders();
    };

    tabs.forEach(function (t) {
      t.addEventListener("click", function () { activate(t.getAttribute("data-tab")); });
      t.addEventListener("keydown", function (e) {
        var i = tabs.indexOf(t);
        var next = null;
        if (e.key === "ArrowRight") next = tabs[(i + 1) % tabs.length];
        if (e.key === "ArrowLeft") next = tabs[(i - 1 + tabs.length) % tabs.length];
        if (!next) return;
        e.preventDefault();
        next.focus();
        activate(next.getAttribute("data-tab"));
      });
    });

    var first = group.querySelector("[data-tab].is-active") || tabs[0];
    if (first) activate(first.getAttribute("data-tab"));
  });

  window.addEventListener("resize", syncGliders);
  window.addEventListener("load", syncGliders);
  if (doc.fonts && doc.fonts.ready && typeof doc.fonts.ready.then === "function") {
    doc.fonts.ready.then(syncGliders);
  }

  /* ---------- FAQ：平滑展开 / 收起 ---------- */
  var onTransitionEnd = function (el, done) {
    var fired = false;
    var finish = function () {
      if (fired) return;
      fired = true;
      el.removeEventListener("transitionend", onEnd);
      done();
    };
    var onEnd = function (e) {
      if (e.target === el && e.propertyName === "height") finish();
    };
    el.addEventListener("transitionend", onEnd);
    window.setTimeout(finish, 420);
  };

  doc.querySelectorAll(".faq details").forEach(function (details) {
    var summary = details.querySelector("summary");
    if (!summary || details.querySelector(".faq__panel")) return;

    var panel = doc.createElement("div");
    panel.className = "faq__panel";
    while (summary.nextSibling) panel.appendChild(summary.nextSibling);
    details.appendChild(panel);

    summary.addEventListener("click", function (e) {
      e.preventDefault();
      if (details.getAttribute("data-anim") === "1") return;

      if (details.hasAttribute("open")) {
        panel.style.height = panel.scrollHeight + "px";
        void panel.offsetHeight;
        panel.style.height = "0px";
        details.setAttribute("data-anim", "1");
        onTransitionEnd(panel, function () {
          details.removeAttribute("open");
          panel.style.height = "";
          details.setAttribute("data-anim", "0");
        });
      } else {
        details.setAttribute("open", "");
        panel.style.height = "0px";
        void panel.offsetHeight;
        panel.style.height = panel.scrollHeight + "px";
        details.setAttribute("data-anim", "1");
        onTransitionEnd(panel, function () {
          panel.style.height = "";
          details.setAttribute("data-anim", "0");
        });
      }
    });
  });

  /* ---------- 标题逐字弹出 ---------- */
  doc.querySelectorAll(".mark").forEach(function (el) {
    var text = el.textContent;
    if (!text || el.querySelector(".mark__ch")) return;
    el.textContent = "";
    Array.prototype.forEach.call(text, function (ch, i) {
      var s = doc.createElement("span");
      s.className = "mark__ch";
      s.textContent = ch;
      s.style.setProperty("--i", String(i));
      el.appendChild(s);
    });
  });

  /* ---------- 走马灯：复制一份轨道实现无缝循环 ---------- */
  doc.querySelectorAll(".marquee__track").forEach(function (track) {
    var group = track.firstElementChild;
    if (!group) return;
    var clone = group.cloneNode(true);
    clone.setAttribute("aria-hidden", "true");
    track.appendChild(clone);
  });

  /* ---------- CTA：标题逐字弹出 + 星星 + 进入视口时撒花 ---------- */
  var ctaBox = doc.querySelector(".cta__box");
  if (ctaBox) {
    var ctaTitle = ctaBox.querySelector("h2");
    if (ctaTitle && !ctaTitle.querySelector(".cta__ch")) {
      var titleText = ctaTitle.textContent;
      ctaTitle.textContent = "";
      Array.prototype.forEach.call(titleText, function (ch, i) {
        var s = doc.createElement("span");
        s.className = "cta__ch";
        s.textContent = ch;
        s.style.setProperty("--i", String(i));
        ctaTitle.appendChild(s);
      });
    }

    if (!reduce) {
      var SPARKS = [[35, 7, 18], [64, 11, 14], [43, 21, 12], [57, 25, 16], [28, 19, 10], [71, 23, 12]];
      SPARKS.forEach(function (sp, i) {
        var el = doc.createElement("span");
        el.className = "sparkle";
        el.setAttribute("aria-hidden", "true");
        el.style.setProperty("--x", sp[0] + "%");
        el.style.setProperty("--y", sp[1] + "%");
        el.style.setProperty("--s", sp[2] + "px");
        el.style.setProperty("--d", (i * 0.37).toFixed(2) + "s");
        el.style.setProperty("--dur", (2.2 + (i % 3) * 0.5).toFixed(2) + "s");
        ctaBox.appendChild(el);
      });

      if ("IntersectionObserver" in window) {
        var cio = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            if (!en.isIntersecting) return;
            var r = ctaBox.getBoundingClientRect();
            burst(r.left + r.width / 2, r.top + Math.min(150, r.height / 3), 28, 2.4);
            cio.disconnect();
          });
        }, { threshold: 0.45 });
        cio.observe(ctaBox);
      }
    }
  }

  /* ---------- 背景漂浮方块 ---------- */
  var SOFT = ["#BBD2FF", "#FFD9C4", "#C6F0E3", "#FFFFFF", "#FFE2D3", "#D9E5FF"];
  var ON_INK = ["rgba(255,255,255,.20)", "rgba(255,148,102,.55)", "rgba(187,210,255,.35)", "rgba(35,176,140,.45)"];

  var injectBlocks = function (host, count, palette) {
    if (!host || reduce) return;
    var layer = doc.createElement("div");
    layer.className = "pix";
    layer.setAttribute("aria-hidden", "true");
    for (var i = 0; i < count; i++) {
      var b = doc.createElement("i");
      b.style.setProperty("--x", (Math.random() * 96).toFixed(1) + "%");
      b.style.setProperty("--y", (Math.random() * 92).toFixed(1) + "%");
      b.style.setProperty("--s", (10 + Math.round(Math.random() * 16)) + "px");
      b.style.setProperty("--r", Math.round(Math.random() * 40 - 20) + "deg");
      b.style.setProperty("--d", (-Math.random() * 8).toFixed(2) + "s");
      b.style.setProperty("--dur", (7 + Math.random() * 7).toFixed(2) + "s");
      b.style.setProperty("--o", (0.45 + Math.random() * 0.45).toFixed(2));
      b.style.setProperty("--c", palette[i % palette.length]);
      layer.appendChild(b);
    }
    host.appendChild(layer);
  };

  doc.querySelectorAll(".hero__bg").forEach(function (bg) { injectBlocks(bg, 12, SOFT); });
  doc.querySelectorAll(".cta__box").forEach(function (box) { injectBlocks(box, 10, ON_INK); });

  /* ---------- hero 窗口：鼠标 3D 倾斜 ---------- */
  var stage = doc.querySelector(".hero__stage");
  var win = stage ? stage.querySelector(".window") : null;

  if (stage && win && !reduce && !noHover) {
    stage.addEventListener("pointermove", function (e) {
      var r = stage.getBoundingClientRect();
      var px = (e.clientX - r.left) / r.width - 0.5;
      var py = (e.clientY - r.top) / r.height - 0.5;
      win.style.setProperty("--rx", (-py * 7).toFixed(2) + "deg");
      win.style.setProperty("--ry", (px * 9).toFixed(2) + "deg");
    });
    stage.addEventListener("pointerleave", function () {
      win.style.setProperty("--rx", "0deg");
      win.style.setProperty("--ry", "0deg");
    });
  }

  /* ---------- 卡片聚光：跟随鼠标 ---------- */
  doc.querySelectorAll(".card, .dl-card, .type, .log__item").forEach(function (el) {
    el.addEventListener("pointermove", function (e) {
      var r = el.getBoundingClientRect();
      el.style.setProperty("--mx", (e.clientX - r.left) + "px");
      el.style.setProperty("--my", (e.clientY - r.top) + "px");
    });
  });

  /* ---------- 点击时的像素小爆散 ---------- */
  var pxLayer = null;
  var BURST = ["#2B63F6", "#FF9466", "#23B08C", "#161E33", "#FFD9C4", "#BBD2FF"];

  var burst = function (x, y, amount, power) {
    if (reduce) return;
    if (!pxLayer) {
      pxLayer = doc.createElement("div");
      pxLayer.className = "px-layer";
      pxLayer.setAttribute("aria-hidden", "true");
      doc.body.appendChild(pxLayer);
    }
    var k = power || 1;
    for (var i = 0; i < amount; i++) {
      var p = doc.createElement("i");
      var ang = Math.random() * Math.PI * 2;
      var dist = (40 + Math.random() * 80) * k;
      p.style.setProperty("--x", x + "px");
      p.style.setProperty("--y", y + "px");
      p.style.setProperty("--dx", (Math.cos(ang) * dist).toFixed(1) + "px");
      p.style.setProperty("--dy", (Math.sin(ang) * dist + 26 * k).toFixed(1) + "px");
      p.style.setProperty("--s", (6 + Math.round(Math.random() * 6)) + "px");
      p.style.setProperty("--r", Math.round(Math.random() * 300 - 150) + "deg");
      p.style.setProperty("--dur", (0.45 + Math.random() * 0.25).toFixed(2) + "s");
      p.style.setProperty("--c", BURST[i % BURST.length]);
      pxLayer.appendChild(p);
      (function (el) {
        window.setTimeout(function () {
          if (el.parentNode) el.parentNode.removeChild(el);
        }, 800);
      })(p);
    }
  };

  doc.addEventListener("click", function (e) {
    if (!e.clientX && !e.clientY) return;
    burst(e.clientX, e.clientY, 8);
  });

  /* ---------- copy buttons ---------- */
  var toast = doc.createElement("div");
  toast.className = "toast";
  toast.setAttribute("role", "status");
  toast.setAttribute("aria-live", "polite");
  doc.body.appendChild(toast);
  var toastTimer = null;

  var say = function (text) {
    toast.textContent = text;
    toast.classList.add("is-on");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () { toast.classList.remove("is-on"); }, 1800);
  };

  var copyText = function (text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text);
    }
    return new Promise(function (resolve, reject) {
      try {
        var ta = doc.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        doc.body.appendChild(ta);
        ta.select();
        doc.execCommand("copy");
        doc.body.removeChild(ta);
        resolve();
      } catch (err) { reject(err); }
    });
  };

  doc.querySelectorAll("[data-copy]").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var host = btn.closest(".code") || doc;
      var pre = host.querySelector("pre");
      var text = pre ? pre.innerText : btn.getAttribute("data-copy");
      copyText(text).then(function () {
        var old = btn.textContent;
        btn.textContent = "已复制";
        btn.classList.add("is-done");
        say("已复制到剪贴板");
        window.setTimeout(function () {
          btn.textContent = old;
          btn.classList.remove("is-done");
        }, 1500);
      }).catch(function () { say("复制失败，请手动选择"); });
    });
  });

  /* ---------- latest release from GitHub ---------- */
  var versionNodes = Array.prototype.slice.call(doc.querySelectorAll("[data-version]"));
  var latestBox = doc.querySelector("[data-latest]");

  var setVersion = function (tag) {
    if (!tag) return;
    var clean = String(tag).replace(/^v/, "");
    versionNodes.forEach(function (n) { n.textContent = clean; });
  };

  var pad = function (n) { return (n < 10 ? "0" : "") + n; };

  var renderLatest = function (data) {
    if (!data || !data.tag_name) return;
    setVersion(data.tag_name);
    if (!latestBox) return;

    var tagEl = latestBox.querySelector("[data-latest-tag]");
    if (tagEl) tagEl.textContent = data.tag_name;

    var dateEl = latestBox.querySelector("[data-latest-date]");
    if (dateEl && data.published_at) {
      var d = new Date(data.published_at);
      if (!isNaN(d.getTime())) {
        dateEl.textContent = d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
        dateEl.hidden = false;
      }
    }

    var linkEl = latestBox.querySelector("[data-latest-link]");
    if (linkEl && data.html_url) linkEl.href = data.html_url;

    var compare = String(data.body || "").match(/https:\/\/github\.com\/[^\s)]+\/compare\/[^\s)]+/);
    var compareEl = latestBox.querySelector("[data-latest-compare]");
    if (compareEl && compare) {
      compareEl.href = compare[0];
      compareEl.hidden = false;
    }

    latestBox.hidden = false;
  };

  try {
    fetch("https://api.github.com/repos/redstore-noob/Mofumofu/releases/latest", {
      headers: { Accept: "application/vnd.github+json" }
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(renderLatest)
      .catch(function () {});
  } catch (err) { /* 离线或被拦截时保留静态文案 */ }

  /* ---------- footer year ---------- */
  doc.querySelectorAll("[data-year]").forEach(function (n) {
    n.textContent = String(new Date().getFullYear());
  });

  /* ---------- lazy videos: only play when visible ---------- */
  var videos = Array.prototype.slice.call(doc.querySelectorAll("video[autoplay]"));
  if ("IntersectionObserver" in window && videos.length) {
    var vio = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var v = entry.target;
        if (entry.isIntersecting) {
          var play = v.play();
          if (play && typeof play.catch === "function") play.catch(function () {});
        } else {
          v.pause();
        }
      });
    }, { threshold: 0.15 });
    videos.forEach(function (v) { vio.observe(v); });
  }
})();
