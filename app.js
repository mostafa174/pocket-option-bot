"use strict";

(() => {
  const $ = id => document.getElementById(id);
  let registration = null;
  let timer = null;

  const setText = (id, value) => {
    const el = $(id);
    if (el) el.textContent = value;
  };

  async function fetchPrice() {
    try {
      const response = await fetch(
        "https://biquote.io/api/EURUSD",
        { cache: "no-store" }
      );

      if (!response.ok) throw new Error("HTTP " + response.status);

      const q = await response.json();
      const bid = Number(q.bid);
      const ask = Number(q.ask);
      const mid = Number(q.mid);

      if (!Number.isFinite(bid) || !Number.isFinite(ask)) {
        throw new Error("قیمت نامعتبر");
      }

      setText("bid", bid.toFixed(5));
      setText("ask", ask.toFixed(5));
      setText("mid", Number.isFinite(mid)
        ? mid.toFixed(5)
        : ((bid + ask) / 2).toFixed(5));
      setText("spread", (ask - bid).toFixed(5));
      setText("symbol", "EURUSD");
      setText("quoteTime", q.timestamp || "نامشخص");
      setText("quoteAge", q.quoteAgeSeconds ?? "نامشخص");

      setText("marketState",
        q.stale === true
          ? "قیمت قدیمی است؛ برای تحلیل استفاده نکن."
          : "قیمت دریافت شد؛ تازگی داده را بررسی کن."
      );
    } catch (e) {
      setText("marketState", "خطا در دریافت قیمت: " + e.message);
    }
  }

  async function prepareNotifications() {
    if (!("serviceWorker" in navigator)) {
      setText("notifState", "اعلان پشتیبانی نمی‌شود.");
      return;
    }

    try {
      registration = await navigator.serviceWorker.register("./sw.js");
      setText("notifState",
        "سرویس اعلان آماده است. مجوز: " +
        (window.Notification ? Notification.permission : "نامشخص")
      );
    } catch (e) {
      setText("notifState", "خطای اعلان: " + e.message);
    }
  }

  async function enableNotifications() {
    if (!("Notification" in window)) {
      setText("notifState", "اعلان پشتیبانی نمی‌شود.");
      return;
    }

    const permission = await Notification.requestPermission();
    setText("notifState", "وضعیت مجوز: " + permission);

    if (permission === "granted") {
      if (!registration) {
        registration = await navigator.serviceWorker.ready;
      }
      await registration.showNotification("ربات تحلیل بازار", {
        body: "اعلان‌ها فعال شدند."
      });
    }
  }

  async function testNotification(title, body) {
    if (!("Notification" in window) ||
        Notification.permission !== "granted") {
      setText("notifState", "ابتدا اعلان‌ها را فعال کن.");
      return;
    }

    try {
      if (!registration) {
        registration = await navigator.serviceWorker.ready;
      }

      await registration.showNotification(title, { body });
      setText("notifState", "اعلان آزمایشی ارسال شد.");
    } catch (e) {
      setText("notifState", "خطا: " + e.message);
    }
  }

  function bind(id, callback) {
    const el = $(id);
    if (el) el.addEventListener("click", callback);
  }

  bind("reconnect", () => {
    setText("connectionState",
      "اتصال SignalR هنوز راه‌اندازی نشده است.");
    fetchPrice();
  });

  bind("enable", enableNotifications);

  bind("test", () =>
    testNotification("آزمایش ربات", "اعلان آزمایشی اندروید")
  );

  bind("call", () =>
    testNotification("CALL آزمایشی", "این سیگنال واقعی نیست.")
  );

  bind("put", () =>
    testNotification("PUT آزمایشی", "این سیگنال واقعی نیست.")
  );

  bind("subscribe", () =>
    setText("subState",
      "برای Push واقعی ابتدا سرور و کلید VAPID لازم است.")
  );

  async function init() {
    setText("connectionState",
      "SignalR هنوز پیکربندی نشده است.");

    await prepareNotifications();
    fetchPrice();

    if (timer) clearInterval(timer);
    timer = setInterval(fetchPrice, 5000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
