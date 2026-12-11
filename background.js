// CapFlow — Mindful Tab Limit Engine
const DEF = {
  maxTabs: 10,
  mode: "auto_stash",
  excludePinned: true,
  idleThresholdMin: 45,
  burstUntil: 0,
  theme: "auto"
};

async function getCfg() {
  const { cfCfg } = await chrome.storage.local.get("cfCfg");
  return { ...DEF, ...(cfCfg || {}) };
}

let focusLock = Promise.resolve();
function withFocusLock(fn) {
  const next = focusLock.then(fn, fn);
  focusLock = next.catch(() => {});
  return next;
}

let lotLock = Promise.resolve();
function withLotLock(fn) {
  const next = lotLock.then(fn, fn);
  lotLock = next.catch(() => {});
  return next;
}

async function getFocusMap() {
  const { cfFocus = {} } = await chrome.storage.session.get("cfFocus");
  return cfFocus;
}

async function seedFocusForAllTabs() {
  const tabs = await chrome.tabs.query({});
  const now = Date.now();
  await withFocusLock(async () => {
    const map = await getFocusMap();
    let changed = false;
    for (const t of tabs) {
      if (t.id && !map[t.id]) {
        map[t.id] = now;
        changed = true;
      }
    }
    if (changed) {
      await chrome.storage.session.set({ cfFocus: map });
    }
  });
}

let badgeQueue = Promise.resolve();
function updateBadge(windowId) {
  badgeQueue = badgeQueue.then(async () => {
    try {
      const cfg = await getCfg();
      let winId = windowId;
      if (!winId || winId === chrome.windows.WINDOW_ID_NONE) {
        const lastWin = await chrome.windows.getLastFocused().catch(() => null);
        winId = lastWin?.id;
      }
      if (!winId || winId === chrome.windows.WINDOW_ID_NONE) return;

      const tabs = await chrome.tabs.query({ windowId: winId }).catch(() => null);
      if (!tabs) return;

      const counted = cfg.excludePinned ? tabs.filter((t) => !t.pinned) : tabs;
      const limit = Date.now() < (cfg.burstUntil || 0) ? cfg.maxTabs * 2 : cfg.maxTabs;
      const ratio = counted.length / Math.max(1, limit);
      const color = ratio > 1 ? "#E11D48" : ratio >= 0.8 ? "#D97706" : "#15803D";
      await chrome.action.setBadgeText({ text: `${counted.length}/${limit}` });
      await chrome.action.setBadgeBackgroundColor({ color });
    } catch {}
  });
  return badgeQueue;
}

async function stashTab(tab) {
  if (!tab?.url || tab.url === "chrome://newtab/" || /^chrome-extension:\/\//i.test(tab.url)) return false;

  let groupTitle = "";
  let groupColor = "";
  let groupKey = "";
  if (typeof tab.groupId === "number" && tab.groupId >= 0) {
    try {
      const grp = await chrome.tabGroups.get(tab.groupId);
      groupTitle = grp?.title || "";
      groupColor = grp?.color || "blue";
      groupKey = `g_${tab.groupId}`;
    } catch {}
  }

  await withLotLock(async () => {
    const { parkingLot = [] } = await chrome.storage.local.get("parkingLot");
    const tabTitle = tab.title || tab.url;
    const isExactDup = parkingLot.some((p) => p.url === tab.url && p.title === tabTitle);
    if (!isExactDup) {
      parkingLot.unshift({
        id: "pk_" + Date.now() + "_" + tab.id,
        title: tabTitle,
        url: tab.url,
        pinned: Boolean(tab.pinned),
        groupKey,
        groupTitle,
        groupColor,
        at: Date.now()
      });
      await chrome.storage.local.set({ parkingLot: parkingLot.slice(0, 150) });
    }
  });

  await chrome.tabs.remove(tab.id).catch(() => {});
  return true;
}

chrome.runtime.onInstalled.addListener(async () => {
  await chrome.storage.local.set({ cfCfg: await getCfg() });
  await seedFocusForAllTabs();
  updateBadge();
});

chrome.runtime.onStartup.addListener(async () => {
  await seedFocusForAllTabs();
  updateBadge();
});

chrome.tabs.onActivated.addListener(async ({ tabId, windowId }) => {
  await withFocusLock(async () => {
    const map = await getFocusMap();
    map[tabId] = Date.now();
    await chrome.storage.session.set({ cfFocus: map });
  });
  updateBadge(windowId);
});

chrome.windows.onFocusChanged.addListener((winId) => {
  if (winId !== chrome.windows.WINDOW_ID_NONE) updateBadge(winId);
});

chrome.tabs.onCreated.addListener(async (newTab) => {
  if (newTab?.id) {
    await withFocusLock(async () => {
      const map = await getFocusMap();
      map[newTab.id] = Date.now();
      await chrome.storage.session.set({ cfFocus: map });
    });
  }

  const cfg = await getCfg();
  const { restoreGraceUntil = 0 } = await chrome.storage.session.get("restoreGraceUntil");
  const tabs = await chrome.tabs.query({ windowId: newTab.windowId });
  const counted = cfg.excludePinned ? tabs.filter((t) => !t.pinned) : tabs;
  const limit = Date.now() < (cfg.burstUntil || 0) ? cfg.maxTabs * 2 : cfg.maxTabs;

  if (cfg.mode === "auto_stash" && counted.length > limit && Date.now() > restoreGraceUntil) {
    const map = await getFocusMap();
    const now = Date.now();
    const candidates = counted
      .filter((t) => t.id !== newTab.id && !t.active && !t.audible && t.url && t.url !== "chrome://newtab/")
      .sort((a, b) => (map[a.id] ?? now) - (map[b.id] ?? now));
    if (candidates[0]) await stashTab(candidates[0]);
  } else if (cfg.mode === "nudge" && counted.length > limit) {
    chrome.notifications.create("capflow_nudge", {
      type: "basic",
      iconUrl: "icons/icon128.png",
      title: `CapFlow Mindful Nudge (${counted.length}/${limit})`,
      message: "You've reached your tab cap! Open CapFlow for a quick Zen Sweep."
    });
  }
  updateBadge(newTab.windowId);
});

chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === "cf_burst_end") updateBadge();
});

chrome.tabs.onRemoved.addListener(async (tabId, info) => {
  await withFocusLock(async () => {
    const map = await getFocusMap();
    if (map[tabId]) {
      delete map[tabId];
      await chrome.storage.session.set({ cfFocus: map });
    }
  });
  updateBadge(info.windowId);
});

chrome.runtime.onMessage.addListener((msg, _s, sendResponse) => {
  (async () => {
    if (msg.type === "ZEN_SWEEP") {
      const cfg = await getCfg();
      const win = await chrome.windows.getLastFocused().catch(() => null);
      if (!win) return sendResponse({ count: 0 });
      const tabs = await chrome.tabs.query({ windowId: win.id });
      const map = await getFocusMap();
      const now = Date.now();
      const idleMin = Math.max(5, Math.min(240, Number(cfg.idleThresholdMin) || 45));
      const cutoff = now - idleMin * 60000;
      let count = 0;

      for (const t of tabs) {
        if (t.active || t.pinned || t.audible || !t.url || t.url === "chrome://newtab/") continue;
        const lastSeen = map[t.id] ?? now;
        if (lastSeen < cutoff) {
          if (await stashTab(t)) count++;
        }
      }
      updateBadge(win.id);
      sendResponse({ count });
    } else if (msg.type === "REFRESH_BADGE") {
      await updateBadge();
      sendResponse({ ok: true });
    } else if (msg.type === "RESTORE_LOT_ITEM") {
      let ok = false;
      await withLotLock(async () => {
        const { parkingLot = [] } = await chrome.storage.local.get("parkingLot");
        const item = parkingLot.find((x) => x.id === msg.id);
        if (!item) return;
        await chrome.storage.session.set({ restoreGraceUntil: Date.now() + 5000 });
        try {
          await chrome.tabs.create({ url: item.url, pinned: Boolean(item.pinned), active: true });
          ok = true;
        } catch {
          ok = false;
        }
        if (ok) {
          const next = parkingLot.filter((x) => x.id !== msg.id);
          await chrome.storage.local.set({ parkingLot: next });
        }
      });
      updateBadge();
      sendResponse({ ok });
    } else if (msg.type === "RESTORE_ALL_LOT") {
      let restored = 0;
      await withLotLock(async () => {
        const { parkingLot = [] } = await chrome.storage.local.get("parkingLot");
        if (!parkingLot.length) return;
        await chrome.storage.session.set({ restoreGraceUntil: Date.now() + 8000 });
        const remaining = [];
        for (const item of parkingLot) {
          try {
            await chrome.tabs.create({ url: item.url, pinned: Boolean(item.pinned), active: false });
            restored++;
          } catch {
            remaining.push(item);
          }
        }
        await chrome.storage.local.set({ parkingLot: remaining });
      });
      updateBadge();
      sendResponse({ restored });
    } else if (msg.type === "REMOVE_LOT_ITEM") {
      await withLotLock(async () => {
        const { parkingLot = [] } = await chrome.storage.local.get("parkingLot");
        await chrome.storage.local.set({ parkingLot: parkingLot.filter((x) => x.id !== msg.id) });
      });
      sendResponse({ ok: true });
    } else if (msg.type === "CLEAR_LOT") {
      let prev = [];
      await withLotLock(async () => {
        const { parkingLot = [] } = await chrome.storage.local.get("parkingLot");
        prev = parkingLot;
        await chrome.storage.local.set({ parkingLot: [] });
      });
      sendResponse({ ok: true, count: prev.length, backup: prev });
    } else if (msg.type === "SET_LOT" && Array.isArray(msg.items)) {
      await withLotLock(async () => {
        await chrome.storage.local.set({ parkingLot: msg.items.slice(0, 150) });
      });
      sendResponse({ ok: true });
    }
  })();
  return true;
});
