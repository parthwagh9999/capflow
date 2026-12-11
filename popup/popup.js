// CapFlow Popup Controller
const $ = (id) => document.getElementById(id);

const DEFAULT_CFG = {
  maxTabs: 10,
  mode: "auto_stash",
  excludePinned: true,
  idleThresholdMin: 45,
  burstUntil: 0,
  theme: "auto"
};

let lastClearedBackup = null;
let toastTimer = null;

function toast(m) {
  const t = $("toast");
  t.textContent = m;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 1800);
}

async function getCfg() {
  const { cfCfg } = await chrome.storage.local.get("cfCfg");
  return { ...DEFAULT_CFG, ...(cfCfg || {}) };
}

async function saveCfg(patch) {
  await chrome.storage.local.set({ cfCfg: { ...(await getCfg()), ...patch } });
  await chrome.runtime.sendMessage({ type: "REFRESH_BADGE" }).catch(() => {});
  render();
}

async function render() {
  const cfg = await getCfg();
  document.documentElement.dataset.theme = cfg.theme || "auto";

  const { parkingLot = [] } = await chrome.storage.local.get("parkingLot");
  const tabs = await chrome.tabs.query({ currentWindow: true });
  const counted = cfg.excludePinned ? tabs.filter((t) => !t.pinned).length : tabs.length;
  const burstRemainingMs = (cfg.burstUntil || 0) - Date.now();
  const burstActive = burstRemainingMs > 0;
  const burstMinsLeft = burstActive ? Math.max(1, Math.ceil(burstRemainingMs / 60000)) : 0;
  const effLimit = burstActive ? cfg.maxTabs * 2 : cfg.maxTabs;

  $("capVal").textContent = cfg.maxTabs;
  $("ratioPill").textContent = `${counted} / ${effLimit}`;
  $("burstBadge").classList.toggle("hidden", !burstActive);
  if (burstActive) {
    $("burstBadge").textContent = `${burstMinsLeft}m burst`;
  }
  $("burstBtn").textContent = burstActive ? "End Burst" : "+30m Burst";
  $("zenMsg").textContent = counted <= effLimit ? "Calm & Balanced 🌿" : "Tab Overload — Time to Sweep";
  $("zenSub").textContent = burstActive
    ? `Research Burst active (${burstMinsLeft}m left · 2× cap)`
    : counted <= effLimit
      ? "Your Zen Bonsai is thriving today."
      : "Stash idle tabs safely below.";

  const ratio = counted / Math.max(1, effLimit);
  const leafPalette =
    ratio > 1
      ? ["#F43F5E", "#E11D48", "#FB7185"]
      : ratio >= 0.8
        ? ["#F59E0B", "#D97706", "#FBBF24"]
        : ["#10B981", "#059669", "#34D399"];
  $("bonsaiLeaf1").setAttribute("fill", leafPalette[0]);
  $("bonsaiLeaf2").setAttribute("fill", leafPalette[1]);
  $("bonsaiLeaf3").setAttribute("fill", leafPalette[2]);

  document.querySelectorAll("#modeGroup .seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.m === cfg.mode));
  $("excludePinnedToggle").checked = Boolean(cfg.excludePinned);
  if (document.activeElement !== $("idleMinInput")) {
    $("idleMinInput").value = cfg.idleThresholdMin;
  }

  const q = ($("lotSearch").value || "").trim().toLowerCase();
  const visibleLot = parkingLot.filter((item) => !q || ((item.title || "") + " " + (item.url || "")).toLowerCase().includes(q));
  $("lotCount").textContent = parkingLot.length;
  $("restoreAllBtn").disabled = parkingLot.length === 0;
  $("exportLotBtn").disabled = parkingLot.length === 0;

  const list = $("lotList");
  list.textContent = "";
  if (!visibleLot.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = q
      ? "No matching stashed tabs."
      : "Parking Lot is empty — stashed tabs appear here for 1-click restore.";
    list.appendChild(empty);
    return;
  }

  visibleLot.slice(0, 30).forEach((item) => {
    const row = document.createElement("div");
    row.className = "list-item";

    const t = document.createElement("span");
    t.className = "truncate";
    t.style.cursor = "pointer";
    t.style.flex = "1";
    t.textContent = (item.pinned ? "📌 " : "") + (item.groupTitle ? `[${item.groupTitle}] ` : "") + item.title;
    t.title = item.url;
    t.addEventListener("click", async () => {
      const res = await chrome.runtime.sendMessage({ type: "RESTORE_LOT_ITEM", id: item.id }).catch(() => null);
      toast(res?.ok ? "Tab restored" : "Could not restore tab");
      render();
    });

    const rm = document.createElement("button");
    rm.className = "btn btn-ghost";
    rm.textContent = "×";
    rm.style.padding = "2px 6px";
    rm.setAttribute("aria-label", "Remove stashed tab");
    rm.addEventListener("click", async () => {
      await chrome.runtime.sendMessage({ type: "REMOVE_LOT_ITEM", id: item.id }).catch(() => {});
      render();
    });

    row.append(t, rm);
    list.appendChild(row);
  });
}

$("decBtn").addEventListener("click", async () => {
  const c = await getCfg();
  saveCfg({ maxTabs: Math.max(3, c.maxTabs - 1) });
});
$("incBtn").addEventListener("click", async () => {
  const c = await getCfg();
  saveCfg({ maxTabs: Math.min(40, c.maxTabs + 1) });
});
document.querySelectorAll("#modeGroup .seg-btn").forEach((b) => b.addEventListener("click", () => saveCfg({ mode: b.dataset.m })));
$("excludePinnedToggle").addEventListener("change", (e) => saveCfg({ excludePinned: e.target.checked }));
$("idleMinInput").addEventListener("change", (e) => {
  const val = Math.max(5, Math.min(240, Math.round(Number(e.target.value) || 45)));
  e.target.value = val;
  saveCfg({ idleThresholdMin: val });
  toast(`Idle threshold: ${val}m`);
});

$("burstBtn").addEventListener("click", async () => {
  const c = await getCfg();
  const active = Date.now() < (c.burstUntil || 0);
  const nextUntil = active ? 0 : Date.now() + 30 * 60000;
  await saveCfg({ burstUntil: nextUntil });
  if (nextUntil) chrome.alarms.create("cf_burst_end", { when: nextUntil });
  else chrome.alarms.clear("cf_burst_end");
  toast(active ? "Burst ended" : "Research Burst: 2× cap for 30m!");
});

$("lotSearch").addEventListener("input", render);
$("sweepBtn").addEventListener("click", async () => {
  const res = await chrome.runtime.sendMessage({ type: "ZEN_SWEEP" }).catch(() => null);
  toast(res?.count ? `Stashed ${res.count} idle tab(s)` : "No idle tabs to sweep");
  render();
});

$("restoreAllBtn").addEventListener("click", async () => {
  const res = await chrome.runtime.sendMessage({ type: "RESTORE_ALL_LOT" }).catch(() => null);
  toast(res?.restored ? `Restored ${res.restored} tab(s)` : "Parking Lot is empty");
  render();
});

$("exportLotBtn").addEventListener("click", async () => {
  const { parkingLot = [] } = await chrome.storage.local.get("parkingLot");
  const url = URL.createObjectURL(new Blob([JSON.stringify({ parkingLot }, null, 2)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "capflow-parking-lot.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast("Parking Lot exported");
});

$("clearLotBtn").addEventListener("click", () => {
  $("undoLotBanner").classList.add("hidden");
  $("clearLotConfirm").classList.remove("hidden");
});
$("cancelClearLotBtn").addEventListener("click", () => {
  $("clearLotConfirm").classList.add("hidden");
});
$("confirmClearLotBtn").addEventListener("click", async () => {
  $("clearLotConfirm").classList.add("hidden");
  const res = await chrome.runtime.sendMessage({ type: "CLEAR_LOT" }).catch(() => null);
  if (res?.backup?.length) {
    lastClearedBackup = res.backup;
    $("undoLotBanner").classList.remove("hidden");
  }
  toast("Parking Lot cleared");
  render();
});

$("undoLotBtn").addEventListener("click", async () => {
  if (lastClearedBackup?.length) {
    await chrome.runtime.sendMessage({ type: "SET_LOT", items: lastClearedBackup }).catch(() => {});
    lastClearedBackup = null;
    $("undoLotBanner").classList.add("hidden");
    toast("Parking Lot restored");
    render();
  }
});

$("resetCfgBtn").addEventListener("click", async () => {
  chrome.alarms.clear("cf_burst_end");
  await chrome.storage.local.set({ cfCfg: { ...DEFAULT_CFG } });
  await chrome.runtime.sendMessage({ type: "REFRESH_BADGE" }).catch(() => {});
  toast("Settings restored to defaults");
  render();
});

$("themeBtn").addEventListener("click", async () => {
  const c = await getCfg();
  const next = c.theme === "dark" ? "light" : c.theme === "light" ? "auto" : "dark";
  await saveCfg({ theme: next });
  toast(`Theme: ${next}`);
});

render();
