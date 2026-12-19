
"use strict";

(() => {
  const $ = id => document.getElementById(id);

  let registration = null;
  let connection = null;
  let connecting = false;
  let reconnectTimer = null;
  let ageTimer = null;
  let lastTickTime = null;
  let lastReceivedAt = null;

  const setText = (id, value) => {
    const el = $(id);
    if (el) el.textContent = value;
  };

  function updateAge() {
    if (!lastTickTime) {
      setText("quoteAge", "منتظر اولین تیک...");
      return;
    }

    const age = Math.max(
      0,
      Math.floor((Date.now() - lastTickTime) / 1000)
    );

    setText("quoteAge", age + " ثانیه");

    if (age > 120) {
      setText("marketState",
        "آخرین قیمت قدیمی است؛ برای تحلیل استفاده نکن.");
    } else {
      setText("marketState",
        "داده تازه دریافت شده؛ همچنان نیازمند بررسی است.");
    }
  }

  function renderTick(tick) {
    if (!tick || tick.symbol !== "EURUSD") return;

    const bid = Number(tick.bid);
    const ask = Number(tick.ask);
    const mid = Number(tick.mid);

    if (!Number.isFinite(bid) || !Number.isFinite(ask)) {
      return;
    }

    const quoteDate = Date.parse(tick.timestamp);

    if (!Number.isFinite(quoteDate)) {
      setText("marketState", "زمان قیمت نامعتبر است.");
      return;
    }

    lastTickTime = quoteDate;
    lastReceivedAt = Date.now();

    setText("bid", bid.toFixed(5));
    setText("ask", ask.toFixed(5));
    setText("mid", Number.isFinite(mid)
      ? mid.toFixed(5)
      : ((bid + ask) / 2).toFixed(5));
    setText("spread", (ask - bid).toFixed(5));
    setText("symbol", "EURUSD");
    setText("quoteTime", tick.timestamp);

    updateAge();
  }

  async function subscribe() {
    if (!connection) return;

    await connection.invoke("Subscribe", ["EURUSD"]);

    setText("connectionState",
      "متصل؛ اشتراک EURUSD فعال شد.");
  }

  async function connectSignalR() {
    if (connecting) return;

    if (!window.signalR) {
      setText("connectionState",
        "کتابخانه SignalR بارگذاری نشده است.");
      return;
    }

    if (connection &&
        connection.state ===
        signalR.HubConnectionState.Connected) {
      return;
    }

    connecting = true;
    setText("connectionState", "در حال اتصال به SignalR...");

    try {
      if (!connection) {
        connection = new signalR.HubConnectionBuilder()
          .withUrl("https://biquote.io/hubs/tick")
          .withAutomaticReconnect([0, 2000, 5000, 10000, 20000])
          .build();

        connection.on("ReceiveTick", renderTick);

        connection.onreconnecting(() => {
          setText("connectionState",
            "اتصال قطع شد؛ تلاش برای اتصال مجدد...");
        });

        connection.onreconnected(async () => {
          setText("connectionState",
            "اتصال مجدد برقرار شد؛ اشتراک‌گیری...");

          try {
            await subscribe();
          } catch (e) {
            setText("connectionState",
              "خطا در اشتراک: " + e.message);
          }
        });

        connection.onclose(() => {
          setText("connectionState",
            "اتصال قطع است؛ تلاش مجدد انجام می‌شود.");

          if (reconnectTimer) clearTimeout(reconnectTimer);

          reconnectTimer = setTimeout(() => {
            connectSignalR();
          }, 5000);
        });
      }

      await connection.start();
      await subscribe();

      try {
        const latest =
          await connection.invoke("GetLatestTick", "EURUSD");

        if (latest) renderTick(latest);
      } catch (e) {
        setText("marketState",
          "اتصال برقرار است؛ دریافت قیمت اولیه ناموفق بود.");
      }

    } catch (e) {
      setText("connectionState",
        "خطای اتصال: " + e.message);

      if (reconnectTimer) clearTimeout(reconnectTimer);

      reconnectTimer = setTimeout(() => {
        connectSignalR();
      }, 10000);

    } finally {
      connecting = false;
    }
  }

  async function prepareNotifications() {
    if (!("serviceWorker" in navigator)) {
      setText("notifState", "اعلان پشتیبانی نمی‌شود.");
      return;
    }

    try {
      registration =
        await navigator.serviceWorker.register("./sw.js");

      setText("notifState",
        "سرویس اعلان آماده است. مجوز: " +
        (window.Notification
          ? Notification.permission
          : "نامشخص"));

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

  bind("reconnect", async () => {
    if (connection) {
      try {
        await connection.stop();
      } catch (_) {}
    }

    connection = null;
    await connectSignalR();
  });

  bind("enable", enableNotifications);

  bind("test", () =>
    testNotification("آزمایش ربات", "اعلان آزمایشی اندروید")
  );

  bind("call", () =>
    testNotification("CALL آزمایشی",
      "این سیگنال واقعی نیست.")
  );

  bind("put", () =>
    testNotification("PUT آزمایشی",
      "این سیگنال واقعی نیست.")
  );

  bind("subscribe", () =>
    setText("subState",
      "برای Push واقعی ابتدا سرور و کلید VAPID لازم است.")
  );

  async function init() {
    setText("connectionState", "آماده‌سازی اتصال SignalR...");
    await prepareNotifications();
    await connectSignalR();

    if (ageTimer) clearInterval(ageTimer);
    ageTimer = setInterval(updateAge, 1000);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
